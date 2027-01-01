import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { checkFeed, checkHead } from "./preview/seo-checks.mjs";

const origin = "https://www.uv.es";
const prefix = "/jorpago2/";
const json = async (file) => JSON.parse(await readFile(file, "utf8"));

test("the UV rehearsal preserves permalinks, translations and section targets with local Firma cards", async (t) => {
  const temp = await mkdtemp(path.join(tmpdir(), "test-firma-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await promisify(execFile)(process.execPath, ["scripts/build.mjs", "--firma-uv"], {
    env: { ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp, SITE_PREVIEW: "true" },
  });
  const builds = (await readdir(temp)).filter((dir) => dir.startsWith("firma-uv-"));
  assert.equal(builds.length, 1);
  const root = path.join(temp, builds[0], "jorpago2");
  const file = (name) => readFile(path.join(root, name), "utf8");
  const sitemap = await file("sitemap.xml");
  assert.doesNotMatch(sitemap, /maqueta/);
  assert.doesNotMatch(sitemap, /404\.html/);
  for (const [lang, folder] of [["en", ""], ["es", "es/"], ["ca", "va/"]]) {
    const error = await file(folder + "404.html");
    assert.ok(error.includes(`<html lang="${lang}">`));
    assert.match(error, /name="robots" content="noindex/);
    assert.doesNotMatch(error, /\/maqueta\/|rel="canonical"/);
    assert.ok(error.includes(`href="${prefix}${folder}"`));
    assert.ok(error.includes(`href="${prefix}assets/firma/not-found.css"`));
  }
  await access(path.join(root, "assets/firma/not-found.css"));
  for (const size of [32, 180]) {
    const png = await readFile(path.join(root, "assets/firma", `firma-${size}.png`));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size]);
  }
  assert.ok(!(await readdir(root)).includes("maqueta"));
  const documents = new Map();
  for (const name of await readdir(root, { recursive: true })) {
    if (path.basename(name) !== "index.html") continue;
    const url = prefix + name.split(path.sep).join("/").slice(0, -"index.html".length);
    const html = await file(name);
    assert.doesNotMatch(html, /\/maqueta\/|noindex|\{\{\w+\}\}|<title>undefined/);
    documents.set(url, html);
  }

  const indexed = new Map();
  for (const [, url, lastmod] of sitemap.matchAll(/<loc>(.*?)<\/loc><lastmod>(.*?)<\/lastmod>/g)) {
    assert.ok(url.startsWith(origin + prefix));
    const pathname = new URL(url).pathname;
    assert.ok(!indexed.has(pathname));
    const html = documents.get(pathname);
    const { document, feed } = checkHead(html, url, false);
    assert.match(html, /rel="icon" href="\/jorpago2\/assets\/firma\/firma\.svg"/);
    assert.match(html, /rel="apple-touch-icon" href="\/jorpago2\/assets\/firma\/firma-180\.png"/);
    assert.ok(html.includes(`property="og:image" content="${url}social.jpg"`));
    assert.ok(html.includes(`name="twitter:image" content="${url}social.jpg"`));
    const jpg = await readFile(path.join(root, pathname.slice(prefix.length), "social.jpg"));
    const frame = jpg.indexOf(Buffer.from([0xff, 0xc0]));
    assert.ok(frame > 0);
    assert.deepEqual([jpg.readUInt16BE(frame + 7), jpg.readUInt16BE(frame + 5)], [1200, 630]);
    assert.equal(document.dateModified, lastmod);
    indexed.set(pathname, { document, feed });
  }
  assert.equal(indexed.size, (sitemap.match(/<loc>/g) ?? []).length);
  const assets = new Set();
  for (const [url, html] of documents) {
    for (const [, ref] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const { pathname, hash, origin: host } = new URL(ref.replaceAll("&amp;", "&"), origin + url);
      if (host !== origin || !pathname.startsWith(prefix)) continue;
      if (pathname.startsWith(prefix + "assets/") || pathname.endsWith("/feed.xml")) {
        assets.add(pathname.slice(prefix.length));
      } else {
        const target = documents.get(pathname);
        assert.ok(target, `Missing ${ref} in ${url}`);
        if (hash) assert.ok(target.includes(`id="${hash.slice(1)}"`), `Missing ${ref} in ${url}`);
      }
    }
  }
  for (const asset of assets) await access(path.join(root, asset));
  const { locales } = await json("content/locales.json");
  for (const locale of locales) {
    const pages = await json(`content/pages/${locale.code}/pages.json`);
    const url = (slug) => prefix + [locale.path, slug].filter(Boolean).map((part) => part + "/").join("");
    const byId = (id) => url(pages.find((page) => page.id === id).slug);
    const blogUrl = byId("research-notes");
    const feedUrl = origin + blogUrl + "feed.xml";
    const feed = await file(blogUrl.slice(prefix.length) + "feed.xml");
    assert.doesNotMatch(feed, /\/maqueta\//);
    const issues = pages.filter((page) => page.weekStart)
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
      .map((post) => ({ post, url: origin + url(post.slug), guid: origin + url(post.slug) }));
    const blog = indexed.get(blogUrl).document.mainEntity;
    checkFeed(feed, blog, issues);
    assert.ok(blog.dateModified >= issues[0].post.modified.slice(0, 10));
    assert.equal(indexed.get(byId("home")).feed, feedUrl);
    // The UV head is rebuilt from the preview. Keep the inline rules and listener intact.
    const head = documents.get(byId("home")).split("</head>")[0];
    assert.match(head, /<style[^>]*>\s*@view-transition\b[^<]*<\/style>/);
    assert.match(head, /<script>[^<]*pagereveal[^<]*skipTransition\(\)[^<]*<\/script>/);
    for (const page of pages) {
      const address = url(page.slug);
      const html = documents.get(address);
      assert.ok(html, `Missing original address: ${address}`);
      if (page.id === "faq" || page.id === "career-strategy") {
        const anchor = page.id === "faq" ? "doctorado" : "carrera";
        assert.ok(html.includes(`url=${byId("new-students")}#${anchor}`));
        assert.ok(!sitemap.includes(`<loc>${origin}${address}</loc>`));
      }
      if (!page.weekStart) continue;
      assert.equal(indexed.get(address).feed, feedUrl);
      assert.equal(indexed.get(address).document.mainEntity.isPartOf["@id"], blog["@id"]);
      assert.ok(html.includes(`<link rel="canonical" href="${origin}${address}">`));
      assert.ok(sitemap.includes(`<loc>${origin}${address}</loc>`));
      assert.equal(documents.get(url("blog-" + page.weekStart)), html);
      assert.ok(documents.get(byId("research-notes")).includes(`href="${address}"`));
    }
  }
});
