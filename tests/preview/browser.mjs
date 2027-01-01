// Optional, run against a built preview: node --test tests/preview/browser.mjs
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { after, before, test } from "node:test";
import { openBrowser } from "../../preview/browser.mjs";
import { localizedPages, OUTPUT_ROOT } from "../site-fixtures.mjs";

const origin = "http://127.0.0.1:48237";
const home = origin + "/jorpago2/maqueta/firma/";
const latest = localizedPages.get("es").map((post) => post.weekStart).filter(Boolean).sort().at(-1);
const edition = `blog/${latest}/`;
const routes = ["", "404.html", "investigacion/", "docencia/", "software/", "investigar/", "recursos/",
  "trayectoria/", "trayectoria/cv/", "trayectoria/libro/", "contacto/", "blog/", edition];
const sizes = [[390, 844], [768, 1024], [831, 600], [832, 600], [1024, 768], [1280, 800], [1440, 900]];

let browser;
before(async () => { browser = await openBrowser(); });
after(async () => { await browser?.close(); });

test("the browser can read every RSS item and discover the feed from the blog", async (t) => {
  const page = await localPage(t);
  for (const [code, suffix] of [["es", ""], ["en", "en/"], ["ca", "va/"]]) {
    await page.goto(home + "blog/" + suffix);
    const url = await page.locator('head link[type="application/rss+xml"]').getAttribute("href");
    const xml = await readFile(path.join(OUTPUT_ROOT, "maqueta/firma/blog", suffix, "feed.xml"), "utf8");
    const parsed = await page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, "application/xml");
      if (doc.querySelector("parsererror")) throw new Error(doc.querySelector("parsererror").textContent);
      return {
        self: doc.getElementsByTagNameNS("http://www.w3.org/2005/Atom", "link")[0].getAttribute("href"),
        items: [...doc.querySelectorAll("rss > channel > item")].map((item) => ({
          title: item.querySelector("title").textContent,
          description: item.querySelector("description").textContent,
        })),
      };
    }, xml);
    assert.equal(parsed.self, url);
    const posts = localizedPages.get(code).filter((post) => post.weekStart)
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
    assert.deepEqual(parsed.items, posts.map(({ title, description }) => ({ title, description })));
  }
});

async function localPage(t, external = (route) => route.fulfill({ status: 204 })) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Serve files straight from the build. No port is opened and no publisher is contacted.
  await page.route("**/*", (request) => {
    const url = new URL(request.request().url());
    if (url.origin !== origin || !url.pathname.startsWith("/jorpago2/")) return external(request);
    const file = decodeURIComponent(url.pathname.slice("/jorpago2/".length));
    return request.fulfill({ path: path.join(OUTPUT_ROOT, file, file.endsWith("/") ? "index.html" : "") });
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  return page;
}

test("keyboard users can skip the banner, then continue inside the main content", async (t) => {
  const page = await localPage(t);
  for (const route of ["", "404.html", "docencia/va/", "blog/en/", edition]) {
    await page.goto(home + route);
    await page.keyboard.press("Tab");
    const skip = page.locator(".skip-link:focus");
    assert.equal(await skip.count(), 1, route);
    assert.equal(await skip.evaluate((el) => getComputedStyle(el).clipPath), "none");
    assert.ok(await skip.evaluate((el) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(left + width / 2, top + height / 2));
    }), `covered skip link: ${route}`);
    await page.keyboard.press("Enter");
    await page.locator("main:focus").waitFor({ timeout: 2500 });
    await page.keyboard.press("Tab");
    assert.ok(await page.evaluate(() => document.activeElement.closest("main") !== null), route);
  }
});

test("the CV shows the latest conference year and restores keyboard choices after printing", async (t) => {
  const page = await localPage(t);
  for (const suffix of ["", "va/", "en/"]) {
    await page.goto(home + "trayectoria/cv/" + suffix);
    await page.locator('.contents a[href="#conferences"]').press("Enter");
    const years = page.locator("#conferences details");
    const state = () => years.evaluateAll((items) => items.map((item) => item.open));
    const first = await state();
    assert.ok(first[0] && first.slice(1).every((open) => !open));
    await years.first().locator("summary").press("Enter");
    await years.last().locator("summary").press("Space");
    const changed = await state();
    assert.ok(!changed[0] && changed.at(-1));
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    assert.ok((await state()).every(Boolean));
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    assert.deepEqual(await state(), changed);
  }
});

