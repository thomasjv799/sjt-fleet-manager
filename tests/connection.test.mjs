import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import { database, DatabaseUnavailable } from "../api/store.ts";
import worker, { databaseUrl } from "../api/server.ts";

test("failed connection never queues a rollback or logs secrets", async t => {
  const failure = new Error("password authentication failed: private");
  t.mock.method(Client.prototype, "connect", async () => { throw failure; });
  const query = t.mock.method(Client.prototype, "query", async () => {});
  const end = t.mock.method(Client.prototype, "end", async () => {});
  const log = t.mock.method(console, "error", () => {});
  await assert.rejects(database("postgres://localhost/test", assert.fail), DatabaseUnavailable);
  assert.equal(query.mock.callCount(), 0);
  assert.equal(end.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ["Database connection failed", "authentication", "initial"]);
});
test("unconfigured scheduled reminders do not connect", async () => {
  await worker.scheduled({}, {});
});
test("missing runtime configuration is treated as an outage", async () => {
  await assert.rejects(database(undefined, assert.fail), DatabaseUnavailable);
});
test("connection failure returns 503 without disclosing internal errors", async t => {
  t.mock.method(Client.prototype, "connect", async () => {throw Error("private");});
  t.mock.method(Client.prototype, "end", async () => {});
  t.mock.method(console, "error", () => {});
  const response = await worker.fetch(new Request("https://example.org/api/data"), {DATABASE_URL:"postgres://localhost/test"});
  assert.equal(response.status,503);
  assert.doesNotMatch(await response.text(), /private|check the record/i);
});
test("Worker prefers request-scoped Hyperdrive while Node uses DATABASE_URL", () => {
  const env = {DATABASE_URL:"postgresql://localhost/test"};
  assert.equal(databaseUrl(env), env.DATABASE_URL);
  const binding = { connectionString: "postgresql://local-proxy/test" };
  assert.equal(databaseUrl({...env,HYPERDRIVE:binding}), binding.connectionString);
  binding.connectionString = "";
  assert.throws(() => databaseUrl({...env,HYPERDRIVE:binding}), DatabaseUnavailable);
});
