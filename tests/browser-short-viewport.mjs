// Run after Expo web export: GPS_TEST_WEB=/path/to/web node tests/browser-short-viewport.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || "playwright");
const web = resolve(process.env.GPS_TEST_WEB || "dist");
const server = createServer(async (req,res) => {
  const asset = new URL(req.url,"http://127.0.0.1").pathname.slice(1) || "index.html";
  if (!/^[\w./-]+$/.test(asset) || asset.split("/").includes("..")) return res.writeHead(404).end();
  try {
    const data = await readFile(resolve(web, asset));
    res.writeHead(200, { "Content-Type": asset.endsWith(".js") ? "text/javascript" : "text/html" }).end(data);
  } catch {
    res.writeHead(404).end();
  }
});
const browser = await chromium.launch(process.env.CHROMIUM_BIN ? {
  executablePath:process.env.CHROMIUM_BIN,args:["--no-sandbox","--disable-dev-shm-usage"]
} : {});
try {
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const url = "http://127.0.0.1:" + server.address().port;
  for (const [width,height,zoom] of [[640,420,2],[320,640,1],[1440,900,1]]) {
    const context = await browser.newContext({viewport:{width,height}});
    await context.route("**/*", r => r.request().url().startsWith(url + "/") ? r.continue() : r.abort());
    await context.addInitScript(() => {
      let next = 0;
      Object.defineProperty(navigator, "permissions", { value: {
        query: async () => ({ state: "granted" }),
      }});
      Object.defineProperty(navigator, "geolocation", { value: {
        watchPosition(success, error) {
          const id = ++next;
          setTimeout(() => id === 1
            ? error({code:1,PERMISSION_DENIED:1,message:"fixture permission required"})
            : success({coords:{speed:25,accuracy:4},timestamp:Date.now()}),0);
          return id;
        },
        clearWatch() {},
      }});
    });
    const page = await context.newPage();
    await page.goto(url);
    await page.addStyleTag({content:`html {zoom:${zoom * 100}%}`});
    const retry = page.getByRole("button",{name:"다시 확인"});
    await retry.waitFor();
    const brand = page.getByText("GPSpeed",{exact:true});
    const caption = page.getByText("GPS 현재 속도",{exact:true});
    const unit = page.getByRole("button",{name:/속도 단위 변경/});
    await unit.focus();
    await page.keyboard.press("Tab");
    assert.equal(await retry.evaluate(el => el === document.activeElement),true,"keyboard reaches retry without leaving app");
    const button = await retry.boundingBox();
    assert(button.y >= -1 && button.y + button.height <= height + 1,`full retry must be in view after keyboard focus: ${JSON.stringify(button)}`);
    await page.keyboard.press("Shift+Tab");
    assert.equal(await unit.evaluate(el => el === document.activeElement),true);
    const titleBox = await brand.boundingBox();
    const captionBox = await caption.boundingBox();
    assert(titleBox.y + titleBox.height <= captionBox.y + 1,"brand and measurement caption do not overlap at large text");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.getByText("정확도 ±4 m").waitFor();
    assert.equal(await retry.count(),0);
    assert.equal(await page.locator("html").getAttribute("lang"),"ko");
    await unit.focus();
    await page.keyboard.press("Enter");
    assert.match(await unit.getAttribute("aria-label"), /mph/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1),true);
    console.log(`PASS ${width}×${height} zoom ${zoom}x: keyboard retry, reachable buttons, readable title, correct synthetic GPS result`);
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
