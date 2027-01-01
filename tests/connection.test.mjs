import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import { database, runtimeUrl, DatabaseUnavailable } from "../api/store.ts";
import worker from "../api/server.ts";

test("failed connection never queues a rollback or logs secrets", async t => {
  const failure = new Error("password authentication failed: private");
  t.mock.method(Client.prototype, "connect", async () => { throw failure; });
  const query = t.mock.method(Client.prototype, "query", async () => {});
  const end = t.mock.method(Client.prototype, "end", async () => {});
  const log = t.mock.method(console, "error", () => {});
  await assert.rejects(database("postgres://localhost/test", assert.fail), DatabaseUnavailable);
  assert.equal(query.mock.callCount(), 0);
  assert.equal(end.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ["Database connection failed", "authentication", "missing credential", "failed"]);
});
test("unconfigured scheduled reminders do not connect", async () => {
  await worker.scheduled({}, {});
});
test("session endpoint preserves TLS and leaves self-hosted targets alone", () => {
  const url = "postgresql://app:encoded%40pass@region.pooler.supabase.com:6543/postgres?sslmode=verify-full";
  assert.equal(runtimeUrl(url), url.replace("6543","5432"));
  const local = "postgresql://localhost:6543/test";
  assert.equal(runtimeUrl(local),local);
});
test("connection failure returns 503 without disclosing internal errors", async t => {
  t.mock.method(Client.prototype, "connect", async () => {throw Error("private");});
  t.mock.method(Client.prototype, "end", async () => {});
  t.mock.method(console, "error", () => {});
  const response = await worker.fetch(new Request("https://example.org/api/data"), {DATABASE_URL:"postgres://localhost/test"});
  assert.equal(response.status,503);
  assert.doesNotMatch(await response.text(), /private|check the record/i);
});
