// Run after CI's shared.sql and enrollment fixtures, in a disposable DB only.
import assert from "node:assert/strict";
import app, { hash } from "../api/server.ts";
import { database } from "../api/store.ts";
import { operations, today } from "../shared.ts";

const env = {
  DATABASE_URL: process.env.TEST_DATABASE_URL,
  ORIGIN: "https://sample.test",
  FIREBASE_KEY: "fixture",
  MCP_CLIENT: "fixture",
  MCP_REDIRECT: "https://client.test/done",
  RESEND_API_KEY: "fixture",
};
assert.equal(
  env.DATABASE_URL,
  "postgresql://postgres:test@127.0.0.1:5432/sjt_test",
);
const sql = (query, ...args) =>
  database(env.DATABASE_URL, (q) => q(query, ...args));
async function request(path, body, token, key = crypto.randomUUID()) {
  const headers = { origin: env.ORIGIN, "Idempotency-Key": key };
  if (token) headers.authorization = "Bearer " + token;
  return app.fetch(
    new Request(env.ORIGIN + path, {
      method: body ? "POST" : "GET",
      headers,
      body: body instanceof URLSearchParams ? body : JSON.stringify(body),
    }),
    env,
  );
}
let checks = 0;
async function check(path, body, token, status = 200, key) {
  const res = await request(path, body, token, key);
  assert.equal(
    res.status,
    status,
    path + " expected " + status + " got " + res.status,
  );
  console.log(++checks, path, status);
  return res;
}
const original = globalThis.fetch;
let admin;
try {
  globalThis.fetch = async (url) => {
    assert.ok(url.startsWith("https://identitytoolkit.googleapis.com/"));
    return Response.json({
      providerId: "google.com",
      emailVerified: true,
      email: "fixture@example.test",
      localId: "test",
      idToken: "fixture",
    });
  };
  admin = (await (await check("/api/login", { credential: "fixture" })).json())
    .token;
} finally {
  globalThis.fetch = original;
}
const action = (op, body, token = admin, status, key) =>
  check("/api/action/" + op, body, token, status, key);
const data = async (token = admin) =>
  (await check("/api/data", undefined, token)).json();
for (const path of [
  "/api/config",
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-authorization-server",
])
  await check(path);
await check("/authorize", undefined, undefined, 302);
await check("/mcp", undefined, undefined, 405);
const credentials = { code: "QA01", password: "sampleFixture123" };
await action("driver", { ...credentials, name: "Test Driver" });
await action("temporary", { ...credentials, code: "TEMP-QA", name: "Temp" });
const drivers = (await data()).drivers;
const id = drivers.find((x) => x.code === credentials.code).id;
await action("deleteTemporary", {
  id: drivers.find((x) => x.code === "TEMP-QA").id,
});
const login = async () =>
  (await (await check("/api/login", credentials)).json()).token;
