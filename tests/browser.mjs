import { chromium, webkit } from "playwright-core";
import { demo } from "./demo.mjs";
import assert from "node:assert/strict";
const html = await demo();
for (const [engine, width] of [
  [chromium, 1440],
  [chromium, 360],
  [webkit, 390],
  [webkit, 768],
]) {
  const browser = await engine.launch();
  try {
    const p = await browser.newPage({ viewport: { width, height: 860 } });
    await p.route("https://sample.test/", (r) =>
      r.fulfill({ body: html, contentType: "text/html" }),
    );
    await p.goto("https://sample.test/");
    await p.getByText("Preview as admin").click();
    await p.getByText("Pending approvals").waitFor();
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (width <= 760) {
      const dock = p.getByRole("navigation", { name: "Mobile navigation" });
      assert.equal(await dock.getByRole("button").count(), 5);
      const box = await dock.boundingBox();
      assert.ok(box && box.y >= 860 - 120 && box.y + box.height <= 860, "Mobile dock stays at bottom of viewport");
      await dock.getByRole("button", {name:"More",exact:true}).click();
      await p.getByRole("button", {name:"Close menu"}).waitFor();
    }
    await p
      .getByRole("button", { name: /PitStop/ })
      .first()
      .click();
    await p.getByText("Renewal history").waitFor();
    if (width <= 760) assert.equal(await p.getByRole("button", {name:"More",exact:true}).getAttribute("aria-expanded"),"false");
    await p.locator(".vehicleTile").first().click();
    await p.getByRole("button", { name: "Edit details" }).click();
    await p.keyboard.press("Escape");
    await p.getByRole("button", { name: "Edit details" }).click();
    await p.locator("[name=nickname]").fill("Test sedan");
    await p.getByText("Save", { exact: true }).click();
    await p.getByRole("heading", { name: "Test sedan" }).waitFor();
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.getByLabel("Email me about document expiries").check();
    await p.getByLabel("When to send").selectOption("3");
    await p.getByRole("button", { name: "Save reminders" }).click();
    await p.getByText("Reminders on", { exact: true }).waitFor();
    await p.getByRole("button", { name: "All vehicles" }).click();
    await p.getByText("Renew", { exact: true }).first().click();
    await p.locator("[name=expiry]").fill("2031-01-01");
    await p.getByText("Save", { exact: true }).click();
    await p.getByText("2031-01-01", { exact: true }).first().waitFor();
  } finally {
    await browser.close();
  }
}
