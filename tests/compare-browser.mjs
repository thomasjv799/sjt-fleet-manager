import { chromium, webkit } from "playwright-core";
import { compare } from "../design/compare.mjs";
import assert from "node:assert/strict";

const html = await compare();
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
    page.on("pageerror",e=>console.log(e.message))
    await page.route("https://sample.test/", route =>
      route.fulfill({body:html,contentType:"text/html"}));
    await page.goto("https://sample.test/");
    const panel = page.frameLocator("iframe");
    await panel.getByText("Welcome back, Thomas").waitFor();
    const amount = await panel.locator(".hero h1").innerText();
    for (const style of ["heritage","glass","auto"]) {
      await page.locator('[data-value="'+style+'"]').click();
      for (const size of ["desktop","phone"]) {
        await page.locator('[data-value="'+size+'"]').click();
        await page.waitForTimeout(300);
        assert.equal(await panel.locator("html").getAttribute("data-look"),style);
        assert.equal(await panel.locator(".hero h1").innerText(),amount);
        assert.ok(await panel.locator("body").evaluate(el=>el.scrollWidth<=el.clientWidth));
        assert.equal(await panel.locator("nav:visible").evaluate(el=>getComputedStyle(el).position==="fixed"),size==="phone");
        console.log(engine.name(),style,size,"passed");
      }
    }
  } finally { await browser.close(); }
}
