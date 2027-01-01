import assert from "node:assert/strict";
import { parse } from "parse5";
import { attribute, elements } from "../../preview/markup.mjs";
import { profiles } from "../../scripts/site/urls.mjs";
import { escapeHtml } from "../../scripts/site/html.mjs";

// Exercise the delivered head, independently of the view model and JavaScript.
export function checkHead(html, url, preview) {
  const head = parse(html.split("</head>")[0]);
  const scripts = elements(head, "script").filter((node) => attribute(node, "type") === "application/ld+json");
  assert.equal(scripts.length, 1, url);
  const data = JSON.parse(scripts[0].childNodes[0].value);
  assert.equal(data["@context"], "https://schema.org");
  const nodes = data["@graph"];
  const document = nodes.find((node) => node["@id"] === url);
  const person = nodes.find((node) => node["@type"] === "Person");
  const website = nodes.find((node) => node["@type"] === "WebSite");
  assert.equal(document.url, url);
  assert.equal(document.inLanguage, attribute(elements(head, "html")[0], "lang"));
  assert.equal(document.isPartOf["@id"], website["@id"]);
  assert.equal(website.publisher["@id"], person["@id"]);
  assert.equal(person.identifier.value, profiles.orcid.split("/").at(-1));
  assert.equal(person.worksFor.name, "Universitat de València");
  for (const profile of Object.values(profiles)) assert.ok(person.sameAs.includes(profile), url);
  assert.ok(person.sameAs.some((link) => link.startsWith("https://producciocientifica.uv.es/")));
  assert.ok(!person.sameAs.some((link) => link.includes("openalex.org/A")));
  const tags = elements(head, "meta");
  const meta = (key) => attribute(tags.find((tag) => (attribute(tag, "name") ?? attribute(tag, "property")) === key), "content");
  const links = elements(head, "link");
  const feeds = links.filter((link) => attribute(link, "type") === "application/rss+xml");
  assert.equal(feeds.length, 1);
  assert.equal(attribute(feeds[0], "rel"), "alternate");
  const feed = attribute(feeds[0], "href");
  assert.equal(new URL(feed).origin, new URL(url).origin);
  assert.equal(document.description, meta("description"));
  assert.equal(document.description, meta("og:description"));
  assert.equal(document.description, meta("twitter:description"));
  assert.ok(document.description && !document.description.endsWith("…"), url);
  const title = elements(head, "title")[0].childNodes[0].value;
  assert.equal(title, meta("og:title"));
  assert.equal(title, meta("twitter:title"));
  assert.equal(meta("og:url"), url);
  if (preview) {
    assert.equal(meta("robots"), "noindex, nofollow, noarchive");
  } else {
    assert.equal(meta("robots"), "index, follow, max-image-preview:large");
    for (const bot of ["Googlebot", "Bingbot", "OAI-SearchBot", "PerplexityBot"]) {
      assert.ok(!tags.some((tag) => attribute(tag, "name")?.toLowerCase() === bot.toLowerCase()), bot);
    }
    const canonical = links.filter((link) => attribute(link, "rel") === "canonical");
    assert.deepEqual(canonical.map((link) => attribute(link, "href")), [url]);
    const languages = links.filter((link) => attribute(link, "hreflang"));
    assert.deepEqual(languages.map((link) => attribute(link, "hreflang")).sort(), ["ca", "en", "es", "x-default"]);
    assert.ok(languages.some((link) => attribute(link, "hreflang") === document.inLanguage && attribute(link, "href") === url));
    assert.doesNotMatch(html.split("</head>")[0], /\b(?:nosnippet|noarchive|nofollow)\b/i);
    assert.doesNotMatch(html, /\bdata-nosnippet\b/i);
  }
  if (["Blog", "BlogPosting"].includes(document.mainEntity?.["@type"])) {
    assert.equal(meta("author"), undefined);
    assert.equal(document.mainEntity.author, undefined);
    assert.equal(document.mainEntity.publisher["@id"], person["@id"]);
    assert.match(document.mainEntity.creditText, /\b(?:AI|IA)\b/);
  }
  return { document, person, feed, title };
}

export function checkFeed(xml, blog, issues) {
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\s*<rss version="2.0"/);
  assert.ok(xml.includes(`<language>${blog.inLanguage}</language>`));
  assert.ok(xml.includes(`<link>${blog.url}</link>`));
  assert.ok(xml.includes(`<atom:link href="${blog.url}feed.xml" rel="self" type="application/rss+xml"`));
  const items = [...xml.matchAll(/<item>([\s\S]+?)<\/item>/g)];
  assert.equal(items.length, issues.length);
  assert.equal(blog.blogPost.length, issues.length);
  for (const [index, { post, url, guid, published }] of issues.entries()) {
    const item = items[index][1];
    assert.equal(blog.blogPost[index]["@id"], url + "#post");
    assert.ok(item.includes(`<link>${url}</link>`));
    assert.ok(item.includes(`<guid isPermaLink="false">${guid}</guid>`));
    assert.ok(item.includes(`<title>${escapeHtml(post.title)}</title>`));
    assert.ok(item.includes(`<description>${escapeHtml(post.description)}</description>`));
    const date = item.match(/<pubDate>(.+?)<\/pubDate>/)?.[1];
    if (date) assert.ok(Date.parse(date) >= Date.parse(post.weekEnd));
    if (published) assert.equal(date, new Date(published).toUTCString());
  }
}
