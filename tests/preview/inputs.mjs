import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { parse } from "parse5";
import { editionContent, figureLayout } from "../../preview/blog/presentation.mjs";
import { blogReviews } from "../../preview/blog/search.mjs";
import { attribute, elements } from "../../preview/markup.mjs";
import { bibliography, readCitation } from "../../preview/pages/research.mjs";
import { currentProgrammes } from "../../preview/pages/teaching.mjs";
import { render } from "../../preview/templates.mjs";
import { OUTPUT_ROOT, localeConfig, localizedPages } from "../site-fixtures.mjs";

const json = async (file) => JSON.parse(await readFile(file, "utf8"));

test("UV subject links and programme headings survive edits to titles and teaching activities", async () => {
  const teaching = await json("content/data/teaching.json");
  const guide = await json("preview/data/teaching.json");
  const subject = teaching.currentCourses[0];
  subject.title.es = "Electrónica Analógica II";
  for (const { code } of localeConfig.locales) {
    subject.activity[code] += ", A & B";
    const html = currentProgrammes(teaching, guide, code);
    assert.ok(html.includes(`?idA=34814&amp;idT=1402;${guide.academicYear}">${subject.title[code]}</a>`));
    assert.ok(html.includes(`<h2>${teaching.programmes[1402][code]}</h2>`));
    assert.match(html, /, A &amp; B<\/p>/);
  }
  teaching.currentCourses.push(subject);
  assert.throws(() => currentProgrammes(teaching, guide, "es"), /Duplicate UV subject/);
  delete subject.code;
  assert.throws(() => currentProgrammes(teaching, guide, "es"), /Missing UV course/);
});

test("citations identify papers by DOI link regardless of label, attributes or spacing", async () => {
  const publications = await json("content/data/publications.json");
  for (const { year, entries } of publications) {
    for (const entry of entries) {
      const expected = readCitation(entry, year);
      const variant = entry.replace("doi: ", "DOI:   ").replace("<a ", '<a class="source" ');
      assert.deepEqual(readCitation(variant, year), expected);
      assert.deepEqual(readCitation(entry.replace("doi: ", ""), year), expected);
    }
  }
  assert.throws(() => bibliography([...publications, publications[0]]), /Duplicate publication/);
  assert.throws(() => bibliography(publications).paper("unknown"), /Selected paper not found/);
});

test("final issue details in Firma do not overwrite or duplicate published data", async () => {
  const publications = await json("content/data/publications.json");
  const records = await json("preview/data/publication-records.json");
  const before = structuredClone(publications);
  const { citations } = bibliography(publications, records);
  assert.deepEqual(publications, before);
  assert.deepEqual(bibliography(citations, records).citations, citations);
});

test("extra editorial attributes preserve the issue heading, anchors, sources and search metadata", async () => {
  const post = localizedPages.get("ca").find((item) => item.weekStart);
  const original = await readFile(path.join("content/pages/ca", post.id + ".html"), "utf8");
  const fragment = original
    .replace('<h2 class="weekly-issue-title">', '<h2 id="issue" class="weekly-issue-title">')
    .replaceAll('<article class="weekly-review">', '<article lang="ca" class="paper weekly-review">')
    .replaceAll('class="weekly-review-title"', 'data-part="title" class="weekly-review-title"')
    .replaceAll('class="eyebrow weekly-review-category"', 'class="weekly-review-category eyebrow"')
    .replaceAll('class="note-meta weekly-reference"', 'class="weekly-reference note-meta"');
  assert.notEqual(fragment, original);
  const html = editionContent(fragment, "/blog/va/", "Blog", post.title);
  assert.match(html, /<h1 id="issue" class="weekly-issue-title">/);
  assert.equal(html.match(/class="sources"/g).length, 3);
  assert.equal(html.match(/href="#review-/g).length, 3);
  const reviews = blogReviews(html, "/edition/va/", "ca", post.weekStart);
  assert.deepEqual(reviews.map(({ url }) => url), [1, 2, 3].map((n) => "/edition/va/#review-" + n));
  for (const { content } of reviews) {
    assert.match(content, /data-pagefind-meta="title"/);
    assert.match(content, /data-pagefind-meta="category"/);
    assert.match(content, /data-part="title"/);
  }
});

test("figure reservations follow the displayed URL and leave unknown images untouched", () => {
  const url = "https://example.org/figure?a=1&b=2";
  const size = figureLayout({ example: { figure: { url, width: 900, height: 600 } } }, { [url]: [400, 300] });
  const image = '<figure style="color: red"><img alt="" src="https://example.org/figure?a=1&amp;b=2"></figure>';
  const result = size(image);
  assert.match(result, /color: red; --figure-width: 900px; --figure-ratio: 900 \/ 600/);
  const other = image.replace("figure?", "other?");
  assert.equal(size(other), other);
});

test("templates report missing data and never expand an article twice", () => {
  assert.throws(() => render("{{title}}", {}, "es.research"), /es\.research\.title/);
  assert.equal(render("{{article}}", { article: "{{title}}" }, "edition"), "{{title}}");
});

test("every Firma page has a separate banner, a single main heading and a consistent language switcher", async () => {
  const root = path.join(OUTPUT_ROOT, "maqueta/firma");
  const files = (await readdir(root, { recursive: true })).filter((file) => path.basename(file) === "index.html");
  const expected = localeConfig.locales.reduce((count, { code }) =>
    count + 11 + localizedPages.get(code).filter((post) => post.weekStart).length, 0);
  assert.equal(files.length, expected);
  for (const file of files) {
    const doc = parse(await readFile(path.join(root, file), "utf8"));
    const [main] = elements(doc, "main");
    const [header] = elements(doc, "header");
    assert.equal(elements(doc, "main").length, 1, file);
    assert.equal(elements(doc, "header").length, 1, file);
    assert.equal(elements(main, "header").length, 0, file);
    assert.equal(elements(doc, "h1").length, 1, file);
    assert.equal(elements(main, "h1").length, 1, file);
    assert.equal(elements(main, "figure").length, elements(doc, "figure").length, file);
    const [languages] = elements(header, "nav", "languages");
    const links = elements(languages, "a");
    const current = links.filter((item) => attribute(item, "aria-current") === "page");
    assert.equal(links.length, localeConfig.locales.length, file);
    assert.deepEqual(links.map((link) => attribute(link, "aria-label")).sort(),
      ["EN (English)", "ES (Español)", "VAL (Valencià)"], file);
    assert.equal(current.length, 1, file);
    assert.equal(attribute(current[0], "lang"), attribute(elements(doc, "html")[0], "lang"), file);
  }
});