const driver = await login();
for (const op of Object.keys(operations)) {
  if (!["bill", "edit", "start"].includes(op))
    await action(op, {}, driver, 403);
}
await action("vehicle", {
  registration: "TESTQA",
  model: "QA",
  rate: 2000,
  batta: 0,
});
const vehicle = (await data()).vehicles.find(
  (x) => x.registration === "TESTQA",
).id;
await action("profile", { id: vehicle, nickname: "Test Car" });
await action("rates", { id: vehicle, rate: 2500, batta: 100 });
await sql(
  "insert into mail_config(sender,recipient) values('sender@example.test','recipient@example.test') on conflict do nothing",
);
await action("email", { id: vehicle, enabled: true, lead: 3 });
const date = today();
const until = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
await action("renew", { vehicle, kind: "Insurance", expiry: until });
const doc = (await data()).documents.find((x) => x.vehicle === vehicle);
await action("snooze", { id: doc.id, until: date }, admin, 400);
await action("snooze", { id: doc.id, until });
await action("expense", { vehicle, date, description: "Fuel", amount: 100 });
const trip = { driver: id, vehicle, date, customer: "Example", route: "Local" };
await action("assign", { ...trip, time: "09:00" });
await action("archive", { id: vehicle }, admin, 409);
await action("deleteDriver", { id }, admin, 400);
const job = (await data(driver)).jobs[0].id;
await action("start", { id: job }, driver);
await action("start", { id: job }, driver, 409);
const bill = {
  ...trip,
  km100: 200,
  flat: 0,
  batta: 0,
  toll: 0,
  diesel: 0,
  payment: "Cash",
};
await action("bill", { ...bill, date: until }, driver, 400);
await action("bill", { ...bill, km100: 0 }, driver, 400);
const key = crypto.randomUUID();
await Promise.all(
  Array.from({ length: 4 }, () =>
    action("bill", { ...bill, job }, driver, 200, key),
  ),
);
const bills = (await data(driver)).bills;
assert.equal(bills.length, 1);
assert.equal(bills[0].gross, 5000);
const ref = { id: bills[0].id };
await action("edit", { ...bill, ...ref, date: until }, driver, 403);
const consent = {
  client_id: env.MCP_CLIENT,
  redirect_uri: env.MCP_REDIRECT,
  code_challenge_method: "S256",
  code_challenge: await hash("x".repeat(43)),
  response_type: "code",
  scope: "fleet.read",
};
await check("/api/consent", consent, driver, 403);
const { redirect } = await (await check("/api/consent", consent, admin)).json();
const grant = new URLSearchParams({
  ...consent,
  code: new URL(redirect).searchParams.get("code"),
  grant_type: "authorization_code",
  code_verifier: "x".repeat(43),
});
const mcp = (await (await check("/token", grant)).json()).access_token;
await check("/token", grant, undefined, 400);
await check("/api/data", undefined, mcp, 401);
const rpc = async (method, params) =>
  (
    await (
      await check("/mcp", { jsonrpc: "2.0", id: 1, method, params }, mcp)
    ).json()
  ).result;
await rpc("initialize");
await action("assign", { ...trip, time: "12:30" });
const dates = [];
for (const { name } of (await rpc("tools/list")).tools) {
  const args =
    name === "monthly_trip_summary" ? { month: date.slice(0, 7) } : {};
  const rows = JSON.parse(
    (await rpc("tools/call", { name, arguments: args })).content[0].text,
  );
  if (name === "active_assignments") {
    const active = rows.find((x) => x.registration === "TESTQA");
    assert.equal(active.date, date);
    await action("bill", { ...bill, job: active.id });
  }
  if (name === "pending_bills")
    dates.push(rows.find((x) => x.id === ref.id).date);
  if (name === "document_expiries")
    dates.push(rows.find((x) => x.registration === "TESTQA").expiry);
}
console.log("MCP calendar dates", dates, "expected", date, until);
assert.deepEqual(dates, [date, until]);
await action("approve", ref);
await action("edit", { ...bill, ...ref, customer: "Corrected" }, driver);
assert.equal(
  (await data()).bills.find((x) => x.id === ref.id).status,
  "Pending",
);
await action("reject", ref);
await action("edit", { ...bill, ...ref }, driver);
const reviews = await Promise.all(
  ["approve", "reject"].map((op) => request("/api/action/" + op, ref, admin)),
);
assert.deepEqual(reviews.map((x) => x.status).sort(), [200, 409]);
if (reviews[1].ok) {
  await action("edit", { ...bill, ...ref }, driver);
  await action("approve", ref);
}
await action("void", ref);
await action("deleteBill", ref);
await action("archive", { id: vehicle });
await action("reset", { id, password: credentials.password });
await check("/api/data", undefined, driver, 401);
const next = await login();
await action("toggle", { id });
await check("/api/data", undefined, next, 401);
await action("deleteDriver", { id });
const expiring = (
  await (
    await check("/api/login", { code: "AB", password: "sample1234567" })
  ).json()
).token;
await sql(
  "update sessions set expires=now()-interval '1 minute' where token=$1",
  await hash(expiring),
);
await check("/api/data", undefined, expiring, 401);
await action("logout", {});
await check("/api/data", undefined, admin, 401);
assert.equal(
  (
    await sql("select count(*)::int n from expenses where vehicle=$1", vehicle)
  )[0].n,
  1,
);
console.log("Workflow checks passed");
