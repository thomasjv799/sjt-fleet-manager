// Uses the built SPA and the in-process Hono API after tests/workflows.mjs.
import { forms } from "./forms.mjs";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import app from "../api/server.ts";

const env = {
  DATABASE_URL: process.env.TEST_DATABASE_URL,
  ORIGIN: "https://sample.test",
  MCP_CLIENT: "fixture",
  MCP_REDIRECT: "https://client.test/done",
  GOOGLE_CLIENT_ID: "fixture",
  FIREBASE_KEY: "fixture",
  RESEND_API_KEY: "fixture",
};
assert.equal(
  env.DATABASE_URL,
  "postgresql://postgres:test@127.0.0.1:5432/sjt_test",
);
const browser = await chromium.launch();
const original = globalThis.fetch;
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
  for (const role of ["admin", "driver"]) {
    const p = await browser.newPage();
    p.setDefaultTimeout(10000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route("**/*", async (route) => {
      const req = route.request(),
        url = new URL(req.url());
      if (url.href === "https://accounts.google.com/gsi/client")
        return route.fulfill({
          contentType: "application/javascript",
          body: `
          window.google={accounts:{id:{
            initialize(opts){this.opts=opts},
            renderButton(el){el.innerHTML='<button>Fixture Google</button>';el.onclick=()=>this.opts.callback({credential:"fixture"})}
          }}}`,
        });
      if (url.origin === "https://client.test")
        return route.fulfill({ body: "Fixture client" });
      if (url.origin !== env.ORIGIN) return route.abort();
      if (url.pathname.startsWith("/api/")) {
        const res = await app.fetch(
          new Request(req.url(), {
            method: req.method(),
            headers: await req.allHeaders(),
            body: req.postData(),
          }),
          env,
        );
        return route.fulfill({
          status: res.status,
          headers: Object.fromEntries(res.headers),
          body: await res.text(),
        });
      }
      if (url.pathname === "/")
        return route.fulfill({ path: "dist/index.html" });
      if (/^\/assets\/[\w-]+\.(js|css)$/.test(url.pathname))
        return route.fulfill({ path: "dist" + url.pathname });
      return route.abort();
    });
    const btn = (name) => p.getByRole("button", { name, exact: true }).first();
    await p.goto(env.ORIGIN);
    if (role === "admin") await btn("Fixture Google").click();
    else {
      await p.fill("[name=code]", "ab");
      await p.fill("[name=password]", "sample1234567");
      await btn("Driver sign in").click();
    }
    await btn("Sign out").waitFor();
    const cookie = (await p.context().cookies()).find(
      (c) => c.name === "__Host-sjt_session",
    );
    assert.ok(
      cookie?.secure && cookie.httpOnly && cookie.sameSite === "Strict",
    );
    await p.reload();
    await btn("Sign out").waitFor();
    console.log(role, "restored after reload");
    for (const width of [360, 768, 1440]) {
      await p.setViewportSize({ width, height: 860 });
      for (let name of role === "admin"
        ? [
            "Overview",
            "Fleet",
            "Drivers",
            "Trips",
            "Monthly",
            "Activity log",
            "PitStop",
            "Ledger",
            "Add bill",
          ]
        : ["Overview", "Trips", "My bills", "Add bill"]) {
        if (width === 360 && name === "Overview") name = "Home";
        if (
          width === 360 &&
          ["Drivers", "Monthly", "Activity log", "PitStop", "Ledger"].includes(
            name,
          )
        )
          await btn("More").click();
        const nav = p
          .locator("nav:visible, #mobileMore:visible")
          .getByRole("button", { name: new RegExp("^" + name) })
          .first();
        await nav.click();
        if (name === "Add bill") await p.getByRole("dialog").waitFor();
        const state = await p.evaluate(() => ({
          width: document.documentElement.scrollWidth,
          buttons: [
            ...new Set(
              Array.from(document.querySelectorAll("button"))
                .filter((b) => b.offsetWidth)
                .map((b) => b.ariaLabel || b.innerText.trim()),
            ),
          ],
          fields: Array.from(document.querySelectorAll("input,select")).map(
            (x) => x.name || x.ariaLabel,
          ),
        }));
        console.log(role, width, name, JSON.stringify(state));
        assert.ok(state.width <= width, "overflow " + name + " " + state.width);
        if (name === "Add bill") await btn("Close").click();
      }
    }
    if (role === "admin") {
      await btn("Monthly").click();
      assert.ok(await btn("TESTQA").isDisabled());
      assert.ok(await btn("TEST1").isEnabled());
      console.log(
        "Monthly driver totals",
        await p.locator(".row.totalsGrid").allTextContents(),
      );
      assert.ok(
        await p
          .locator(".row.totalsGrid")
          .filter({ hasText: "Test Driver" })
          .count(),
      );
      await btn("Ledger").click();
      const row = p.locator(".row").filter({ hasText: "Example" }).first();
      await row.getByText("Edit", { exact: true }).click();
      const values = await p
        .locator("dialog select, [role=dialog] select")
        .evaluateAll((xs) =>
          xs.map((x) => [x.name, x.selectedOptions[0]?.text]),
        );
      console.log("Historical edit", values);
      assert.ok(
        values.some(([k, v]) => k === "vehicle" && v?.includes("TESTQA")),
      );
      assert.ok(
        values.some(([k, v]) => k === "driver" && v?.includes("Test Driver")),
      );
      assert.equal(
        await p
          .locator("[role=dialog] form")
          .evaluate((f) => f.checkValidity()),
        false,
      );
      await btn("Close").click();
    }
    await forms(p, role);
    await p.goto(env.ORIGIN + "/?consent=1&client_id=fixture");
    await p.getByText("Connect fleet assistant?", { exact: true }).waitFor();
    assert.equal(
      await btn("Allow read access").count(),
      role === "admin" ? 1 : 0,
    );
    await p.getByText("Cancel", { exact: true }).click();
    await btn("Sign out").waitFor();
    if (role === "admin") {
      const params = new URLSearchParams({
        consent: "1",
        client_id: env.MCP_CLIENT,
        redirect_uri: env.MCP_REDIRECT,
        code_challenge_method: "S256",
        code_challenge: "a".repeat(43),
        response_type: "code",
        state: "fixture",
      });
      await p.goto(env.ORIGIN + "/?" + params);
      await btn("Allow read access").click();
      await p.waitForURL("https://client.test/done?**");
      assert.ok(new URL(p.url()).searchParams.get("code"));
      await p.goto(env.ORIGIN);
    }
    await btn("Appearance").click();
    await btn("Sign out").click();
    await btn("Driver sign in").waitFor();
    await p.reload();
    await btn("Driver sign in").waitFor();
    assert.ok(
      !(await p.context().cookies()).some(
        (c) => c.name === "__Host-sjt_session",
      ),
    );
    assert.deepEqual(errors, []);
    console.log(role, "signed out and stayed signed out");
    await p.close();
  }
} finally {
  globalThis.fetch = original;
  await browser.close();
}
