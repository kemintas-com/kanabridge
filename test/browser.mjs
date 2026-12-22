// Run with Playwright installed separately. Set DEMO_URL to check a deployment.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { once } from "node:events";
const { chromium, webkit } = await import(
  process.env.PLAYWRIGHT_MODULE || "playwright"
);
const server = createServer(async (req, res) => {
  const name = req.url === "/" ? "index.html" : req.url.slice(1);
  if (!/^[\w-]+\.(html|mjs|css|wasm|svg|bin)$/.test(name))
    return res.writeHead(404).end();
  const types = {
    html: "text/html",
    mjs: "text/javascript",
    css: "text/css",
    svg: "image/svg+xml",
    wasm: "application/wasm",
  };
  try {
    const bytes = await readFile("docs/" + name);
    res
      .writeHead(200, {
        "Content-Type": types[name.split(".")[1]] || "application/octet-stream",
      })
      .end(bytes);
  } catch {
    res.writeHead(404).end();
  }
});
let url = process.env.DEMO_URL;
if (!url) {
  server.listen(0, "localhost");
  await once(server, "listening");
  url = "http://localhost:" + server.address().port + "/";
}
async function check(type, width, height) {
  const browser = await type.launch();
  try {
    const context = await browser.newContext({
      viewport: { width, height },
      isMobile: width < 600,
      hasTouch: width < 600,
    });
    const page = await context.newPage();
    const errors = [],
      requests = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (req) => requests.push(req.url()));
    await page.goto(url);
    await page.waitForSelector("#status.ready", { timeout: 60000 });
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    const ready = await page.evaluate(() =>
      Math.round(performance.getEntriesByName("kanabridge-ready")[0].startTime),
    );
    console.log(
      type.name(),
      width,
      ready,
      "ms to ready",
      requests.length,
      "requests",
    );
    if (process.env.SHOTS)
      await page.screenshot({
        path: process.env.SHOTS + "/" + width + ".png",
        fullPage: true,
      });
    assert.ok(requests.every((u) => u.startsWith(url) && !u.includes("?")));
    requests.length = 0;
    await context.setOffline(true);
    const text = (id) => page.locator("#" + id).textContent();
    assert.deepEqual(JSON.parse(await text("response")), {
      reading: "はし",
      candidates: ["橋", "箸", "端"],
    });
    await page.locator("#choices button").nth(1).click();
    assert.equal(await text("preedit"), "箸");
    await page.keyboard.press("Enter");
    assert.equal(await text("committed"), "箸");
    await page.keyboard.press("Escape");
    assert.equal(await text("preedit"), "はし");
    await page.locator("#choices button").nth(1).click();
    await page.keyboard.press("ArrowDown");
    assert.equal(await text("preedit"), "端");
    await page.keyboard.press("ArrowUp");
    assert.equal(await text("preedit"), "箸");
    await page.locator("#choices button").nth(1).click();
    await page.keyboard.press("Escape");
    assert.equal(await text("preedit"), "はし");
    await page.locator("#choices button").nth(1).click();
    await page.click("#commit");
    assert.equal(await text("committed"), "箸");
    for (const limit of ["5", "1", "3"]) {
      await page.selectOption("#limit", limit);
      assert.equal(await text("committed"), "箸");
      assert.equal(await text("preedit"), "—");
      assert.equal(await text("hint"), "Committed");
      assert.equal(await page.locator("#choices button").count(), Number(limit));
    }
    await page.click("#language");
    assert.equal(await page.locator("html").getAttribute("lang"), "ja");
    assert.equal(await text("committed"), "箸");
    await page.click("#cancel");
    assert.equal(await text("preedit"), "はし");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    await page.selectOption("#limit", "1");
    for (const input of ["かいぎしつ", "kaigishitsu", "kyouhatenkigaii"]) {
      await page.fill("#input", input);
      const result = JSON.parse(await text("response"));
      assert.deepEqual(result.candidates, [
        input.startsWith("ky") ? "今日は天気がいい" : "会議室",
      ]);
      await page.press("#input", "Enter");
      assert.equal(await text("committed"), result.candidates[0]);
      await page.press("#input", "Escape");
      assert.equal(await text("preedit"), result.reading);
    }
    await page.fill("#input", "あ".repeat(32));
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.fill("#input", "<invalid>");
    assert.equal(await text("response"), "RangeError");
    await page.click("#language");
    const choose = (mode) => page.click(`#modes input[value="${mode}"] + span`);
    await page.selectOption("#limit", "5");
    await page.fill("#input", "1kairobi-");
    assert.equal(await text("preedit"), "1階ロビー");
    assert.equal(await text("call"), 'kb.convert("1kairobi-", 5, "romaji")');
    await choose("preserve");
    assert.equal(await text("preedit"), "1kairobi-");
    assert.equal(await text("call"), 'kb.convert("1kairobi-", 5, "preserve")');
    for (const word of ["constructor", "toString", "hasOwnProperty", "__proto__"]) {
      await page.fill("#input", word);
      assert.equal(await text("choices"), word);
    }
    await page.fill("#input", "かいき\u3099しつ");
    assert.equal(await text("preedit"), "会議室");
    await page.click("#examples button:text-is('lab-Aとう')");
    assert.equal(await text("preedit"), "lab-A棟");
    await page.click("#examples button:text-is('1かいろびー')");
    assert.equal(await text("preedit"), "1階ロビー");
    await page.click("#examples button:text-is('だい1かい')");
    assert.equal(await text("preedit"), "第1回");
    await page.locator("#choices button").nth(1).click();
    await page.click("#commit");
    assert.equal(await text("committed"), "第1階");
    await page.click("#cancel");
    assert.equal(await text("preedit"), "だい1かい");
    await page.fill("#input", " X ".repeat(32));
    assert.equal(await text("preedit"), " X ".repeat(32));
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.fill("#input", "<b>かいぎしつ</b>");
    assert.equal(await text("preedit"), "<b>会議室</b>");
    assert.equal(await page.locator("#preedit b").count(), 0);
    await page.fill("#input", "X".repeat(97));
    assert.equal(await text("response"), "RangeError");
    await choose("romaji");
    await page.click("#examples button:text-is('gennkann')");
    assert.equal(await text("preedit"), "玄関");
    assert.equal(await page.locator("#choices span").first().textContent(), "entrance");
    for (const [input, first] of [["'honkan' 1F", "'本館' 1F"], ["gennkann", "玄関"],
      ["gaxtsukou", "学校"], ["kan'i", "簡易"]]) {
      await page.fill("#input", input);
      assert.equal(await text("preedit"), first);
    }
    await page.fill("#input", "1k");
    assert.equal(await text("preedit"), "1k");
    assert.ok(await page.isDisabled("#commit"));
    await page.press("#input", "Enter");
    await page.locator("#input").pressSequentially("ai");
    assert.equal(await text("preedit"), "1階");
    await page.click("#clear");
    await page.click("#examples button");
    assert.equal(await text("preedit"), "橋");
    assert.deepEqual(
      await page.evaluate(() => [localStorage.length, sessionStorage.length]),
      [0, 0],
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
  } finally {
    await browser.close();
  }
}
try {
  await check(chromium, 1280, 900);
  await check(process.env.WEBKIT ? webkit : chromium, 390, 844);
  await check(chromium, 320, 720);
} finally {
  server.close();
}