test("all Firma layouts keep the banner clickable and the heading below it", async (t) => {
  const page = await localPage(t);
  for (const route of routes) {
    await page.goto(home + route);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.getByRole("banner").count(), 1, route);
    assert.equal(await page.getByRole("main").getByRole("heading", { level: 1 }).count(), 1, route);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const problems = await page.evaluate(() => {
        const issues = [];
        const banner = document.querySelector("header");
        if (document.documentElement.scrollWidth > innerWidth) issues.push("horizontal overflow");
        if (document.querySelector("h1").getBoundingClientRect().top < banner.getBoundingClientRect().bottom) {
          issues.push("heading overlaps banner");
        }
        for (const link of banner.querySelectorAll("a")) {
          const { left, top, width, height } = link.getBoundingClientRect();
          const hit = document.elementFromPoint(left + width / 2, top + height / 2);
          if (!link.contains(hit)) issues.push("covered link: " + link.href);
        }
        return issues;
      });
      assert.deepEqual(problems, [], `${route} ${width}×${height}`);
    }
  }
});

test("the translated research training links lead to keyboard-accessible PhD topics", async (t) => {
  const page = await localPage(t);
  for (const suffix of ["", "va/", "en/"]) {
    for (const source of ["docencia/", "investigacion/"]) {
      await page.goto(home + source + suffix);
      await page.evaluate(() => document.fonts.ready);
      const link = page.locator('.advice-link [data-headline="investigar"]');
      const title = await link.evaluate((a) => a.firstChild.textContent.trim());
      for (const width of [320, 360, 390, 832, 912, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        const attached = await link.evaluate((a) => {
          const label = document.createRange();
          label.selectNodeContents(a.firstChild);
          const arrow = a.querySelector("[aria-hidden]").getBoundingClientRect();
          return arrow.top < Array.from(label.getClientRects()).at(-1).bottom;
        });
        assert.ok(attached, `${source}${suffix} at ${width}px leaves the arrow on a separate line`);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await link.press("Enter");
      await page.waitForURL(home + "investigar/" + suffix);
      assert.equal(await page.locator("h1").innerText(), title);
    }
    await page.locator('a[href="#doctorado"]').press("Enter");
    const topics = page.locator("#doctorado details");
    assert.equal(await topics.count(), 4);
    for (const item of await topics.all()) {
      const summary = item.locator("summary");
      await summary.press("Enter");
      assert.equal(await item.locator("p").isVisible(), true);
      await summary.press("Space");
      assert.equal(await item.locator("p").isVisible(), false);
    }
  }
});

test("the office route is shown without motion and remains toggleable in all languages", async (t) => {
  const page = await localPage(t);
  for (const suffix of ["", "en/", "va/"]) {
    await page.goto(home + "contacto/" + suffix);
    await page.evaluate(() => document.fonts.ready);
    const office = page.locator("#office-title button");
    const map = page.locator(".campus");
    const overlay = map.locator(".campus-route");
    const opacity = () => overlay.evaluate((svg) => getComputedStyle(svg).opacity);
    const before = await map.boundingBox();
    await page.locator('#office-title button[aria-pressed="true"]').waitFor();
    assert.equal(await opacity(), "1");
    assert.equal(await map.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
    assert.equal(await map.getAttribute("href"), await page.locator(".travel a").getAttribute("href"));
    assert.deepEqual(await map.boundingBox(), before);
    await office.press("Space");
    assert.equal(await office.getAttribute("aria-pressed"), "false");
    assert.equal(await opacity(), "0");
    await office.click();
    assert.equal(await opacity(), "1");
  }
});

test("the campus loads just the Valencia light for each time of day", async (t) => {
  const page = await localPage(t);
  const views = [];
  page.on("request", (request) => {
    const file = new URL(request.url()).pathname.split("/").pop();
    if (/^etse.*\.svg$/.test(file)) views.push(file);
  });
  // Winter and summer boundaries, independent of the browser's own time zone.
  for (const [time, view] of [
    ["2026-01-15T06:00:00Z", "etse-morning.svg"],
    ["2026-07-15T10:00:00Z", "etse.svg"],
    ["2026-07-15T16:00:00Z", "etse-evening.svg"],
    ["2026-07-15T18:59:59Z", "etse-evening.svg"],
    ["2026-07-15T19:00:00Z", "etse-night.svg"],
    ["2026-01-15T05:59:59Z", "etse-night.svg"],
  ]) {
    await page.clock.setFixedTime(new Date(time));
    await page.goto(home + "contacto/");
    await page.locator(".campus img").evaluate((img) => img.decode());
    assert.deepEqual(views.splice(0), [view]);
  }
});

test("the tram stops at À Punt before the walk and only the walk replays on request", async (t) => {
  const page = await localPage(t);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    window.sequence = [];
    document.addEventListener("animationstart", (event) => {
      if (event.animationName === "tram-arrival") window.sequence.push("arrival");
      if (event.animationName === "from-tram") window.sequence.push("walk");
    });
    document.addEventListener("animationend", (event) => {
      if (event.animationName === "tram-arrival") window.sequence.push("stop");
    });
  });
  await page.goto(home + "contacto/");
  await page.waitForFunction(() => window.sequence.includes("walk"));
  assert.deepEqual(await page.evaluate(() => window.sequence), ["arrival", "stop", "walk"]);
  const overlay = page.locator(".campus-route");
  await page.locator(".campus.located").waitFor();
  assert.equal(await overlay.locator(".directions").evaluate((el) => getComputedStyle(el).opacity), "0");
  assert.equal(await overlay.locator(".office-windows").evaluate((el) => getComputedStyle(el).opacity), "1");
  assert.equal(await overlay.evaluate((svg) => getComputedStyle(svg).opacity), "1");
  await page.setViewportSize({ width: 390, height: 260 });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(800);
  assert.deepEqual(await page.evaluate(() => window.sequence), ["arrival", "stop", "walk"]);
  const office = page.locator("#office-title button");
  await office.press("Enter");
  await page.waitForFunction(() => window.sequence.length === 4);
  assert.deepEqual(await page.evaluate(() => window.sequence), ["arrival", "stop", "walk", "walk"]);
});

test("the night preview allows a manual walk before the tram arrives", async (t) => {
  const page = await localPage(t);
  await page.clock.setFixedTime(new Date("2026-07-15T10:00:00Z"));
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(home + "contacto/?luz=noche");
  await page.locator(".campus.incoming.arriving").waitFor();
  assert.match(await page.locator(".campus img").getAttribute("src"), /etse-night\.svg#interactive$/);
  const office = page.locator("#office-title button");
  await office.click();
  assert.equal(await page.locator(".campus.incoming").count(), 0);
  assert.equal(await office.getAttribute("aria-pressed"), "true");
  await office.click();
  assert.equal(await office.getAttribute("aria-pressed"), "false");
});

test("late figures leave the following text in place on mobile and desktop", async (t) => {
  const { promise, resolve } = Promise.withResolvers();
  const page = await localPage(t, async (route) => {
    await promise;
    await route.fulfill({ contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="640"></svg>' });
  });
  await page.goto(home + edition, { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    for (const image of document.images) image.loading = "eager";
    await document.fonts.ready;
  });
  const measure = async () => {
    const positions = [];
    for (const [width, height] of [[390, 844], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      positions.push(await page.locator("figcaption, .weekly-review-title, .neighbours")
        .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top)));
    }
    return positions;
  };
  const initial = await measure();
  resolve();
  assert.equal(await page.locator("figure img").count(), 3);
  await page.evaluate(() => Promise.all(Array.from(document.images, (image) => image.decode())));
  assert.deepEqual(await measure(), initial);
});

test("keyboard search opens an individual review and retains its language anchor", async (t) => {
  const page = await localPage(t);
  await page.goto(home + "blog/");
  await page.getByRole("searchbox").fill("silicio");
  const result = page.locator("#matches a").first();
  await result.press("Enter");
  await page.waitForURL(/#review-\d+$/);
  const anchor = new URL(page.url()).hash;
  await page.locator(anchor).waitFor();
  await page.locator('header a[hreflang="ca"]').press("Enter");
  await page.waitForURL((url) => url.pathname.endsWith("/va/") && url.hash === anchor);
  await page.locator(anchor).waitFor();
});
