import test from "node:test";
import { JSDOM } from "jsdom";
import assert from "node:assert/strict";
import { demo } from "./demo.mjs";
const html = await demo();
const tick = () => new Promise((r) => setTimeout(r, 65));
for (const role of ["admin", "driver"])
  test("interactive " + role + " flow", async () => {
    const env = new JSDOM(html, {
      url: "https://demo.test/",
      runScripts: "dangerously",
      beforeParse(w) {
        w.scrollTo = () => {};
        w.confirm = () => true;
        w.structuredClone = structuredClone;
      },
    });
    const doc = env.window.document;
    async function click(s) {
      await tick();
      const el = [...doc.querySelectorAll("button")].find(
        (x) => x.textContent.trim() === s,
      );
      assert.ok(el, s + " missing");
      el.click();
      await tick();
    }
    try {
      await click("Preview as " + role);
      if (role === "admin") {
        await click("Approve");
        assert.match(
          doc.getElementById("root").textContent,
          /2 bills awaiting approval/,
        );
        await click("Fleet");
        await click("PitStop");
        await click("Renew");
        assert.ok(doc.querySelector("[name=expiry]"));
        doc.querySelector("[name=expiry]").value = "2031-01-01";
        await click("Save");
        assert.match(doc.getElementById("root").textContent, /2031-01-01/);
      } else {
        assert.doesNotMatch(
          doc.getElementById("root").textContent,
          /Reset password|Net revenue|PitStop/,
        );
        await click("Log trip");
        doc.querySelector("[name=customer]").value = "Test Rider";
        doc.querySelector("[name=route]").value = "Kochi";
        doc.querySelector("[name=km]").value = "45";
        await click("Submit for approval");
        assert.match(doc.getElementById("root").textContent, /Test Rider/);
      }
    } finally {
      env.window.close();
    }
  });
