import test from "node:test";
import assert from "node:assert/strict";
import app, { mcp, actor } from "../api/server.ts";
import { snapshot, change } from "../api/store.ts";
import { price, totals, csv, authorize, operations, today } from "../shared.ts";
test("linked PitStop identifiers have no UUID version or variant guarantee", () => {
  const doc = { id: "f5217a20-0eda-e347-cc0a-c3e6b73fe052", until: today() };
  assert.ok(operations.snooze.safeParse(doc).success);
  assert.ok(!operations.snooze.safeParse({ ...doc, id: "invalid" }).success);
  assert.ok(!operations.archive.safeParse({ id: doc.id }).success);
});
const id = crypto.randomUUID(),
  driver = { id, provider: "password", role: "driver" },
  admin = { id, role: "admin", provider: "google.com" };
test("amounts use paise, rounded once, pending excluded", () => {
  const x = price({ km100: 123, flat: 0, batta: 2500, toll: 0 }, 1550);
  assert.equal(x.gross, 4407);
  assert.equal(
    totals([
      { ...x, status: "Pending" },
      { ...x, status: "Approved", diesel: 100 },
    ]).net,
    1807,
  );
  assert.throws(() => price({ km100: 1, flat: 10 }, 20));
  assert.match(csv([{ customer: " =1" }]), /"' =1"/);
});
test("driver allowlist, owner requires Google, identity fields rejected", () => {
  for (const name of Object.keys(operations))
    if (!["bill", "start", "edit"].includes(name))
      assert.throws(() => authorize(driver, name));
  for (const name of ["bill", "start", "edit"]) assert.doesNotThrow(() => authorize(driver, name));
  for (const name of ["deleteBill", "deleteDriver", "deleteTemporary", "reset", "approve"]) assert.throws(() => authorize(driver, name));
  assert.throws(() => authorize({ ...admin, provider: "password" }, "reset"));
  assert.throws(() => authorize(admin, "constructor"));
  assert.throws(() => operations.bill.parse({ creator: id }));
});
test("driver view scoped at source", async () => {
  const calls = [];
  const d = await snapshot(async (...args) => {
    calls.push(args);
    return [];
  }, driver);
  assert.equal(calls.length, 3);
  assert.match(calls[0][0], /creator=\$1 and driver=\$1/);
  assert.equal(calls[0][1], id);
  assert.deepEqual(d.documents, []);
});
test("bill transaction binds identity, amount, status and audit", async () => {
  const b = {
    vehicle: id,
    date: today(),
    customer: "Test",
    route: "Local",
    km100: 1250,
    flat: 0,
    batta: 0,
    toll: 0,
    diesel: 0,
    payment: "Cash",
  };
  const calls = [],
    q = async (...args) => {
      calls.push(args);
      return [{ rate: 2000, id }];
    };
  await change(q, driver, "bill", b, id);
  const row = calls.find((c) => c[0].startsWith("insert into bills"));
  assert.equal(row.at(-2), id);
  assert.equal(row.at(-1), "Pending");
  assert.equal(row[12], 25000);
  assert.match(calls.at(-1)[0], /audit/);
  await assert.rejects(
    change(q, driver, "bill", { ...b, driver: crypto.randomUUID() }, id),
  );
  await assert.rejects(change(q, driver, "bill", { ...b, gross: 1 }, id));
});
test("MCP rejects driver and web sessions, minimizes outputs", async () => {
  await assert.rejects(actor(async () => [driver], "test", true));
  await assert.rejects(mcp(null, admin, {}));
  const a = { ...admin, provider: "mcp" };
  const tools = await mcp(null, a, { id: 1, method: "tools/list" });
  assert.equal(tools.result.tools.length, 5);
  await assert.rejects(
    mcp(null, a, { id: 2, method: "tools/call", params: { name: "reset" } }),
  );
});
test("cross-origin browser calls blocked before database", async () => {
  const res = await app.fetch(
    new Request("https://demo.test/api/data", {
      headers: { Origin: "https://other.test" },
    }),
    { ORIGIN: "https://demo.test" },
  );
  assert.equal(res.status, 403);
});
test("imported cars allow explicit packages but never invent a distance rate", () => {
  const trip = { km100: 0, flat: 15000, batta: 0, toll: 0 };
  assert.equal(price(trip, null).fare, 15000);
  assert.throws(() => price({...trip, km100: 200, flat: 0}, null));
  assert.equal(price({...trip,km100:200,flat:0,tripRate:1800},null).fare,3600);
  assert.throws(()=>price({...trip,km100:200,flat:0,tripRate:1800},2000));
  assert.throws(()=>price({...trip,tripRate:1800},null));

});

test("driver cannot edit another driver's bill or change protected fields", async () => {
  const b = { id, vehicle:id, date:today(), customer:"Test", route:"Local", km100:200, flat:0, batta:0, toll:0, diesel:0, payment:"Cash" };
  const other = crypto.randomUUID();
  for (const override of [{creator:other},{driver:other},{vehicle:other},{date:"2020-01-01"}]) {
    const calls=[];
    const q=async (...args)=>{
      calls.push(args);
      if(args[0].includes("from bills where id=$1 and status")) return [{...b,creator:id,driver:id,rate:2000,status:"Pending",...override}];
      return [{id,rate:2000}];
    };
    await assert.rejects(change(q,driver,"edit",b,crypto.randomUUID()),/forbidden/);
    assert.ok(!calls.some(c=>c[0].startsWith("update bills")));
  }
});
