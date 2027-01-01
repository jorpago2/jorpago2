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

test("the optional UV rehearsal preserves permalinks, translations, section targets and weekly social cards", async (t) => {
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
    const { document, feed } = checkHead(documents.get(pathname), url, false);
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
  const { articles } = await json("content/data/weekly-research-2026.json");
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
      const { figure } = articles[page.coverDoi];
      const image = figure.socialImage ?? figure;
      assert.ok(html.includes(`<link rel="canonical" href="${origin}${address}">`));
      assert.ok(html.includes(`<meta property="og:image" content="${image.url}">`));
      assert.ok(html.includes(`<meta name="twitter:image" content="${image.url}">`));
      assert.ok(sitemap.includes(`<loc>${origin}${address}</loc>`));
      assert.equal(documents.get(url("blog-" + page.weekStart)), html);
      assert.ok(documents.get(byId("research-notes")).includes(`href="${address}"`));
    }
  }
});
