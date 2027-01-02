import assert from "node:assert/strict";
import { today } from "../shared.ts";

export async function forms(p, role) {
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const click = async (name) => {
    await button(name).click();
    console.log("Clicked", name);
  };
  const dialog = p.getByRole("dialog");
  const fill = async (fields) => {
    for (const [name, value] of Object.entries(fields))
      await dialog.locator('[name="' + name + '"]').fill(value);
  };
  const submit = async (op, fields = {}) => {
    await fill(fields);
    const response = p.waitForResponse((r) =>
      r.url().endsWith("/api/action/" + op),
    );
    await click(role === "admin" ? "Save" : "Submit for approval");
    const res = await response;
    assert.equal(res.status(), 200, op + " " + (await res.text()));
    await dialog.waitFor({ state: "hidden" });
    await p
      .getByText(/^(Changes saved|Vehicle details saved|Expiry date saved)$/)
      .first()
      .waitFor();
    console.log("Submitted", op);
  };
  const act = async (name, op, scope = p) => {
    const updated = p.waitForResponse((r) => r.url().endsWith("/api/data"));
    const response = p.waitForResponse((r) =>
      r.url().endsWith("/api/action/" + op),
    );
    await scope.getByRole("button", { name, exact: true }).first().click();
    assert.equal((await response).status(), 200);
    await updated;
    console.log("Confirmed", name);
  };
  p.on("dialog", (d) => d.accept());
  if (role === "admin") {
    await click("Drivers");
    await click("+ Create driver account");
    const password = "FixtureDriver123";
    await fill({
      name: "Browser",
      code: "BROW",
      password,
      confirmPassword: "MismatchTest12",
    });
    await click("Save");
    await p.getByText("Passwords do not match.").first().waitFor();
    await submit("driver", { confirmPassword: password });
    await click("+ Temporary driver");
    await submit("temporary", {
      name: "Browser Temp",
      code: "BR",
      password,
      confirmPassword: password,
    });
    await p.getByLabel("Search drivers").fill("TEMP-BR");
    await click("Reset password");
    await submit("reset", { password, confirmPassword: password });
    await act("Disable account", "toggle");
    await act("Enable account", "toggle");
    await act("Delete driver (history retained)", "deleteDriver");
    await click("Fleet");
    await click("Add vehicle");
    await submit("vehicle", {
      registration: "ZZ 121",
      model: "Browser Car",
      rate: "20",
      batta: "15",
    });
    const car = p.locator("tr").filter({ hasText: "ZZ121" });
    await car.getByText("Edit rate").click();
    await submit("rates", { rate: "25" });
    await act("Archive", "archive", car);
    await act("Restore", "archive", car);
    await click("Browser Car");
    await click("Edit details");
    await submit("profile", { nickname: "Updated Car" });
    await p.getByLabel("Email me about document expiries").check();
    await p.getByLabel("When to send").selectOption("3");
    const saved = p.waitForResponse((r) =>
      r.url().endsWith("/api/action/email"),
    );
    await click("Save reminders");
    assert.equal((await saved).status(), 200);
    await p.getByText("Reminders on", { exact: true }).waitFor();
    await click("Edit rates");
    await click("Close");
    await click("Add expense");
    await submit("expense", { description: "Browser expense", amount: "8.25" });
    await click("All vehicles");
    await click("Add document");
    await submit("renew", { expiry: "2032-01-10" });
    await click("Renew");
    await submit("renew", { expiry: "2032-04-10" });
    await click("Snooze");
    await submit("snooze", {
      until: new Date(Date.parse(today()) + 3 * 86400000)
        .toISOString()
        .slice(0, 10),
    });
    await click("Trips");
    await click("+ Assign trip");
    await dialog
      .locator("[name=driver]")
      .selectOption({ label: "Driver · AB" });
    await submit("assign", {
      customer: "Browser Trip",
      route: "Test",
      time: "09:30",
    });
    await click("Add bill");
    await dialog.getByLabel("Fixed package").check();
    await submit("bill", {
      customer: "Browser Bill",
      route: "Local",
      flat: "50",
    });
    await click("Ledger");
    await p.getByLabel("Search records").fill("Browser Bill");
    await click("Edit");
    await submit("edit", { customer: "Browser Bill corrected" });
    await p.evaluate(() =>
      Object.defineProperty(navigator, "share", {
        value: async (payload) => (window.shared = payload.text),
      }),
    );
    await click("Receipt");
    await click("Share");
    assert.match(await p.evaluate(() => window.shared), /Local/);
    await p.evaluate(
      () => (window.print = () => (window.printRequested = true)),
    );
    await click("Print / Save PDF");
    assert.ok(await p.evaluate(() => window.printRequested));
    await click("Close");
    const download = p.waitForEvent("download");
    await click("Export CSV");
    assert.equal((await download).suggestedFilename(), "ledger.csv");
    await act("Void", "void");
    await act("Delete bill (audit retained)", "deleteBill");
    await click("Activity log");
    await click("Show more activity");
    await p.getByLabel("Search activity").fill("Browser");
    await p
      .getByLabel("Filter activity category")
      .selectOption({ label: "Deletions" });
  } else {
    await click("Trips");
    await act("Start", "start");
    await click("Log trip");
    if (await dialog.getByLabel("Fixed package").isChecked())
      await dialog.getByLabel("Fixed package").uncheck();
    await submit("bill", { km: "5.25" });
    await click("My bills");
    await click("Edit");
    await submit("edit", { customer: "Driver corrected" });
    await click("Receipt");
    await click("Close");
  }
}
