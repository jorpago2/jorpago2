import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseFragment } from "parse5";
import { required } from "../../preview/markup.mjs";
import { canonicalUrl } from "../../scripts/site/urls.mjs";
import { paths, previewOrigin, previewUrl } from "../../preview/routes.mjs";
import { issueDates, latestDay, summary } from "../../preview/seo/blog.mjs";
import { localeConfig, localizedPages, outputFileForUrl } from "../site-fixtures.mjs";
import { checkFeed, checkHead } from "./seo-checks.mjs";

const json = async (file) => JSON.parse(await readFile(file, "utf8"));
const read = (url) => readFile(outputFileForUrl(new URL(url).pathname), "utf8");

test("Firma links the same academic identity to credited publications, books and software", async () => {
  const sources = await json("content/data/publications.json");
  const records = await json("preview/data/publication-records.json");
  const software = await json("preview/data/software.json");
  const essay = await json("preview/data/libro.json");
  const entries = sources.flatMap(({ year, entries }) => entries.map((entry) => ({ year, entry })));
  const ids = new Set();
  for (const { code } of localeConfig.locales) {
    const byName = {};
    for (const [name, path] of Object.entries(paths)) {
      const url = previewOrigin + previewUrl(path, code);
      const { document, person, feed } = checkHead(await read(url), url, true);
      assert.equal(feed, previewOrigin + previewUrl(paths.blog, code) + "feed.xml");
      ids.add(person["@id"]);
      byName[name] = document;
    }
    const { biography, research, teaching, cv } = byName;
    assert.equal(biography["@type"], "ProfilePage");
    const author = biography.mainEntity["@id"];
    assert.ok(ids.has(author));
    assert.equal(research.citation.length, entries.length);
    assert.deepEqual(cv.citation.slice(0, entries.length), research.citation);
    for (const [index, work] of research.citation.entries()) {
      const { year, entry } = entries[index];
      const doi = work.identifier.value;
      assert.equal(work["@type"], "ScholarlyArticle");
      assert.equal(work["@id"], "https://doi.org/" + doi);
      assert.ok(entry.includes(work.url));
      const journal = required(parseFragment(entry), "em").childNodes[0].value;
      assert.equal(work.isPartOf.name, journal);
      assert.ok(work.datePublished.startsWith(String(year)));
      assert.doesNotMatch(work.name, /<[^>]*>/);
      const names = entry.split(/, [“"]/)[0].split(/, (?:and )?/);
      assert.equal(work.author.length, names.length);
      assert.equal(work.author.findIndex((a) => a["@id"] === author), names.findIndex((a) => a.includes("<strong>")));
      if (records[doi]) {
        assert.equal(work.sameAs, "https://openalex.org/" + records[doi].openAlex);
        assert.equal(work.datePublished, records[doi].datePublished);
      }
    }
    assert.equal(byName.essay.mainEntity["@type"], "Book");
    assert.equal(byName.essay.mainEntity.isbn, essay.isbn);
    assert.equal(byName.essay.mainEntity.author["@id"], author);
    const book = teaching.mentions.find((item) => item["@type"] === "Book");
    assert.deepEqual(book, cv.citation.at(-1));
    assert.equal(book.author.length, 3);
    assert.equal(book.author.at(-1)["@id"], author);
    assert.equal(byName.software.mentions.length, software.simulators.length + software.tools.length);
    for (const app of byName.software.mentions) {
      assert.equal(app["@type"], "SoftwareApplication");
      assert.ok(app.url.startsWith("https://jorpago2.github.io/"));
    }
  }
  assert.equal(ids.size, 1);
});

test("each translated issue has original metadata, cited authors and an RSS item in the right language", async () => {
  const { articles } = await json("content/data/weekly-research-2026.json");
  const releases = await json("preview/data/blog-releases.json");
  for (const locale of localeConfig.locales) {
    const blogUrl = previewOrigin + previewUrl(paths.blog, locale.code);
    const { mainEntity: blog } = checkHead(await read(blogUrl), blogUrl, true).document;
    const posts = localizedPages.get(locale.code).filter((entry) => entry.weekStart)
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
    const issues = posts.map((post) => ({
      post, guid: canonicalUrl(post.slug, locale),
      url: previewOrigin + previewUrl(paths.blog + post.weekStart + "/", locale.code),
      published: releases.find((r) => post.weekStart >= r.firstWeek && post.weekStart <= r.lastWeek)?.available,
    }));
    checkFeed(await read(blogUrl + "feed.xml"), blog, issues);
    const descriptions = new Set();
    const modified = [];
    for (const { post, url, published } of issues) {
      const html = await read(url);
      const { document, title, feed } = checkHead(html, url, true);
      assert.equal(feed, blogUrl + "feed.xml");
      const edition = document.mainEntity;
      assert.equal(edition["@type"], "BlogPosting");
      assert.equal(edition.isPartOf["@id"], blog["@id"]);
      assert.equal(edition.headline, post.title);
      assert.equal(title, post.title);
      assert.ok(post.description.startsWith(edition.description));
      assert.ok(edition.temporalCoverage.startsWith(post.weekStart + "/"));
      assert.equal(Date.parse(edition.temporalCoverage.split("/")[1]) + 86400000, Date.parse(post.weekEnd));
      assert.equal(document.dateModified, edition.dateModified);
      if (published) assert.equal(edition.datePublished, published.slice(0, 10));
      if (edition.datePublished) {
        assert.ok(edition.datePublished >= post.weekEnd);
        assert.ok(edition.dateModified >= edition.datePublished);
      }
      modified.push(edition.dateModified);
      descriptions.add(edition.description);
      const dois = [...html.matchAll(/class="note-meta (?:weekly|mention)-reference">[^]*?href="https:\/\/doi\.org\/([^"]+)"/g)];
      assert.equal(edition.citation.length, dois.length);
      assert.equal(edition.hasPart.length, 3);
      for (const [index, section] of edition.hasPart.entries()) {
        assert.equal(section.url, url + "#review-" + (index + 1));
        assert.ok(section.name);
        assert.equal(section.citation["@id"], edition.citation[index]["@id"]);
      }
      for (const [index, [, doi]] of dois.entries()) {
        const paper = edition.citation[index];
        assert.equal(paper["@type"], "ScholarlyArticle");
        assert.equal(paper.identifier.value, doi);
        assert.equal(paper.datePublished, articles[doi].versionOfRecordDate);
        assert.equal(paper.author.length, articles[doi].reference.author.length);
        assert.ok(paper.author.every((author) => author.name && !author["@id"]));
      }
    }
    const archive = localizedPages.get(locale.code).find(({ id }) => id === "research-notes");
    assert.equal(blog.dateModified, latestDay(archive.modified, ...modified));
    assert.equal(descriptions.size, issues.length);
  }
});

test("unrecorded releases do not turn coverage or import dates into publication dates", () => {
  const sample = { weekStart: "2027-12-29", weekEnd: "2028-01-05", modified: "2028-01-06T00:00:00" };
  assert.deepEqual(issueDates(sample, []), {
    published: undefined, modified: "2028-01-06", coverage: "2027-12-29/2028-01-04",
  });
  const published = "2028-01-07T10:38:00Z";
  assert.equal(issueDates({ ...sample, published }, []).modified, "2028-01-07");
  assert.equal(issueDates({ ...sample, published, modified: "2028-02-01" }, []).modified, "2028-02-01");
  const lead = "¿Qué cambia al medir la tensión?";
  assert.equal(summary(lead + " " + "La siguiente frase es larga ".repeat(9) + ".", "es"), lead);
});
