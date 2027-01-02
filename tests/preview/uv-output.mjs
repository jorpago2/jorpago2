import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { escapeHtml } from "../../scripts/site/html.mjs";
import { checkFeed, checkHead } from "./seo-checks.mjs";
import { checkWeeklyEdition } from "../weekly.mjs";

const origin = "https://www.uv.es";
const prefix = "/jorpago2/";
const json = async (file) => JSON.parse(await readFile(file, "utf8"));

// Firma changes the DOM hierarchy. The reviewed text, citations and figures
// must still be present, including when a new week crosses a year boundary.
function checkRenderedEdition(html, source, locale, page) {
  checkWeeklyEdition(source, locale, page);
  const body = html.slice(html.indexOf("<body"));
  const links = (text) => [...text.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map(([, url]) => url).sort();
  assert.deepEqual(links(body), links(source), page.id);
  assert.equal(body.match(/class="review-copy"/g)?.length, 3, page.id);
  assert.equal(body.match(/class="note-meta mention-reference"/g)?.length, 2, page.id);
  assert.match(body, /<h1 class="weekly-issue-title">/);
  assert.doesNotMatch(body, /BORRADOR DE TRADUCCIÓN AUTOMÁTICA|NO PUBLICAR/);
  const fragment = source.replace(/<p class="blog-back">.*?<\/p>/, "");
  for (const [, text] of fragment.matchAll(/>([^<>]+)</g)) {
    if (text.trim()) assert.ok(body.includes(text.trim()), `Missing ${locale.code} text in ${page.id}: ${text}`);
  }
}

export async function checkFirmaOutput(root) {
  const file = (name) => readFile(path.join(root, name), "utf8");
  const sitemap = await file("sitemap.xml");
  assert.equal(await file("robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${origin}${prefix}sitemap.xml\n`);
  assert.match(await file(".htaccess"), /ErrorDocument 404 \/jorpago2\/404\.html/);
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
    assert.ok(html, `Missing page listed in the sitemap: ${pathname}`);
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
    for (const [, set] of html.matchAll(/srcset="([^"]+)"/g)) {
      for (const item of set.split(",")) {
        const { origin: host, pathname } = new URL(item.trim().split(/\s/)[0], origin + url);
        if (host === origin && pathname.startsWith(prefix + "assets/")) assets.add(pathname.slice(prefix.length));
      }
    }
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
  for (const texture of ["escarcha.svg", "rime.svg"]) await access(path.join(root, "assets/firma", texture));
  const { locales } = await json("content/locales.json");
  const search = JSON.parse(await file("assets/firma/pagefind/pagefind-entry.json"));
  const { articles } = await json("content/data/weekly-research-2026.json");
  let schedule;
  for (const locale of locales) {
    const pages = await json(`content/pages/${locale.code}/pages.json`);
    const url = (slug) => prefix + [locale.path, slug].filter(Boolean).map((part) => part + "/").join("");
    const byId = (id) => url(pages.find((page) => page.id === id).slug);
    for (const [section, photo] of [
      ["about-me", "firma/OPTOEL-2025.jpg"],
      ["research", "media/2025/08/IMG20250730124304-scaled.jpg"],
      ["teaching", "media/generated/diapositiva.svg"],
      ["new-students", "media/2025/08/PhD-Defense.jpg"],
    ]) {
      const opening = documents.get(byId(section)).split("</figure>")[0];
      assert.ok(opening.includes(`src="${prefix}assets/${photo}"`), byId(section));
    }
    const blogUrl = byId("research-notes");
    const feedUrl = origin + blogUrl + "feed.xml";
    const feed = await file(blogUrl.slice(prefix.length) + "feed.xml");
    assert.doesNotMatch(feed, /\/maqueta\//);
    const issues = pages.filter((page) => page.weekStart)
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart))
      .map((post) => ({ post, url: origin + url(post.slug), guid: origin + url(post.slug) }));
    const dates = issues.map(({ post }) => [post.id, post.weekStart, post.weekEnd]);
    schedule ??= dates;
    assert.deepEqual(dates, schedule, `Weekly translations differ for ${locale.code}`);
    const archive = documents.get(blogUrl);
    assert.ok(archive.includes(`href="${prefix}assets/firma/escarcha.css`));
    assert.match(archive, /<h1>([^<]+)<span class="ice" aria-hidden="true" data-title="\1"><\/span><\/h1>/);
    const latest = archive.split('<section class="archive"')[0];
    assert.ok(documents.get(byId("home")).includes(`href="${blogUrl}"`));
    assert.deepEqual([...archive.matchAll(/<time datetime="([^"]+)"/g)].map(([, date]) => date),
      issues.map(({ post }) => post.weekStart));
    assert.ok(latest.includes(`href="${url(issues[0].post.slug)}"`));
    assert.ok(latest.includes(`src="${escapeHtml(articles[issues[0].post.coverDoi].figure.url)}"`));
    assert.equal(search.languages[locale.code]?.page_count, issues.length * 3);
    for (const [index, { post }] of issues.entries()) {
      const html = documents.get(url(post.slug));
      const source = await readFile(`content/pages/${locale.code}/${post.id}.html`, "utf8");
      checkRenderedEdition(html, source, locale, post);
      for (const neighbour of [issues[index - 1], issues[index + 1]].filter(Boolean)) {
        assert.ok(html.includes(`href="${url(neighbour.post.slug)}"`), `Missing adjacent issue for ${post.id}`);
      }
    }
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
      assert.ok(archive.includes(`href="${address}"`));
    }
  }
}
