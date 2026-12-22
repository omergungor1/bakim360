import { chromium } from "playwright";
import { readFileSync, copyFileSync } from "node:fs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
copyFileSync(".bakim/demo.json", ".bakim/test.json");
let url = "http://localhost:3018";
let server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "dev", "-p", "3018", "-H", "127.0.0.1"],
  {
    env: { ...process.env, BAKIM_DEMO: "1", BAKIM_TEST: "1", APP_ORIGIN: url },
    stdio: ["pipe", "inherit", "inherit"],
  },
);
let b;
try {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {}
    await wait(500);
  }
  b = await chromium.launch({ channel: "chrome" });
  let page = await b.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror", (e) => console.log(e.message));
  let field = (n) => page.locator('[name="' + n + '"]'),
    click = (s) =>
      page.getByRole("button", { name: s, exact: true }).first().click();
  const initial = Promise.withResolvers();
  await page.route(
    "**/api",
    async (route) => {
      await initial.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await page.goto(url + "/giris/metal");
  const splash = page
    .getByRole("status")
    .filter({ hasText: "Bakım 360 yükleniyor" });
  await splash.waitFor();
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 800 });
    await page.screenshot({ path: ".bakim/loader" + width + ".png" });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  assert.ok(
    await splash.evaluate(
      (el) => el.getAnimations({ subtree: true }).length > 0,
    ),
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await splash.evaluate((el) => el.getAnimations({ subtree: true }).length),
    0,
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  initial.resolve();
  await field("username").fill("onur");
  await field("password").fill(
    readFileSync(".bakim/hesaplar.txt", "utf8")
      .split("\n")[0]
      .trim()
      .split(" ")[2],
  );
  await click("Giriş yap");
  await page.locator("h1").filter({ hasText: "Genel Bakış" }).waitFor();
  await page.setViewportSize({ width: 1440, height: 900 });
  const missing = page.getByText("Kayıt bulunamadı veya erişim yok.", {
    exact: false,
  });
  let requests = 0;
  await page.route("**/api", async (route) => {
    const body = route.request().postDataJSON();
    if (body.op === "Liste" && body.id) {
      requests++;
      await wait(550);
    }
    await route.continue();
  });
  for (const [tab, selector] of [
    ["İş Emirleri", "tbody .code"],
    ["Periyodik Bakım", ".panel .row"],
  ]) {
    await click(tab);
    await page
      .getByRole("heading", { name: tab, exact: true, level: 1 })
      .waitFor();
    const item = page.locator(selector).first();
    const code = (await item.innerText()).split(" · ")[0].trim();
    requests = 0;
    await item.click();
    await wait(100);
    assert.equal(await missing.count(), 0, tab + " yüklenirken erişim hatası");
    await page
      .getByRole("status")
      .filter({ hasText: "Kayıt yükleniyor" })
      .waitFor();
    await page.locator(".details h1").filter({ hasText: code }).waitFor();
    assert.equal(requests, 1, tab + " için tek istek");
    await page.goBack();
    await item.waitFor();
  }
  await page.unroute("**/api");
  await click("Genel Bakış");
  await page.locator("h1").filter({ hasText: "Genel Bakış" }).waitFor();
  for (let width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: ".bakim/screen" + width + ".png" });
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      String(width),
    );
  }
  await click("Arıza Bildir");
  await field("asset").selectOption({ index: 1 });
  await field("symptom").fill("Deneme arızası");
  await field("impact").selectOption({ index: 2 });
  await page.locator("dialog .primary").click();
  await page.locator("h1").filter({ hasText: "Deneme arızası" }).waitFor();
  await click("Ata");
  await field("owner").selectOption({ index: 1 });
  await page.locator("dialog .primary").click();
  await click("Kabul Et");
  await page.getByText("Kabul edildi", { exact: false }).first().waitFor();
  await click("Başlat");
  await field("shift").fill("Sabah");
  await page.locator("dialog .primary").click();
  await click("Beklet");
  await field("reason").fill("Malzeme");
  await page.locator("dialog .primary").click();
  await click("Devam Et");
  await field("shift").fill("Sabah");
  await page.locator("dialog .primary").click();
  await click("Çalışmayı Bitir");
  await page.getByRole("button", { name: "Başlat", exact: true }).waitFor();
  await click("Üretimi Başlatıldı Olarak Kaydet");
  await page
    .getByRole("button", { name: "Üretimi Başlatıldı Olarak Kaydet" })
    .waitFor({ state: "hidden" });
  await click("Kaydet");
  for (let k of ["component", "cause", "work"]) await field(k).fill("Örnek");
  await field("method").selectOption({ index: 1 });
  await field("none").check();
  await page.locator("dialog .primary").click();
  await page.locator("dialog").waitFor({ state: "hidden" });
  await click("Kontrole Gönder");
  await click("Kapat");
  await page.getByRole("button", { name: "Yeniden Aç" }).waitFor();
  console.log("Mobil iş emri kapatıldı.");
} finally {
  await b?.close();
  server.kill("SIGTERM");
}
