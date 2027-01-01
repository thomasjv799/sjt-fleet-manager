import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "pg";
import { database } from "../api/store.ts";
import worker from "../api/server.ts";

test("failed connection never queues a rollback or logs secrets", async t => {
  const failure = new Error("password authentication failed: private");
  t.mock.method(Client.prototype, "connect", async () => { throw failure; });
  const query = t.mock.method(Client.prototype, "query", async () => {});
  const end = t.mock.method(Client.prototype, "end", async () => {});
  const log = t.mock.method(console, "error", () => {});
  await assert.rejects(database("postgres://localhost/test", assert.fail), failure);
  assert.equal(query.mock.callCount(), 0);
  assert.equal(end.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments, ["Database connection failed", "authentication", "missing credential", "failed"]);
});
test("unconfigured scheduled reminders do not connect", async () => {
  await worker.scheduled({}, {});
});
