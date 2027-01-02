import {
  today,
  kinds,
  type Data,
  type Row,
  price,
  operations,
} from "../shared.ts";
const id = () => crypto.randomUUID();
const admin = {
  id: id(),
  name: "Thomas",
  role: "admin" as const,
  provider: "google.com",
};
const drivers = ["Arun", "Joseph", "Manu"].map((name, i) => ({
  name,
  id: id(),
  code: "DRV0" + (i + 1),
  active: true,
}));
const vehicles = ["KL04AF2342", "KL04BH0186", "KL04CD7061"].map(
  (registration, i) => ({
    id: id(),
    registration,
    model: ["Toyota Innova", "Maruti Ertiga", "Toyota Etios"][i],
    rate: 2000,
    batta: 35000,
    active: true,
  }),
);
const day = (i: number) =>
  new Date(Date.parse(today()) + i * 86400000).toISOString().slice(0, 10);
const data: Data = {
  actor: admin,
  mail: { recipient: "admin@example.invalid", preferences: [] },
  vehicles,
  drivers,
  history: [],
  audit: [],
  expenses: [],
  jobs: [
    {
      id: id(),
      driver: drivers[0].id,
      vehicle: vehicles[0].id,
      date: today(),
      time: "10:30",
      status: "Assigned",
      customer: "Sample group",
      route: "Kochi → Airport",
    },
  ],
  documents: vehicles.flatMap((v, i) =>
    kinds.map((kind, j) => ({
      id: id(),
      vehicle: v.id,
      kind,
      expiry: day(i === j ? [-2, 2, 6][i] : 40 + 17 * j + i),
    })),
  ),
  bills: Array.from({ length: 18 }, (_, i) => ({
    id: id(),
    date: day(-Math.floor(i / 3)),
    driver: drivers[i % 3].id,
    creator: drivers[i % 3].id,
    vehicle: vehicles[i % 3].id,
    route: ["Airport transfer", "Kochi local", "Alappuzha trip"][i % 3],
    customer: "Sample guest " + (i + 1),
    payment: "Cash",
    km100: 10000 + i * 100,
    rate: 2000,
    fare: 200000 + i * 2000,
    batta: 35000,
    toll: 10000,
    diesel: 40000,
    gross: 245000 + i * 2000,
    status: i < 3 ? "Pending" : "Approved",
  })),
};
export function demo(path: string, b: Row = {}, role = "admin") {
  const a =
    role === "admin"
      ? admin
      : { ...drivers[0], role: "driver", provider: "password" };
  if (path === "data")
    return structuredClone(
      role === "admin"
        ? data
        : {
            ...data,
            actor: a,
            mail: undefined,
            drivers: [],
            expenses: [],
            history: [],
            audit: [],
            documents: [],
            jobs: data.jobs.filter((j) => j.driver === a.id),
            bills: data.bills.filter((x) => x.creator === a.id),
          },
    );
  const op = path.split("/")[1] as keyof typeof operations;
  const p: Row = operations[op].parse(b),
    row = { id: id(), ...p };
  const find = (list: Row[]) => list.find((x) => x.id === p.id)!;
  if (op === "email")
    data.mail!.preferences = [
      p,
      ...data.mail!.preferences.filter((v) => v.id !== p.id),
    ];
  else if (op === "profile") find(vehicles).model = p.nickname;
  else if (op === "bill" || op === "edit") {
    const x = {
      ...row,
      ...price(p as any, op === "edit" && find(data.bills).vehicle === p.vehicle && find(data.bills).rate ? find(data.bills).rate : vehicles.find((v) => v.id === p.vehicle)!.rate),
    };
    if (op === "edit") {
      const old=find(data.bills), before={...old};
      Object.assign(old, x, {id:before.id,driver: p.driver || before.driver,status:role === "driver" ? "Pending" : before.status});
      data.audit!.unshift({id:id(),actor:a.name,action:op,at:new Date().toISOString(),target:JSON.stringify({id:old.id,before,after:old})});
    }
    else
      data.bills.unshift({
        ...x,
        driver: p.driver || a.id,
        creator: a.id,
        status: role === "admin" ? "Approved" : "Pending",
      });
    if (p.job) data.jobs = data.jobs.filter((j) => j.id !== p.job);
  } else if (op === "assign") data.jobs.push({ ...row, status: "Assigned" });
  else if (op === "start") find(data.jobs).status = "Started";
  else if (op === "temporary")
    drivers.push({
      id: row.id,
      name: p.name,
      code: p.code,
      active: true,
    });
  else if (op === "driver")
    data.drivers.push({ id: row.id, name: p.name, code: p.code, active: true });
  else if (op === "deleteDriver") {
    const x=find(drivers); if(data.jobs.some(j=>j.driver===p.id)) throw Error("Reassign open trips first.");
    const before={...x}; x.active=false; x.code="DELETED:"+x.id;
    data.audit!.unshift({id:id(),actor:a.name,action:op,at:new Date().toISOString(),target:JSON.stringify({id:x.id,before,after:x})});
  }
  else if (op === "deleteBill") {
    const x=find(data.bills); data.bills=data.bills.filter(b=>b.id!==p.id);
    data.audit!.unshift({id:id(),actor:a.name,action:op,at:new Date().toISOString(),target:JSON.stringify({id:x.id,before:x,after:null})});
  }
  else if (op === "deleteTemporary") {
    const x = find(drivers);
    if (!x || !/^TEMP[:-]/.test(x.code) || data.jobs.some(j => j.driver === p.id) || data.bills.some(b => b.driver === p.id || b.creator === p.id)) throw Error("Cannot delete a driver with trip history.");
    drivers.splice(drivers.findIndex(d => d.id === x.id), 1);
  }
  else if (op === "reset")
    throw Error("Password changes require a live database.");
  else if (op === "vehicle") vehicles.push({ ...row, active: true } as any);
  else if (op === "archive" || op === "toggle") {
    const v = find(op === "toggle" ? drivers : vehicles);
    v.active = !v.active;
  } else if (op === "rates") Object.assign(find(vehicles), p);
  else if (op === "expense") data.expenses.unshift(row);
  else if (op === "renew") {
    data.documents = [
      row,
      ...data.documents.filter(
        (d) => d.vehicle !== p.vehicle || d.kind !== p.kind,
      ),
    ];
    data.history.unshift(row);
  } else if (op === "snooze") find(data.documents).until = p.until;
  else
    find(data.bills).status =
      op === "approve" ? "Approved" : op === "reject" ? "Rejected" : "Void";
}
