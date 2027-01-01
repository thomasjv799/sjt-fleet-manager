// Dry run by default. Only use against a new, isolated staging database.
import fs from "node:fs";
import { database } from "../api/store.ts";
import { z } from "zod";
import { kinds } from "../shared.ts";
const [file, flag] = process.argv.slice(2);
const payload = JSON.parse(fs.readFileSync(file, "utf8"));
const {
  fleet,
  pitstop = [],
  costs = [],
  verifiedAuthors = {},
  adminUid,
} = payload;
const date = (d) => z.iso.date().parse(d);
function cents(s) {
  return z
    .int()
    .min(0)
    .max(2147483647)
    .parse(Math.round(Number(s) * 100));
}
const reg = (s) =>
  z
    .string()
    .regex(/^[A-Z0-9]{4,18}$/)
    .parse(
      String(s || "")
        .toUpperCase()
        .replace(/\s/g, ""),
    );
function unique(rows, key) {
  const result = new Map();
  for (const row of rows) {
    const k = key(row);
    if (!k || result.has(k))
      throw Error("Missing or duplicate source key. Resolve before import.");
    result.set(k, row);
  }
  return result;
}
const cars = unique(fleet.vehicles, (x) => reg(x.number)),
  external = unique(pitstop, (x) => reg(x.registration_number));
const drivers = unique(fleet.drivers, (x) => x.code);
const trips = unique(fleet.trips, (x) => x.id);
const assignments = unique(fleet.assignedTrips, (x) => x.id);
for (const k of external.keys())
  if (!cars.has(k))
    throw Error(
      "Unmatched PitStop registration. Reconcile source vehicles first.",
    );
const docs = ["insurance", "pucc", "fitness", "mv_tax", "permit"].map(
  (s) => s + "_valid_until",
);
const costsById = unique(pitstop, (x) => x.id);
for (const x of costs) {
  if (!costsById.has(x.vehicle_id)) throw Error("Unmatched vehicle expense");
  date(x.paid_on);
  cents(x.amount);
}
for (const x of external.values())
  for (const field of docs) if (x[field]) date(x[field]);
const amounts = (t) => {
  const gross = cents(t.grossAmount),
    batta = cents(t.batta ?? 0),
    toll = cents(t.toll ?? 0);
  const fare =
    t.distanceFare == null ? gross - batta - toll : cents(t.distanceFare);
  if (fare < 0 || gross !== fare + batta + toll)
    throw Error("Totals do not reconcile");
  return [
    cents(t.totalKm ?? 0),
    cents(t.rateUsed ?? 0),
    fare,
    batta,
    toll,
    t.dieselRefueled ? cents(t.dieselAmount) : 0,
    gross,
  ];
};
let approved = 0;
for (const x of [...trips.values(), ...assignments.values()]) {
  if (!cars.has(reg(x.vehicleNumber))) throw Error("Unmatched trip vehicle");
  if (!drivers.has(x.driverCode)) {
    if (!x.driverCode?.startsWith("TEMP:")) throw Error("Unmatched driver");
    drivers.set(x.driverCode, { name: x.driverName, code: x.driverCode });
  }
}
for (const t of trips.values()) {
  date(t.date);
  const a = amounts(t);
  if (t.status === "Accepted by Owner") approved += a[6];
  else if (t.status !== "Pending Approval")
    throw Error("Unknown approval state");
  if (
    Object.hasOwn(verifiedAuthors, t.id) &&
    (verifiedAuthors[t.id] !== t.driverCode || t.enteredByOwner)
  )
    throw Error("Invalid author declaration");
}
console.log({
  vehicles: cars.size,
  drivers: drivers.size,
  trips: trips.size,
  assignments: assignments.size,
  pitstop: external.size,
  expenses: costs.length,
  approvedGrossPaise: approved,
});
if (flag !== "--apply-staging") process.exit(0);
if (!process.env.STAGING_DATABASE_URL || !adminUid)
  throw Error("Missing staging configuration");
await database(process.env.STAGING_DATABASE_URL, async (q) => {
  const [admin] = await q(
    "select id from people where role='admin' and google_uid=$1",
    adminUid,
  );
  if (
    !admin ||
    (
      await q(
        "select 1 from vehicles union all select 1 from people where role='driver' limit 1",
      )
    ).length
  )
    throw Error("Requires empty staging fleet with provisioned admin");
  const users = new Map(),
    vehicles = new Map();
  for (const [code, x] of drivers) {
    const [d] = await q(
      "insert into people(name,role,code,active) values($1,'driver',$2,false) returning id",
      x.name,
      code,
    );
    users.set(code, d.id);
  }
  for (const [number, x] of cars) {
    const [v] = await q(
      "insert into vehicles(registration,model,rate,batta) values($1,$2,$3,$4) returning id",
      number,
      x.type,
      cents(x.ratePerKm),
      cents(x.defaultBatta ?? 0),
    );
    vehicles.set(number, v.id);
    const ext = external.get(number);
    for (const [i, k] of docs.entries())
      if (ext?.[k])
        await q(
          "insert into documents(vehicle,kind,expiry) values($1,$2,$3)",
          v.id,
          kinds[i],
          ext[k],
        );
  }
  for (const x of costs)
    if (cents(x.amount))
      await q(
        "insert into expenses(vehicle,description,date,amount) values($1,$2,$3,$4)",
        vehicles.get(reg(costsById.get(x.vehicle_id).registration_number)),
        x.expiry_field,
        x.paid_on,
        cents(x.amount),
      );
  for (const x of assignments.values())
    await q(
      "insert into jobs(driver,vehicle,customer,route,date,time,status) values($1,$2,$3,$4,$5,$6,$7)",
      users.get(x.driverCode),
      vehicles.get(reg(x.vehicleNumber)),
      x.customerName,
      x.pickup + " → " + x.drop,
      date(x.dateTime.slice(0, 10)),
      x.dateTime.slice(11, 16),
      x.status,
    );
  for (const x of trips.values()) {
    const driver = users.get(x.driverCode);
    await q(
      "insert into bills(creator,driver,vehicle,customer,route,date,km100,rate,fare,batta,toll,diesel,gross,payment,status,legacy_id) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)",
      Object.hasOwn(verifiedAuthors, x.id) ? driver : admin.id,
      driver,
      vehicles.get(reg(x.vehicleNumber)),
      x.customerName,
      x.route,
      x.date,
      ...amounts(x),
      x.paymentType,
      x.status === "Accepted by Owner" ? "Approved" : "Pending",
      x.id,
    );
  }
  await q(
    "insert into audit(actor,action) values($1,'staging-import')",
    admin.id,
  );
});
