import test from "node:test";
import assert from "node:assert/strict";
import { digest } from "../api/mail.ts";
import { operations, authorize } from "../shared.ts";
test("email preferences are restricted to Google admins and fixed lead times", () => {
  for (const [role, provider] of [
    ["driver", "password"],
    ["admin", "password"],
  ])
    assert.throws(() => authorize({ role, provider }, "email"));
  authorize({ role: "admin", provider: "google.com" }, "email");
  const pref = { id: crypto.randomUUID(), enabled: true, lead: 7 };
  operations.email.parse(pref);
  for (const fields of [{ lead: 2 }, { recipient: "outside@example.invalid" }])
    assert.throws(() => operations.email.parse({ ...pref, ...fields }));
});
test("digest skips empty batches, groups records and rejects provider errors", async () => {
  const rows = [];
  const q = async (sql) =>
    sql.includes("mail_config")
      ? [{ sender: "sender@example.invalid", recipient: "to@example.invalid" }]
      : rows;
  await digest(q, "mock", () => assert.fail());
  rows.push(
    { registration: "CAR", kind: "Insurance", expiry: "2030-02-03" },
    { registration: "BUS", kind: "Permit", expiry: "2030-02-03" },
  );
  const ids = [];
  for (const ok of [false, true]) {
    const result = digest(q, "mock", async (url, options) => {
      ids.push(options.headers["Idempotency-Key"]);
      const body = JSON.parse(options.body);
      assert.deepEqual(body.to, ["to@example.invalid"]);
      assert.match(body.text, /CAR.*Insurance\n?.*\nBUS.*Permit/);
      return { ok };
    });
    if (ok) await result;
    else await assert.rejects(result, /delivery/);
  }
  assert.equal(ids.length, 2);
  assert.equal(ids[0], ids[1]);
});
