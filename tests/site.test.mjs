import assert from "node:assert/strict";
import { access, readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { interference, slabMode, transmissionLine, waveguide } from "../preview/maqueta/fields.js";

const SITE_BASE_PATH = "/jorpago2";
const SITE_ORIGIN = "https://www.uv.es";
const IS_PREVIEW = process.env.SITE_PREVIEW === "true";
const OUTPUT_ROOT = path.resolve("publish", "jorpago2");
const localeConfig = JSON.parse(await readFile(path.resolve("content", "locales.json"), "utf8"));
const defaultLocale = localeConfig.locales.find(
  (locale) => locale.code === localeConfig.defaultLocale,
);
const DEFAULT_CONTENT_ROOT = path.resolve("content", "pages", defaultLocale.code);
const pages = JSON.parse(await readFile(path.join(DEFAULT_CONTENT_ROOT, "pages.json"), "utf8"));
const localizedPages = new Map(
  await Promise.all(
    localeConfig.locales.map(async (locale) => [
      locale.code,
      JSON.parse(
        await readFile(path.resolve("content", "pages", locale.code, "pages.json"), "utf8"),
      ),
    ]),
  ),
);
const mergedRoutes = {
  publications: "/jorpago2/research/#publications",
  books: "/jorpago2/teaching/#books",
  theses: "/jorpago2/teaching/#theses",
  "post-light-memory": "/jorpago2/blog/",
};

async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function outputFileForUrl(urlPath) {
  const cleanPath = decodeURIComponent(urlPath.split(/[?#]/, 1)[0]);
  const relativePath = cleanPath.replace(new RegExp(`^${SITE_BASE_PATH}/?`), "");

  if (!relativePath) return path.join(OUTPUT_ROOT, "index.html");
  if (path.extname(relativePath)) return path.join(OUTPUT_ROOT, relativePath);
  return path.join(OUTPUT_ROOT, relativePath, "index.html");
}

function outputFileForPage(page, locale) {
  return path.join(OUTPUT_ROOT, locale.path, page.slug, "index.html");
}

test("all imported pages are built with metadata", async () => {
  assert.equal(pages.filter((page) => !page.weekStart).length, 14);

  for (const page of pages) {
    const outputFile = path.join(OUTPUT_ROOT, page.slug, "index.html");
    const html = await readFile(outputFile, "utf8");
    assert.match(html, /<meta name="description" content="[^"]+">/);
    assert.ok(html.includes(`<link rel="canonical" href="${SITE_ORIGIN}/jorpago2/`));
    assert.doesNotMatch(html, /jorpago2\.blogs\.uv\.es/);
    assert.doesNotMatch(html, /<script[^>]+src="https?:/i);
    if (mergedRoutes[page.id]) {
      assert.match(html, new RegExp(`http-equiv="refresh" content="0; url=${mergedRoutes[page.id]}`));
      assert.doesNotMatch(html, /assets\/site\.js/);
      continue;
    }
    assert.match(html, /<script src="\/jorpago2\/assets\/site\.js\?v=7" defer><\/script>/);
    assert.doesNotMatch(html, /Last update:|Last updated|class="last-updated"/);
  }
});

test("the blog leads with a feature and lists previous editions without the pilot", async () => {
  for (const locale of localeConfig.locales) {
    const byId = new Map(localizedPages.get(locale.code).map((page) => [page.id, page]));
    const index = await readFile(outputFileForPage(byId.get("research-notes"), locale), "utf8");
    const pilot = await readFile(outputFileForPage(byId.get("post-light-memory"), locale), "utf8");
    const base = `${SITE_BASE_PATH}/${locale.path ? `${locale.path}/` : ""}`;
    const blogUrl = `${base}${byId.get("research-notes").slug}/`;
    const pilotUrl = `${base}${byId.get("post-light-memory").slug}/`;
    const latest = [...byId.values()].filter((page) => page.weekStart)
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart))[0];
    const home = await readFile(outputFileForPage(byId.get("home"), locale), "utf8");
    const homeBlog = home.match(/<section class="home-reading"[^>]*>([\s\S]*?)<\/section>/);
    assert.ok(homeBlog && homeBlog.index < home.indexOf('class="home-updates"'));
    assert.equal((homeBlog[1].match(/<article class="blog-card">/g) ?? []).length, 1);
    assert.ok(homeBlog[1].includes(`<h3><a href="${base}${latest.slug}/">`));
    assert.ok(homeBlog[1].includes(`class="home-reading-archive" href="${blogUrl}"`));
    assert.ok(homeBlog[1].includes(`<time datetime="${latest.weekStart}">`));
    const cards = [...index.matchAll(/<article class="blog-card(?: blog-card-feature)?">[\s\S]*?<\/article>/g)];
    const jumps = [...index.matchAll(/href="#(archive-[0-9]{4}-[0-9]{2})"/g)];
    assert.ok(jumps.length > 1);
    for (const [, id] of jumps) assert.ok(index.includes(`<h4 id="${id}" tabindex="-1">`));
    assert.equal(cards.length, [...byId.values()].filter((page) => page.weekStart).length);
    assert.match(cards[0][0], /class="blog-card blog-card-feature"/);
    assert.equal(cards.filter(([card]) => card.includes("blog-card-feature")).length, 1);
    assert.ok(cards[0][0].includes(`href="${base}${latest.slug}/"`));
    const archiveTitleIndex = index.indexOf('id="blog-archive-title"');
    assert.ok(cards[0].index < archiveTitleIndex && archiveTitleIndex < cards[1].index);
    assert.doesNotMatch(index, /blog-word-cloud|BLOG_WORD_CLOUD/);
    assert.doesNotMatch(index, /<details\b/);
    assert.ok(!index.includes(`href="${pilotUrl}"`));
    assert.ok(pilot.includes(`http-equiv="refresh" content="0; url=${blogUrl}"`));
    for (const [card] of cards) {
      assert.match(card, /<img src="https:\/\/[^"]+" alt="[^"]+"/);
      assert.match(card, /<figcaption>[\s\S]*?creativecommons\.org\/licenses\//);
      assert.match(card, /<p>[^<]+<\/p>\s*<a class="(?:button primary|blog-card-read)"/);
    }
  }
});

test("weekly editions exist in every language with matching dates and alternates", async () => {
  const { articles } = JSON.parse(await readFile("content/data/weekly-research-2026.json", "utf8"));
  const weekly = new Map(localeConfig.locales.map((locale) => [locale.code,
    localizedPages.get(locale.code).filter((page) => page.weekStart)]));
  const expected = weekly.get("en").map((page) => page.id).sort();
  for (const locale of localeConfig.locales) {
    const entries = weekly.get(locale.code);
    assert.deepEqual(entries.map((page) => page.id).sort(), expected);
    const indexPage = localizedPages.get(locale.code).find((page) => page.id === "research-notes");
    const index = await readFile(outputFileForPage(indexPage, locale), "utf8");
    const masthead = index.match(/<header class="notes-intro blog-masthead">[\s\S]*?<\/header>/)?.[0];
    assert.ok(masthead);
    for (const page of entries) {
      const html = await readFile(outputFileForPage(page, locale), "utf8");
      const permalink = `${SITE_ORIGIN}${SITE_BASE_PATH}/${locale.path ? locale.path + "/" : ""}${page.slug}/`;
      assert.ok(html.includes(`<link rel="canonical" href="${permalink}">`));
      assert.ok(html.includes(`<meta property="og:url" content="${permalink}">`));
      if (page.slug !== `blog-${page.weekStart}`) {
        const oldPath = path.join(OUTPUT_ROOT, locale.path, `blog-${page.weekStart}`, "index.html");
        assert.equal(await readFile(oldPath, "utf8"), html);
      }
      assert.equal(html.split(masthead).length, 2);
      assert.ok(html.indexOf(masthead) < html.indexOf('class="weekly-issue-title"'));
      assert.ok(index.includes(`/${page.slug}/`));
      assert.equal((html.match(/<link rel="alternate" hreflang="(?:en|es|ca)"/g) ?? []).length, 3);
      const issueTitle = html.match(/<h2 class="weekly-issue-title">([^<]+)<\/h2>/)?.[1];
      const cardLink = index.match(new RegExp(`<a href="[^"]*/${page.slug}/" aria-label="([^"]+)"><img src="([^"]+)"`));
      assert.ok(cardLink, `Missing archive cover for ${locale.code}/${page.id}`);
      const [, title, coverUrl] = cardLink;
      const figure = articles[page.coverDoi].figure;
      assert.equal(coverUrl, figure.url);
      const preview = figure.socialImage ?? figure;
      if (figure.socialImage) {
        assert.ok(html.includes(`<meta property="og:image:width" content="${preview.width}">`));
        assert.ok(html.includes(`<meta property="og:image:height" content="${preview.height}">`));
      }
      assert.ok(html.includes(`<title>${title}</title>`));
      for (const [attribute, prefix] of [["property", "og"], ["name", "twitter"]]) {
        assert.ok(html.includes(`<meta ${attribute}="${prefix}:title" content="${title}">`));
        assert.ok(html.includes(`<meta ${attribute}="${prefix}:image" content="${preview.url}">`));
      }
      const reviews = [...html.matchAll(/<article class="weekly-review">([\s\S]*?)<\/article>/g)];
      const lead = html.match(/<p class="weekly-lead">([\s\S]+?)<\/p>/);
      const mention = html.match(/<section class="notes-mention"><h3>[^<]+<\/h3>([\s\S]*?)<\/section>/);
      assert.equal(reviews.length, 3);
      assert.ok(lead && lead.index < reviews[0].index && lead[1].length > 100,
        `${locale.code}/${page.id} should introduce the edition before its reviews`);
      assert.ok(mention && mention.index > reviews[2].index);
        const mentionReferences = [...mention[1].matchAll(/class="note-meta mention-reference">\[(\d+)\][^]*?href="https:\/\/doi\.org\/([^"]+)"/g)];
        assert.deepEqual(mentionReferences.map(match => Number(match[1])), [4, 5]);
        assert.equal(new Set(mentionReferences.map(match => match[2])).size, 2);
        assert.ok(!html.includes(String.raw`\n\n`), `${locale.code}/${page.id} should render paragraph breaks`);
      assert.equal((mention[1].match(/<li>/g) ?? []).length, 2,
        `${locale.code}/${page.id} should have two highlights`);
      const reviewTitles = reviews.map(([, review], index) => {
        const header = review.match(/^\s*<p class="eyebrow weekly-review-category">[^<]+<\/p>\s*<h3 class="weekly-review-title">([^<]+)<\/h3>\s*<p class="note-meta weekly-reference">\[(\d+)\]/);
        assert.ok(header, `${locale.code}/${page.id} review ${index + 1} should use the common header`);
        assert.equal(Number(header[2]), index + 1);
          assert.match(review, /<aside class="further-reading"><p>[^<]+<a href="https:\/\//);
        assert.equal((review.match(/class="paper-figure weekly-figure"/g) ?? []).length, 1);
        return header[1];
      });
      assert.ok(issueTitle, `${locale.code}/${page.id} should have a visible edition title`);
      assert.equal(new Set(reviewTitles).size, 3);
      assert.ok(!reviewTitles.includes(issueTitle), "Review titles should be distinct from the edition title");
      assert.equal((html.match(/class="note-meta weekly-reference"/g) ?? []).length, 3);
      assert.doesNotMatch(html, /10\.1038\/s41598-/i);
      const figures = [...html.matchAll(/<figure class="paper-figure weekly-figure">[\s\S]*?<\/figure>/g)];
      assert.equal(figures.length, 3, `${locale.code}/${page.id} should have one figure per review`);
      assert.equal((html.match(/class="note-meta mention-source"/g) ?? []).length, 1);
      const figureSources = new Set();
      for (const [figure] of figures) {
        assert.match(figure, /<img src="https:\/\/(?:media\.springernature\.com|cdn\.ncbi\.nlm\.nih\.gov|www\.frontiersin\.org|aipp\.silverchair-cdn\.com|(?:advanced\.)?onlinelibrary\.wiley\.com\/cms\/asset)\//);
        assert.match(figure, /href="https:\/\/creativecommons\.org\/licenses\//);
        assert.match(figure.match(/alt="([^"]*)"/)?.[1] ?? "", /\p{L}{2}/u);
        figureSources.add(figure.match(/<img src="([^"]+)"/)[1]);
      }
      assert.equal(figureSources.size, 3);
      assert.doesNotMatch(html, /BORRADOR DE TRADUCCIÓN AUTOMÁTICA|NO PUBLICAR/);
    }
  }
});

test("locale sources keep shared strings separate from page content", async () => {
  assert.equal(localeConfig.defaultLocale, "en");
  assert.equal(defaultLocale.path, "");

  for (const locale of localeConfig.locales) {
    const strings = JSON.parse(
      await readFile(path.resolve("content", "i18n", `${locale.code}.json`), "utf8"),
    );
    const localePages = JSON.parse(
      await readFile(path.resolve("content", "pages", locale.code, "pages.json"), "utf8"),
    );
    assert.ok(strings.navigation.research);
    assert.ok(strings.carousel.previous);
    assert.ok(localePages.some((page) => page.slug === ""));
  }

  const home = await readFile(path.join(OUTPUT_ROOT, "index.html"), "utf8");
  assert.match(home, /<html lang="en">/);
  assert.match(home, /<body data-carousel-previous="Previous image"/);
  assert.doesNotMatch(home, /data-carousel-(?:pause|play)=/);
});

test("shared records live in JSON and render in every language", async () => {
  const dataRoot = path.resolve("content", "data");
  const publications = JSON.parse(await readFile(path.join(dataRoot, "publications.json"), "utf8"));
  const teaching = JSON.parse(await readFile(path.join(dataRoot, "teaching.json"), "utf8"));
  const resources = JSON.parse(await readFile(path.join(dataRoot, "resources.json"), "utf8"));

  assert.equal(publications.reduce((count, group) => count + group.entries.length, 0), 29);
  assert.equal(teaching.currentCourses.length, 5);
  assert.equal(teaching.uvCourses2025_26.length, 7);
  assert.equal(teaching.previousCourses.length, 4);
  assert.equal(teaching.thesisGroups.reduce((count, group) => count + group.entries.length, 0), 10);
  assert.equal(teaching.book.title, "Teoría de circuitos eléctricos. Problemas resueltos");
  assert.equal(resources.tools.length, 3);
  assert.equal(resources.groups.length, 5);
  assert.equal(resources.groups.reduce((count, group) => count + group.items.length, 0), 26);
  assert.ok(teaching.currentCourses.every((course) => course.details.en && course.details.es && course.details.ca));
  assert.ok(
    [...teaching.currentCourses, ...teaching.uvCourses2025_26, ...teaching.previousCourses].every(
      (course) => course.title.en !== course.title.es,
    ),
  );
  assert.ok(resources.groups.every((group) => group.title.en && group.title.es && group.title.ca));
  assert.ok(
    resources.tools.every(
      (tool) =>
        tool.title.en &&
        tool.title.es &&
        tool.title.ca &&
        tool.description.en &&
        tool.description.es &&
        tool.description.ca,
    ),
  );

  for (const locale of localeConfig.locales) {
    const pageRoot = path.resolve("content", "pages", locale.code);
    const researchSource = await readFile(path.join(pageRoot, "research.html"), "utf8");
    const teachingSource = await readFile(path.join(pageRoot, "teaching.html"), "utf8");
    const resourcesSource = await readFile(path.join(pageRoot, "resources.html"), "utf8");
    assert.match(researchSource, /\{\{PUBLICATIONS\}\}/);
    assert.match(teachingSource, /\{\{CURRENT_COURSES\}\}[\s\S]*\{\{BOOK_RESOURCE\}\}[\s\S]*\{\{MASTER_THESES\}\}/);
    assert.match(resourcesSource, /\{\{ONLINE_TOOLS\}\}[\s\S]*\{\{RESOURCE_GROUPS\}\}/);
    assert.doesNotMatch(researchSource, /href="https:\/\/doi\.org\//);
    assert.doesNotMatch(teachingSource, /href="https:\/\/riunet\.upv\.es\//);
    assert.doesNotMatch(resourcesSource, /href="https:\/\/www\.youtube\.com\/@BranchEducation/);
  }

  const spanishResearch = await readFile(path.join(OUTPUT_ROOT, "es", "investigacion", "index.html"), "utf8");
  const spanishTeaching = await readFile(path.join(OUTPUT_ROOT, "es", "docencia", "index.html"), "utf8");
  const spanishResources = await readFile(path.join(OUTPUT_ROOT, "es", "recursos", "index.html"), "utf8");
  assert.equal((spanishResearch.match(/href="https:\/\/doi\.org\//g) ?? []).length, 29);
  assert.equal((spanishTeaching.match(/class="supervision-year"/g) ?? []).length, 10);
  assert.match(spanishTeaching, /Sistemas electrónicos digitales I/);
  assert.equal((spanishResources.match(/class="resource-group /g) ?? []).length, 5);
});

test("Spanish pages use localized routes, interface text and SEO alternates", async () => {
  const spanishLocale = localeConfig.locales.find((locale) => locale.code === "es");
  const spanishPages = localizedPages.get("es");
  const byId = new Map(spanishPages.map((page) => [page.id, page]));
  const home = await readFile(outputFileForPage(byId.get("home"), spanishLocale), "utf8");
  const about = await readFile(outputFileForPage(byId.get("about-me"), spanishLocale), "utf8");
  const research = await readFile(outputFileForPage(byId.get("research"), spanishLocale), "utf8");
  const teaching = await readFile(outputFileForPage(byId.get("teaching"), spanishLocale), "utf8");
  const resources = await readFile(outputFileForPage(byId.get("resources"), spanishLocale), "utf8");
  const contact = await readFile(outputFileForPage(byId.get("contact"), spanishLocale), "utf8");
  const students = await readFile(outputFileForPage(byId.get("new-students"), spanishLocale), "utf8");
  const faq = await readFile(outputFileForPage(byId.get("faq"), spanishLocale), "utf8");
  const career = await readFile(outputFileForPage(byId.get("career-strategy"), spanishLocale), "utf8");

  assert.deepEqual([...byId.keys()].filter((id) => !id.startsWith("post-week-")).sort(), [
    "about-me",
    "career-strategy",
    "contact",
    "faq",
    "home",
    "new-students",
    "post-light-memory",
    "research",
    "research-notes",
    "resources",
    "teaching",
  ]);
  assert.match(home, /<html lang="es">/);
  assert.match(home, /<link rel="canonical" href="https:\/\/www\.uv\.es\/jorpago2\/es\/">/);
  assert.match(home, /hreflang="en" href="https:\/\/www\.uv\.es\/jorpago2\/">/);
  assert.match(home, /hreflang="es" href="https:\/\/www\.uv\.es\/jorpago2\/es\/">/);
  assert.match(home, /hreflang="ca" href="https:\/\/www\.uv\.es\/jorpago2\/va\/">/);
  assert.match(home, /hreflang="x-default" href="https:\/\/www\.uv\.es\/jorpago2\/">/);
  assert.match(home, /href="\/jorpago2\/es\/investigacion\/">Investigación<\/a>/);
  assert.match(home, /href="\/jorpago2\/es\/sobre-mi\/">Sobre mí<\/a>/);
  assert.match(home, /class="page-actions">[\s\S]*?Investigación[\s\S]*?Sobre mí/);
  assert.match(home, /class="language-nav"[\s\S]*?href="\/jorpago2\/" lang="en">EN<\/a>[\s\S]*?lang="es" aria-current="page">ES<\/a>/);
  assert.match(home, /href="\/jorpago2\/es\/estudiantes\/">¿Podría encajar contigo la investigación\?/);
  assert.match(home, /href="\/jorpago2\/es\/doctorado\/">Consulta las preguntas frecuentes sobre el doctorado/);
  assert.match(home, /href="\/jorpago2\/es\/carrera-investigadora\/">Cinco principios para construir una carrera investigadora/);
  assert.match(about, /hreflang="en" href="https:\/\/www\.uv\.es\/jorpago2\/about-me\/">/);
  assert.match(about, /hreflang="es" href="https:\/\/www\.uv\.es\/jorpago2\/es\/sobre-mi\/">/);
  assert.match(about, /Investigador y docente en fotónica integrada/);
  assert.equal((about.match(/aria-roledescription="slide"/g) ?? []).length, 7);
  assert.match(research, /Fotónica integrada reconfigurable con materiales funcionales/);
  assert.equal((research.match(/href="https:\/\/doi\.org\//g) ?? []).length, 29);
  assert.equal((teaching.match(/, Codirector/g) ?? []).length, 10);
  assert.match(resources, /Aplicaciones web y recursos/);
  assert.match(resources, /Diseño, simulación y medida/);
  assert.match(contact, /Estudiantes de grado y máster/);
  assert.equal((students.match(/<li>\s*<strong>[^<]+<\/strong>/g) ?? []).length, 4);
  assert.match(students, /href="\/jorpago2\/es\/contacto\/#student-projects-title"/);
  assert.equal((faq.match(/<details class="faq-item" name="phd-faq"/g) ?? []).length, 5);
  assert.match(faq, /hreflang="en" href="https:\/\/www\.uv\.es\/jorpago2\/faq\/">/);
  assert.match(faq, /hreflang="es" href="https:\/\/www\.uv\.es\/jorpago2\/es\/doctorado\/">/);
  assert.match(faq, /Ley de la Ciencia — artículo 21/);
  assert.match(faq, /href="\/jorpago2\/es\/estudiantes\/"/);
  assert.equal((career.match(/<p class="career-question">/g) ?? []).length, 5);
  assert.match(career, /hreflang="en" href="https:\/\/www\.uv\.es\/jorpago2\/career-strategy\/">/);
  assert.match(career, /hreflang="es" href="https:\/\/www\.uv\.es\/jorpago2\/es\/carrera-investigadora\/">/);
  assert.match(career, /aneca\.es\/web\/guest\/criterios-de-evaluaci/);
  assert.match(career, /erc\.europa\.eu\/news-events\/events\/erc-grants-what-expect-2026-calls/);
  assert.match(career, /href="\/jorpago2\/es\/investigacion\/"/);
});

test("Valencian pages use translated routes, content and SEO alternates", async () => {
  const valencianLocale = localeConfig.locales.find((locale) => locale.code === "ca");
  const valencianPages = localizedPages.get("ca");
  const byId = new Map(valencianPages.map((page) => [page.id, page]));
  const readPage = (id) => readFile(outputFileForPage(byId.get(id), valencianLocale), "utf8");
  const [home, about, research, teaching, resources, contact, students, faq, career] = await Promise.all([
    "home", "about-me", "research", "teaching", "resources", "contact", "new-students", "faq", "career-strategy",
  ].map(readPage));

  assert.match(home, /<html lang="ca">/);
  assert.match(home, /<link rel="canonical" href="https:\/\/www\.uv\.es\/jorpago2\/va\/">/);
  assert.match(home, /hreflang="ca" href="https:\/\/www\.uv\.es\/jorpago2\/va\/">/);
  assert.match(home, /href="\/jorpago2\/va\/investigacio\/">Investigació<\/a>/);
  assert.match(home, /class="page-actions">[\s\S]*?Investigació[\s\S]*?Sobre mi/);
  assert.match(home, /lang="ca" aria-current="page">VAL<\/a>/);
  assert.match(home, /Cinc principis per a construir una carrera investigadora/);
  assert.match(about, /Investigador i docent en fotònica integrada/);
  assert.match(research, /Fotònica integrada reconfigurable amb materials funcionals/);
  assert.equal((research.match(/href="https:\/\/doi\.org\//g) ?? []).length, 29);
  assert.match(teaching, /Sistemes electrònics digitals I/);
  assert.equal((teaching.match(/, Codirector/g) ?? []).length, 10);
  assert.match(resources, /Disseny, simulació i mesura/);
  assert.match(contact, /Estudiants de grau i màster/);
  assert.match(students, /Quatre hàbits útils per a investigar/);
  assert.equal((faq.match(/<details class="faq-item" name="phd-faq"/g) ?? []).length, 5);
  assert.match(career, /Criteris vigents i normes de finançament/);
  const mainContent = [home, about, research, teaching, resources, contact, students, faq, career]
    .map((html) => html.match(/<main[^>]*>([\s\S]*?)<\/main>/)?.[1] ?? "")
    .join("");
  assert.doesNotMatch(mainContent, /\/jorpago2\/es\//);
});

test("SEO metadata identifies the site and academic profile", async () => {
  const home = await readFile(path.join(OUTPUT_ROOT, "index.html"), "utf8");
  const about = await readFile(path.join(OUTPUT_ROOT, "about-me", "index.html"), "utf8");

  assert.match(home, /"@type": "WebSite"/);
  assert.match(home, /"@type": "Person"/);
  assert.match(about, /"@type": "ProfilePage"/);
  assert.match(about, /https:\/\/orcid\.org\/0000-0003-4610-3411/);
  assert.match(about, /https:\/\/scholar\.google\.es\/citations\?user=5kYBpXIAAAAJ&hl=en/);
  assert.match(home, /<meta name="google-site-verification" content="s-CARN0HZd9E6lBDvB6sLS076HB8eLKs8p6fHRFt-Xo">/);
  assert.ok(
    home.includes(
      `<meta name="robots" content="${IS_PREVIEW ? "noindex, nofollow, noarchive" : "index, follow, max-image-preview:large"}">`,
    ),
  );
  assert.match(home, /<meta name="twitter:title" content="[^"]+">/);
  assert.match(home, /<meta name="twitter:image:alt" content="[^"]+">/);
  assert.ok((await stat(path.join(OUTPUT_ROOT, "assets", "og.png"))).size < 1_200_000);
  assert.match(home, new RegExp(`${SITE_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/jorpago2/assets/og\\.png`));
});

test("homepage has the personal academic layout and opens the six-image carousel with the book", async () => {
  const html = await readFile(path.join(OUTPUT_ROOT, "index.html"), "utf8");

  assert.match(html, /<article class="home-layout">/);
  assert.match(html, /class="hero-carousel"/);
  assert.doesNotMatch(html, /class="home-gallery"/);
  assert.doesNotMatch(html, /fonts\.googleapis\.com|IBM\+Plex\+Sans|Space\+Grotesk/);
  assert.match(html, /assets\/style\.css\?v=91/);
  assert.match(html, /class="page-actions">[\s\S]*?Research[\s\S]*?About me/);
  assert.match(html, /<a href="\/jorpago2\/research\/">Research<\/a>/);
  assert.match(html, /<a href="\/jorpago2\/about-me\/">About me<\/a>/);
  assert.match(html, /<a href="\/jorpago2\/resources\/">Resources<\/a>/);
  assert.doesNotMatch(html, /class="hub-link"/);
  assert.match(html, /class="home-updates"/);
  assert.match(html, /<h2 class="visually-hidden" id="updates-title">Information<\/h2>/);
  assert.doesNotMatch(html, /Opportunities and learning tools/);
  assert.match(html, /class="information-grid"/);
  assert.equal((html.match(/class="information-entry /g) ?? []).length, 3);
  assert.match(html, /href="\/jorpago2\/new-students\/">Could research be right for you\?/);
  assert.match(html, /href="\/jorpago2\/career-strategy\/">Five principles for building a research career/);
  assert.doesNotMatch(html, /research-career decisions|>this<|ðŸ”/);
  assert.match(html, /class="information-panel simulator-information"[\s\S]*?Scientific software and digital resources[\s\S]*?href="https:\/\/jorpago2\.github\.io\/"/);
  assert.match(html, /class="simulator-links"[\s\S]*?class="button primary" href="https:\/\/jorpago2\.github\.io\/"[\s\S]*?class="button primary" href="https:\/\/jorpago2\.github\.io\/research-topic-explorer\/"[\s\S]*?class="button primary" href="https:\/\/jorpago2\.github\.io\/uv-administracion\/"/);
  assert.doesNotMatch(html, /class="update-grid"/);
  assert.doesNotMatch(html, /class="home-explore"/);
  assert.match(html, /© \d{4} Jorge Parra<\/p>/);
  assert.match(html, /<img src="\/jorpago2\/assets\/github-profile\.jpg" alt="" width="52" height="52">/);
  assert.equal((html.match(/aria-roledescription="slide"/g) ?? []).length, 6);
  assert.match(html, /<img decoding="async" fetchpriority="high" src="\/jorpago2\/assets\/media\/generated\/paradoja-profesor-universitario\.jpg"/);
  assert.ok(html.indexOf('class="slide-book ms-image"') < html.indexOf('class="slide-71 ms-image '));
  assert.equal((html.match(/data-src="/g) ?? []).length, 5);
  assert.match(html, /Imagen1\.webp/);
  assert.match(html, /Imagen2\.webp/);
  assert.doesNotMatch(html, /Imagen[12]\.png/);
  assert.ok((await stat(path.join(OUTPUT_ROOT, "assets", "media", "2025", "08", "Imagen1.webp"))).size < 250_000);
  assert.ok((await stat(path.join(OUTPUT_ROOT, "assets", "media", "2025", "08", "Imagen2.webp"))).size < 250_000);
  assert.doesNotMatch(html, /class="nav-group"|class="nav-submenu"/);
});

test("contact page highlights email, student projects and office location", async () => {
  const html = await readFile(path.join(OUTPUT_ROOT, "contact", "index.html"), "utf8");
  const script = await readFile(path.join(OUTPUT_ROOT, "assets", "site.js"), "utf8");

  assert.match(html, /class="contact-lead"/);
  assert.match(html, /class="contact-email">jorge \[dot\] parra \[at\] uv \[dot\] es/);
  assert.doesNotMatch(html, /jorge\.parra@uv\.es/);
  assert.match(html, /class="button copy-email"[^>]+data-email-local="jorge\.parra"[^>]+data-email-domain="uv\.es"/);
  assert.match(html, /class="visually-hidden email-copy-status" aria-live="polite"/);
  assert.match(script, /navigator\.clipboard\.writeText\(`\$\{localPart\}@\$\{domain\}`\)/);
  assert.match(html, /class="contact-students"/);
  assert.match(html, /Potential project topics include, but are not limited to:/);
  assert.equal((html.match(/<li>\s*<strong>[^<]+<\/strong>\s*<span>[^<]+<\/span>\s*<\/li>/g) ?? []).length, 5);
  assert.match(html, /class="contact-location"/);
  assert.match(html, /class="contact-map" href="https:\/\/maps\.app\.goo\.gl\/LvbvRk8MteuCgczDA"/);
  assert.match(html, /src="\/jorpago2\/assets\/media\/2025\/08\/mapa\.webp"/);
  assert.ok((await stat(path.join(OUTPUT_ROOT, "assets", "media", "2025", "08", "mapa.webp"))).size < 200_000);
});

test("new students page presents compact research guidance", async () => {
  const html = await readFile(path.join(OUTPUT_ROOT, "new-students", "index.html"), "utf8");

  assert.match(html, /class="student-orientation"/);
  assert.equal((html.match(/<li>\s*<strong>[^<]+<\/strong>/g) ?? []).length, 4);
  assert.match(html, /Claude Shannon,[\s\S]*?“Creative Thinking” \(1952\)/);
  assert.match(html, /href="\/jorpago2\/contact\/#student-projects-title"/);
  assert.doesNotMatch(html, />this<\/a>/);
});

test("PhD FAQ uses concise exclusive disclosures and official sources", async () => {
  const html = await readFile(path.join(OUTPUT_ROOT, "faq", "index.html"), "utf8");

  assert.equal((html.match(/<details class="faq-item" name="phd-faq"/g) ?? []).length, 5);
  assert.doesNotMatch(html, /<details class="faq-item" name="phd-faq" open>/);
  assert.match(html, /boe\.es\/eli\/es\/l\/2011\/06\/01\/14\/con/);
  assert.match(html, /oecd\.org\/en\/publications\/education-at-a-glance-2025/);
  assert.match(html, /href="\/jorpago2\/new-students\/"/);
  assert.doesNotMatch(html, /18-24 k|37–40 hours|wp-block-image/);
});

test("career strategy presents five concise principles and current sources", async () => {
  const html = await readFile(path.join(OUTPUT_ROOT, "career-strategy", "index.html"), "utf8");

  assert.match(html, /class="career-guide"/);
  assert.equal((html.match(/<p class="career-question">/g) ?? []).length, 5);
  assert.match(html, /aneca\.es\/web\/guest\/criterios-de-evaluaci/);
  assert.match(html, /erc\.europa\.eu\/news-events\/events\/erc-grants-what-expect-2026-calls/);
  assert.match(html, /href="\/jorpago2\/research\/"/);
  assert.doesNotMatch(html, /young professor|JCR are still crucial|Without funding, there is no science/);
});

test("resources page uses a compact five-group directory", async () => {
  const html = await readFile(path.join(OUTPUT_ROOT, "resources", "index.html"), "utf8");
  const css = await readFile(path.resolve("src", "style.css"), "utf8");

  assert.match(html, /class="resource-directory"/);
  assert.equal((html.match(/class="resource-group /g) ?? []).length, 5);
  assert.ok(html.indexOf("resources-collections") < html.indexOf("resources-fabrication"));
  assert.doesNotMatch(html, />Others</);
  assert.doesNotMatch(html, />https?:\/\//);
  assert.equal((html.match(/class="online-tool-card"/g) ?? []).length, 3);
  assert.ok(html.indexOf('id="online-tools"') < html.indexOf('id="links"'));
  assert.match(html, /href="https:\/\/jorpago2\.github\.io\/"/);
  assert.match(html, /href="https:\/\/jorpago2\.github\.io\/research-topic-explorer\/"/);
  assert.match(html, /href="https:\/\/jorpago2\.github\.io\/uv-administracion\/"/);
  assert.match(html, /Scientific Software Hub/);
  assert.match(html, /Research Topic Explorer/);
  assert.match(html, /UV Administration Guide/);
  assert.match(css, /\.online-tool-card:first-child \{[\s\S]*?grid-column: 1 \/ -1;/);
});

test("research and teaching consolidate their former child pages", async () => {
  const research = await readFile(path.join(OUTPUT_ROOT, "research", "index.html"), "utf8");
  const teaching = await readFile(path.join(OUTPUT_ROOT, "teaching", "index.html"), "utf8");
  const css = await readFile(path.resolve("src", "style.css"), "utf8");

  assert.match(research, /id="overview"[\s\S]*?id="publications"/);
  assert.equal((research.match(/class="research-area"/g) ?? []).length, 3);
  assert.match(research, /Functional materials for integrated photonics/);
  assert.match(research, /class="section-intro research-intro"[\s\S]*?research-integrated-photonics\.webp\?v=2/);
  assert.match(research, /Reconfigurable and non-volatile photonic devices/);
  assert.match(research, /Neuromorphic photonic hardware/);
  assert.doesNotMatch(research, /Emerging optoelectronic devices and characterization/);
  assert.match(research, /class="research-profile-links"[\s\S]*?Google Scholar[\s\S]*?ORCID/);
  assert.doesNotMatch(research, /Collaborations|Participation in projects|Research visuals|metaslider/);
  assert.equal((research.match(/<details class="publication-year wp-block-details" name="publication-years"/g) ?? []).length, 9);
  assert.equal((research.match(/name="publication-years" open/g) ?? []).length, 1);
  assert.equal((research.match(/href="https:\/\/doi\.org\//g) ?? []).length, 29);
  assert.match(research, /Characterization of Anisotropic Optical Behavior in Phase‐Change Material Sb<sub>2<\/sub>Se<sub>3<\/sub>/);
  assert.match(research, /10\.1002\/adom\.71583/);
  assert.match(research, /10\.1088\/2515-7647\/ae6004/);
  assert.match(research, /Photonics<\/em>, vol\. 12, no\. 5, Art\. no\. 428, 2025/);
  assert.match(research, /VO<sub>2<\/sub>-integrated photonics/);
  assert.doesNotMatch(research, /<em>(?:J\. Phys\. Photonics|Sci Rep|npj Nanophoton\.|Opt\. Express|Opt\. Mater\. Express|Opt\. Lett\.)<\/em>/);
  assert.match(css, /\.publication-year > ol > li::marker \{[\s\S]*?color: var\(--accent\);/);
  assert.match(css, /\.publication-year a\[href\^="https:\/\/doi\.org\/"\] \{[\s\S]*?border-radius: 999px;/);
  assert.match(teaching, /id="courses"[\s\S]*?id="books"[\s\S]*?id="theses"/);
  assert.equal((teaching.match(/class="course-list current-course-list"[\s\S]*?<\/ul>/)?.[0].match(/<li>/g) ?? []).length, 5);
  assert.equal((teaching.match(/id="uv-2025-26"[\s\S]*?<\/ul>/)?.[0].match(/<li>/g) ?? []).length, 7);
  assert.equal((teaching.match(/class="course-list previous-course-list"[\s\S]*?<\/ul>/)?.[0].match(/<li>/g) ?? []).length, 4);
  assert.equal((teaching.match(/class="supervision-year"/g) ?? []).length, 10);
  assert.equal((teaching.match(/, Co-supervisor/g) ?? []).length, 10);
  assert.doesNotMatch(teaching, /, Supervisor/);
  assert.match(teaching, /Co-supervised theses/);
  assert.match(teaching, /Electronics and photonics education/);
  assert.match(teaching, /class="section-intro teaching-intro"[\s\S]*?teaching-electronics-photonics\.webp\?v=2/);
  assert.match(teaching, /Teoría de circuitos eléctricos/);
  assert.match(teaching, /href="\/jorpago2\/resources\/#online-tools"/);
  assert.match(teaching, /href="\/jorpago2\/contact\/#student-projects-title"/);
  assert.match(teaching, /Energy-efficient ITO microheaters/);
  assert.doesNotMatch(teaching, /metaslider|<table|Teaching in practice|>TBC</);
});

test("about page presents a curated carousel and compact academic trajectory", async () => {
  const html = await readFile(path.join(OUTPUT_ROOT, "about-me", "index.html"), "utf8");
  const css = await readFile(path.resolve("src", "style.css"), "utf8");
  const carousel = html.match(/<div class="wp-block-media-text__media about-carousel">[\s\S]*?<\/ul>/)?.[0] ?? "";

  assert.match(carousel, /class="slide-profile ms-image"/);
  assert.match(carousel, /<img decoding="async" fetchpriority="high"[^>]+src="\/jorpago2\/assets\/media\/2025\/08\/Imagen1\.jpg"[^>]*alt="Jorge Parra"/);
  assert.equal((carousel.match(/aria-roledescription="slide"/g) ?? []).length, 7);
  assert.match(html, /Researcher and educator in integrated photonics/);
  assert.equal((html.match(/class="trajectory-date"/g) ?? []).length, 9);
  assert.match(html, /COIT-AEIT National Award for Best Academic Record, 2021/);
  assert.doesNotMatch(html, /Polytechnical|Telecomunnication|next-gen|disruptive communications|memdevices/);
  assert.match(css, /\.about-biography \.wp-block-media-text \{[\s\S]*?grid-template-columns: minmax\(20rem/);
  assert.match(css, /\.about-carousel \.carousel-controls \{[\s\S]*?position: absolute;[\s\S]*?inset: 0;/);
  assert.doesNotMatch(html, /carousel-toggle|Pause slideshow|Play slideshow/);
  assert.match(css, /\.about-carousel \.carousel-dots \{\s*display: none;/);
});

test("interior pages begin directly with content and keep an accessible page title", async () => {
  for (const { slug } of pages.filter((page) => page.slug && !mergedRoutes[page.id])) {
    const html = await readFile(path.join(OUTPUT_ROOT, slug, "index.html"), "utf8");
    assert.match(html, /<h1 class="visually-hidden">[^<]+<\/h1>\s*<div class="page-content">/);
    assert.doesNotMatch(html, /class="page-heading"|class="section-index"|On this page|class="page-description"/);
  }
});

test("carousels use their original proportions and compact mobile controls", async () => {
  const script = await readFile(path.resolve("src", "site.js"), "utf8");
  const css = await readFile(path.resolve("src", "style.css"), "utf8");

  assert.match(script, /--carousel-aspect/);
  assert.match(script, /event\.key === "Escape"/);
  assert.doesNotMatch(script, /pauseButton|carouselLabels\.(?:pause|play)/);
  assert.match(script, /setInterval\(\(\) => showSlide\(currentSlide \+ 1, false\), 6000\)/);
  assert.match(script, /img\[data-src\]/);
  assert.match(css, /aspect-ratio: var\(--carousel-aspect/);
  assert.match(css, /\.metaslider\.carousel-ready \.slides li \{[\s\S]*?opacity: 0;[\s\S]*?transition: opacity 0\.8s ease/);
  assert.match(css, /\.hero-carousel \.carousel-controls \{[\s\S]*?position: absolute;[\s\S]*?inset: 0;/);
  assert.match(css, /\.carousel-dots \{\s*display: none;/);
  assert.match(css, /\.carousel-status \{[\s\S]*position: static;/);
  assert.match(css, /body \{[\s\S]*?width: 100vw;/);
  assert.match(css, /@media \(max-width: 560px\) \{[\s\S]*?body \{[\s\S]*?width: 100vw;/);
  assert.doesNotMatch(css, /@media \(max-width: 560px\) \{\s*body \{[^}]+\}\s*body::before/);
});

test("header and page content share the same horizontal alignment", async () => {
  const css = await readFile(path.resolve("src", "style.css"), "utf8");

  assert.match(css, /\.header-inner \{[\s\S]*?width: min\(calc\(100% - 5rem\), var\(--max-width\)\);/);
  assert.match(css, /\.primary-nav > a \{[\s\S]*?padding: 0\.7rem 0\.85rem;/);
  assert.match(css, /\.language-nav a \{[\s\S]*?padding: 0\.35rem;/);
  assert.match(css, /\.home-layout,[\s\S]*?width: min\(calc\(100% - 5rem\), var\(--max-width\)\);/);
  assert.match(css, /\.home-intro \{[\s\S]*?padding: clamp\([^;]+\) 0;/);
});

test("published pages omit decorative bullet characters", async () => {
  for (const locale of localeConfig.locales) {
    for (const page of localizedPages.get(locale.code)) {
      const html = await readFile(outputFileForPage(page, locale), "utf8");
      assert.doesNotMatch(html, /•|&bull;|&#(?:0*8226|x0*2022);|\s·\s/i, `${locale.code}/${page.id}`);
    }
  }
});

test("local links and assets resolve", async () => {
  for (const locale of localeConfig.locales) {
    for (const page of localizedPages.get(locale.code)) {
      const html = await readFile(outputFileForPage(page, locale), "utf8");
      const urls = [
        ...html.matchAll(/(?:href|src|data-src)="(\/jorpago2(?:\/[^"#?]*)?)/g),
      ].map((match) => match[1]);

      for (const url of new Set(urls)) {
        assert.equal(await exists(outputFileForUrl(url)), true, `Missing target for ${url}`);
      }
    }
  }
});

test("external links open safely in a new tab", async () => {
  let externalLinkCount = 0;

  for (const locale of localeConfig.locales) {
    for (const page of localizedPages.get(locale.code).filter((item) => !mergedRoutes[item.id])) {
      const html = await readFile(outputFileForPage(page, locale), "utf8");
      for (const match of html.matchAll(/<a\b(?=[^>]*\bhref="https?:\/\/)[^>]*>/gi)) {
        externalLinkCount += 1;
        assert.match(match[0], /\starget="_blank"/i);
        assert.match(match[0], /\bnoopener\b/i);
        assert.match(match[0], /\bnoreferrer\b/i);
      }
    }
  }

  assert.ok(externalLinkCount > 0);
});

test("migrated content images have alternative text", async () => {
  for (const locale of localeConfig.locales) {
    const contentRoot = path.resolve("content", "pages", locale.code);
    const fragments = await readdir(contentRoot);

    for (const fragment of fragments.filter((name) => name.endsWith(".html"))) {
      const html = await readFile(path.join(contentRoot, fragment), "utf8");
      for (const image of html.matchAll(/<img\b[^>]*>/gi)) {
        assert.match(image[0], /\salt="[^"]+"/i, `${locale.code}/${fragment} contains an image without alt text`);
      }
    }
  }
});

test("legacy route redirects and sitemap lists every page", async () => {
  const oldThesesRedirect = await readFile(path.join(OUTPUT_ROOT, "theases", "index.html"), "utf8");
  const oldBlogRedirect = await readFile(path.join(OUTPUT_ROOT, "research-notes", "index.html"), "utf8");
  const apacheRules = await readFile(path.join(OUTPUT_ROOT, ".htaccess"), "utf8");
  const publicationsRedirect = await readFile(path.join(OUTPUT_ROOT, "publications", "index.html"), "utf8");
  const booksRedirect = await readFile(path.join(OUTPUT_ROOT, "books", "index.html"), "utf8");
  const thesesRedirect = await readFile(path.join(OUTPUT_ROOT, "theses", "index.html"), "utf8");
  const sitemap = await readFile(path.join(OUTPUT_ROOT, "sitemap.xml"), "utf8");
  const robots = await readFile(path.join(OUTPUT_ROOT, "robots.txt"), "utf8");
  const mediaFiles = await readdir(path.join(OUTPUT_ROOT, "assets", "media"), {
    recursive: true,
  });

  assert.match(publicationsRedirect, /url=\/jorpago2\/research\/#publications/);
  assert.match(booksRedirect, /url=\/jorpago2\/teaching\/#books/);
  assert.match(thesesRedirect, /url=\/jorpago2\/teaching\/#theses/);
  assert.match(oldThesesRedirect, /url=\/jorpago2\/teaching\/#theses/);
  assert.match(oldBlogRedirect, /url=\/jorpago2\/blog\//);
  assert.match(apacheRules, /Redirect 301 \/jorpago2\/research-notes\/ \/jorpago2\/blog\//);
  assert.match(sitemap, /<loc>https:\/\/www\.uv\.es\/jorpago2\/blog\/<\/loc>/);
  assert.doesNotMatch(sitemap, /<loc>https:\/\/www\.uv\.es\/jorpago2\/research-notes\/<\/loc>/);
  const sitemapPageCount = localeConfig.locales.reduce(
    (count, locale) => count + localizedPages.get(locale.code).filter((page) => !mergedRoutes[page.id]).length,
    0,
  );
  assert.equal((sitemap.match(/<url>/g) ?? []).length, sitemapPageCount);
  assert.match(sitemap, /<loc>https:\/\/www\.uv\.es\/jorpago2\//);
  assert.match(sitemap, /<loc>https:\/\/www\.uv\.es\/jorpago2\/es\/investigacion\/<\/loc>/);
  assert.equal(
    robots,
    IS_PREVIEW
      ? "User-agent: *\nDisallow: /\n"
      : "User-agent: *\nAllow: /\nSitemap: https://www.uv.es/jorpago2/sitemap.xml\n",
  );
  assert.doesNotMatch(sitemap, /<loc>[^<]+\/(?:publications|books|theses)\/<\/loc>/);
  assert.ok(mediaFiles.includes(path.join("generated", "frosted-paper.webp")));
  assert.equal(mediaFiles.filter((file) => /\.(?:png|jpe?g|webp)$/i.test(file)).length, 19);
});

test("the homepage mockup is only included in the GitHub Pages preview", async () => {
  const mockup = path.join(OUTPUT_ROOT, "maqueta");
  assert.equal(await exists(mockup), IS_PREVIEW);
  assert.doesNotMatch(await readFile(path.join(OUTPUT_ROOT, "sitemap.xml"), "utf8"), /\/maqueta\//);
  if (!IS_PREVIEW) return;

  const { selectedDois } = JSON.parse(await readFile("preview/profile.json", "utf8"));
  assert.equal(selectedDois.length, 3);
  assert.equal(new Set(selectedDois).size, 3);
  const { currentCourses } = JSON.parse(await readFile("content/data/teaching.json", "utf8"));
  for (const [locale, folder] of [["es", ""], ["ca", "va"], ["en", "en"]]) {
    const cover = await readFile(path.join(mockup, folder, "index.html"), "utf8");
    const light = await readFile(path.join(mockup, "luz", folder, "index.html"), "utf8");
    const index = await readFile(path.join(mockup, "indice", folder, "index.html"), "utf8");
    const prism = await readFile(path.join(mockup, "prisma", folder, "index.html"), "utf8");
    const signature = await readFile(path.join(mockup, "firma", folder, "index.html"), "utf8");
    const poster = await readFile(path.join(mockup, "v6", folder, "index.html"), "utf8");
    const classic = await readFile(path.join(mockup, "v5", folder, "index.html"), "utf8");
    assert.match(cover, /cover\.css/);
    assert.match(cover, /Imagen1\.jpg/);
    assert.doesNotMatch(cover, /<script\b|<details\b|\/maqueta\/v\d+\//);
    assert.match(light, /IMG20250730124304-scaled\.jpg/);
    assert.match(index, /class="chapters"/);
    assert.match(index, /<img [^>]*Imagen1\.jpg[^>]*alt="[^"]+"/);
    const { person } = JSON.parse(await readFile(`content/i18n/${locale}.json`, "utf8"));
    assert.ok(index.includes(`${person.jobTitle}<br>${person.knowsAbout[0]}`));
    assert.match(prism, /<img [^>]*Imagen1\.jpg[^>]*alt="[^"]+"/);
    assert.match(prism, /<div class="glass" aria-hidden="true"><\/div>/);
    assert.match(prism, /<script defer src="\/jorpago2\/maqueta\/prisma\.js"/);
    const sections = (page) => {
      const nav = page.match(/<nav class="(?:index|chapters|sections)"[^>]*>([\s\S]*?)<\/nav>/)[1];
      return [...nav.matchAll(/href="([^"]+)"/g)].map((match) => match[1]).sort();
    };
    for (const [layout, page] of [["luz", light], ["indice", index], ["prisma", prism]]) {
      assert.deepEqual(sections(page), sections(cover));
      assert.doesNotMatch(page, /<details\b/);
      if (layout !== "prisma") assert.doesNotMatch(page, /<script\b/);
      for (const suffix of ["", "en/", "va/"]) {
        assert.ok(page.includes(`href="/jorpago2/maqueta/${layout}/${suffix}"`));
      }
    }
    assert.match(poster, /Imagen1\.jpg/);
    assert.doesNotMatch(poster, /class="bench"|github-profile\.jpg|\/maqueta\/v5\//);
    assert.match(classic, /class="bench"/);
    assert.doesNotMatch(classic, /poster\.css|Imagen1\.jpg/);
    const prefix = localeConfig.locales.find((option) => option.code === locale).path;
    const pageUrl = (id) => {
      const { slug } = localizedPages.get(locale).find((page) => page.id === id);
      return [SITE_ORIGIN + SITE_BASE_PATH, prefix, slug].filter(Boolean).join("/") + "/";
    };
    const researchUrl = `/jorpago2/maqueta/firma/investigacion/${folder ? folder + "/" : ""}`;
    const softwareUrl = `/jorpago2/maqueta/firma/software/${folder ? folder + "/" : ""}`;
    const blogUrl = `/jorpago2/maqueta/firma/blog/${folder ? folder + "/" : ""}`;
    const contactUrl = `/jorpago2/maqueta/firma/contacto/${folder ? folder + "/" : ""}`;
    const paths = signature.match(/<nav class="paths"[^>]*>([\s\S]*?)<\/nav>/)[1];
    assert.deepEqual([...paths.matchAll(/href="([^"]+)"/g)].map((match) => match[1]),
      [researchUrl + "#publications", softwareUrl, blogUrl, contactUrl]);
    const biographyUrl = `/jorpago2/maqueta/firma/trayectoria/${folder ? folder + "/" : ""}`;
    assert.match(signature, /<a [^>]*href="https:\/\/www\.uv\.es\/"[^>]*>\s*<img [^>]*alt="Universitat de València"[^>]*>\s*<\/a>/);
    assert.ok(signature.includes(`<h1><a href="${biographyUrl}" data-headline="biography"`));
    assert.match(signature, /<bdi class="profile-name">Jorge Parra Gómez<\/bdi><\/a><\/h1>/);
    assert.match(signature, /<script defer src="\/jorpago2\/maqueta\/sections\.js/);
    const biography = await readAcademicPreview("trayectoria", locale, folder ? folder + "/" : "");
    const header = biography.match(/<header>([\s\S]*?)<\/header>/)[1];
    assert.match(header, /<span aria-hidden="true">←<\/span> <bdi class="profile-name" data-headline="biography">Jorge Parra Gómez<\/bdi><\/a>/);
    assert.match(signature, /<script defer src="\/jorpago2\/maqueta\/prisma\.js(?:\?v=\d+)?"/);
    assert.equal(signature.match(/class="glass"/g)?.length, 1);
    assert.match(signature, /<div class="glass" aria-hidden="true"><\/div>\s*<\/figure>/);
    assert.equal(signature.match(/<p>/g)?.length, 1);
    const introduction = signature.match(/<p>([\s\S]*?)<\/p>/)[1];
    assert.ok(introduction.includes(`href="${researchUrl}"`));
    const teachingUrl = `/jorpago2/maqueta/firma/docencia/${folder ? folder + "/" : ""}`;
    assert.ok(introduction.includes(`href="${teachingUrl}"`));
    for (const suffix of ["", "en/", "va/"]) {
      assert.ok(signature.includes(`href="/jorpago2/maqueta/firma/${suffix}"`));
    }
    for (const page of [cover, light, index, prism, signature, poster, classic]) {
      assert.ok(page.includes(`<html lang="${locale}">`));
      assert.match(page, /<meta name="robots" content="noindex/);
      assert.doesNotMatch(page, /\{\{\w+\}\}|<template\b|<select\b|interferometer\.svg/);
      if (page !== signature) assert.ok(page.includes(`href="${pageUrl("research")}#publications"`));
      for (const [, url] of page.matchAll(/(?:href|src)="(\/jorpago2\/[^"]+)"/g)) {
        assert.ok(await exists(outputFileForUrl(url)), `Missing mockup target for ${url}`);
      }
    }
    for (const page of [poster, classic]) {
      assert.equal(page.match(/<details>/g)?.length, currentCourses.length);
      const papers = [...page.matchAll(/href="https:\/\/doi\.org\/([^"]+)"/g)].map((match) => match[1]);
      assert.deepEqual(papers, selectedDois);
    }
  }
});

async function readAcademicPreview(section, locale, folder) {
  const dir = path.join(OUTPUT_ROOT, "maqueta", "firma", section);
  const html = await readFile(path.join(dir, folder, "index.html"), "utf8");
  assert.ok(html.includes(`<html lang="${locale}">`));
  assert.match(html, /<meta name="robots" content="noindex/);
  assert.doesNotMatch(html, /\{\{\w+\}\}|<template\b|<select\b/);
  assert.ok(html.includes(`href="/jorpago2/maqueta/firma/${folder}"`));
  const sections = ["trayectoria", "investigacion", "docencia"];
  if (sections.includes(section)) {
    const links = html.match(/<div class="siblings">([\s\S]*?)<\/div>/)[1];
    const targets = sections.filter((name) => name !== section);
    assert.deepEqual([...links.matchAll(/href="([^"]+)"/g)].map(([, url]) => url).sort(),
      targets.map((name) => `/jorpago2/maqueta/firma/${name}/${folder}`).sort());
  }
  for (const suffix of ["", "en/", "va/"]) {
    assert.ok(html.includes(`href="/jorpago2/maqueta/firma/${section}/${suffix}"`));
  }
  for (const [, url] of html.matchAll(/(?:href|src)="(\/jorpago2\/[^"]+)"/g)) {
    assert.ok(await exists(outputFileForUrl(url)), `Missing ${section} target for ${url}`);
  }
  for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(html.includes(`id="${id}"`), `Missing ${section} section ${id}`);
  }
  return html;
}

const firmaLocales = [["es", ""], ["ca", "va/"], ["en", "en/"]];

test("Firma gives every localized page and weekly edition its own share image and prism icons", async () => {
  if (!IS_PREVIEW) return;
  const root = path.join(OUTPUT_ROOT, "maqueta");
  for (const size of [32, 180]) {
    const png = await readFile(path.join(root, `firma-${size}.png`));
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size]);
  }
  const files = await readdir(path.join(root, "firma"), { recursive: true });
  for (const file of files.filter((entry) => path.basename(entry) === "index.html")) {
    const html = await readFile(path.join(root, "firma", file), "utf8");
    const suffix = file.split(path.sep).join("/").slice(0, -"index.html".length);
    const url = "https://jorpago2.github.io/jorpago2/maqueta/firma/" + suffix;
    assert.match(html, /rel="icon" href="\/jorpago2\/maqueta\/firma\.svg"/);
    assert.match(html, /rel="apple-touch-icon" href="\/jorpago2\/maqueta\/firma-180.png"/);
    assert.ok(html.includes(`property="og:url" content="${url}"`), file);
    assert.ok(html.includes(`property="og:image" content="${url}social.jpg"`), file);
    assert.ok(html.includes(`name="twitter:image" content="${url}social.jpg"`), file);
    assert.match(html, /property="og:description" content="[^"]+"/);
    assert.doesNotMatch(html, /content="undefined/);
    const jpeg = await readFile(path.join(root, "firma", path.dirname(file), "social.jpg"));
    const frame = jpeg.indexOf(Buffer.from([0xff, 0xc0]));
    assert.ok(frame > 0, file);
    assert.deepEqual([jpeg.readUInt16BE(frame + 7), jpeg.readUInt16BE(frame + 5)], [1200, 630], file);
  }
});

test("Firma only carries a section headline to a matching title in the same language", async () => {
  if (!IS_PREVIEW) return;
  for (const [locale, folder] of firmaLocales) {
    for (const [source, destination] of [
      ["investigacion", "investigar"], ["docencia", "investigar"],
      ["software", "recursos"], ["trayectoria", "trayectoria/libro"],
    ]) {
      const start = await readAcademicPreview(source, locale, folder);
      const end = await readAcademicPreview(destination, locale, folder);
      const key = destination.split("/").at(-1);
      const links = [...start.matchAll(/<a href="([^"]+)" data-headline="([^"]+)">([\s\S]*?)<\/a>/g)];
      assert.equal(links.length, 1, source);
      const [, href, name, content] = links[0];
      assert.equal(href, `/jorpago2/maqueta/firma/${destination}/${folder}`);
      assert.equal(name, key);
      assert.ok(start.includes(`id="${key}"`));
      const heading = end.match(/<h1[^>]*data-headline="([^"]+)">([^<]+)<\/h1>/);
      assert.equal(heading[1], key);
      const label = content.match(/<h2[^>]*>(.*?)<\/h2>/)?.[1] ?? content;
      assert.equal(label.split("<span")[0].trim(), heading[2]);
    }
  }
});

test("Firma links both academic sections to the three student guides with their original references", async () => {
  if (!IS_PREVIEW) return;
  const { careerNotes } = JSON.parse(await readFile("preview/investigar.json", "utf8"));
  for (const [locale, folder] of firmaLocales) {
    const guide = await readAcademicPreview("investigar", locale, folder);
    for (const section of ["docencia", "investigacion"]) {
      const page = await readAcademicPreview(section, locale, folder);
      assert.ok(page.includes(`href="/jorpago2/maqueta/firma/investigar/${folder}"`));
    }
    for (const id of ["empezar", "doctorado", "carrera"]) assert.ok(guide.includes(`id="${id}"`));
    for (const name of ["new-students", "faq", "career-strategy"]) {
      const original = await readFile(path.join("content/pages", locale, name + ".html"), "utf8");
      for (const [, href] of original.matchAll(/href="(https:[^"]+)"/g)) assert.ok(guide.includes(href), href);
      for (const [summary] of original.matchAll(/<summary>[^<]+<\/summary>/g)) assert.ok(guide.includes(summary));
    }
    const career = guide.match(/<section id="carrera">([\s\S]*?)<\/section>/)[1];
    assert.equal(career.match(/<h3>/g)?.length, 5);
    for (const note of careerNotes) {
      assert.ok(career.includes(`<h3>${note[locale].title}</h3>`));
      if (note.doi) assert.ok(career.includes(`href="https://doi.org/${note.doi}"`));
    }
    assert.ok(guide.includes(`href="/jorpago2/maqueta/firma/docencia/${folder}#student-projects-title"`));
  }
});

test("Firma retains every tool and resource in the right language, including secondary links", async () => {
  if (!IS_PREVIEW) return;
  const { groups, tools } = JSON.parse(await readFile("content/data/resources.json", "utf8"));
  for (const [locale, folder] of firmaLocales) {
    const software = await readAcademicPreview("software", locale, folder);
    const library = await readAcademicPreview("recursos", locale, folder);
    assert.ok(software.includes(`href="/jorpago2/maqueta/firma/recursos/${folder}"`));
    assert.ok(library.includes(`href="/jorpago2/maqueta/firma/software/${folder}"`));
    for (const tool of tools) assert.ok(software.includes(`href="${tool.url}"`));
    assert.equal(library.match(/class="collection"/g)?.length, groups.length);
    assert.match(library, /<search hidden>/);
    assert.match(library, /<input type="search" aria-label="[^"]+"/);
    for (const group of groups) {
      assert.ok(library.includes(group.title[locale]));
      for (const item of group.items) {
        assert.ok(library.includes(`href="${item.url.replaceAll("&", "&amp;")}"`), item.url);
        assert.ok(library.includes(item.labelHtml[locale]));
        assert.ok(library.includes(item.descriptionHtml[locale]));
      }
    }
  }
});

test("Firma distinguishes the personal essay from the textbook and restores professional profiles", async () => {
  if (!IS_PREVIEW) return;
  const book = JSON.parse(await readFile("preview/libro.json", "utf8"));
  for (const [locale, folder] of firmaLocales) {
    const bio = await readAcademicPreview("trayectoria", locale, folder);
    const essay = await readAcademicPreview("trayectoria/libro", locale, folder);
    const contact = await readAcademicPreview("contacto", locale, folder);
    const textbook = await readAcademicPreview("docencia", locale, folder);
    assert.ok(bio.includes(`href="/jorpago2/maqueta/firma/trayectoria/libro/${folder}"`));
    assert.ok(essay.includes(book.title) && essay.includes(book.isbn) && essay.includes(book[locale].quoteSource));
    assert.match(essay, /href="https:\/\/www\.amazon\.es\/dp\/B0HPH112KS"/);
    assert.doesNotMatch(textbook, /B0HPH112KS/);
    const profiles = contact.match(/<nav class="profiles"[^>]*>([\s\S]*?)<\/nav>/)[1];
    const expected = ["www.uv.es", "www.linkedin.com", "www.researchgate.net", "x.com"];
    assert.deepEqual([...profiles.matchAll(/href="([^"]+)"/g)].map(([, u]) => new URL(u).hostname), expected);
  }
});

test("Firma indexes individual reviews in each language, including the featured edition", async () => {
  const index = path.join(OUTPUT_ROOT, "maqueta", "pagefind");
  assert.equal(await exists(index), IS_PREVIEW);
  if (!IS_PREVIEW) return;

  const { blogReviews } = await import("../preview/blog-search.mjs");
  const { languages } = JSON.parse(await readFile(path.join(index, "pagefind-entry.json"), "utf8"));
  const labels = JSON.parse(await readFile("preview/blog.json", "utf8"));
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const blog = await readAcademicPreview("blog", locale, folder);
    const posts = localizedPages.get(locale).filter((post) => post.weekStart);
    const count = posts.length * 3;
    assert.equal(languages[locale].page_count, count);
    assert.ok(blog.includes(`aria-label="${labels[locale].findReviews.replace("{count}", count)}"`));
    assert.match(blog, /<search hidden>/);
    assert.match(blog, /class="months"><details/);
    assert.equal(blog.match(/class="issue-title"/g).length, posts.length - 1);
    for (const { weekStart } of posts) {
      const url = `/jorpago2/maqueta/firma/blog/${weekStart}/${folder}`;
      const html = await readFile(outputFileForUrl(url), "utf8");
      assert.doesNotMatch(html, /blog-search\.js|<search\b/);
      const reviews = blogReviews(html, url, locale, weekStart);
      assert.deepEqual(reviews.map((review) => review.url), [1, 2, 3].map((n) => url + "#review-" + n));
      for (const { content } of reviews) {
        assert.equal(content.match(/class="review-copy"/g).length, 1);
        assert.doesNotMatch(content, /class="(?:weekly-lead|notes-mention|neighbours)"/);
      }
    }
  }
});

test("Firma mirrors the weekly editions without changing their text, references or figures", async () => {
  const dir = path.join(OUTPUT_ROOT, "maqueta", "firma", "blog");
  assert.equal(await exists(dir), IS_PREVIEW);
  if (!IS_PREVIEW) return;

  const labels = JSON.parse(await readFile("preview/profile.json", "utf8"));
  const archived = JSON.parse(await readFile("preview/blog-figure-sizes.json", "utf8"));
  const { articles } = JSON.parse(await readFile("content/data/weekly-research-2026.json", "utf8"));
  const byUrl = new Map(Object.values(articles).map(({ figure }) => [figure?.url, figure]));
  function checkFigureSpace(html, count) {
    const figures = [...html.matchAll(/<figure\b([^>]*)>[\s\S]*?<img src="([^"]+)"/g)];
    assert.equal(figures.length, count);
    for (const [, attributes, src] of figures) {
      const url = src.replaceAll("&amp;", "&");
      const image = byUrl.get(url);
      const size = image?.width && image.height ? [image.width, image.height] : archived[url];
      if (size) {
        assert.ok(attributes.includes(`--figure-ratio: ${size[0]} / ${size[1]}`), url);
        assert.ok(attributes.includes(`--figure-width: ${size[0]}px`), url);
      } else {
        // New editions can rely on the stylesheet without any metadata changes.
        assert.doesNotMatch(attributes, /--figure-ratio/);
      }
    }
  }
  const links = (html) => [...html.matchAll(/(?:src|href)="(https?:[^"]+)"/g)].map(([, url]) => url).sort();
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const blog = await readAcademicPreview("blog", locale, folder);
    const posts = localizedPages.get(locale).filter((page) => page.weekStart)
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
    const url = (post) => `/jorpago2/maqueta/firma/blog/${post.weekStart}/${folder}`;
    assert.ok(blog.includes(labels[locale].credit));
    assert.deepEqual([...blog.matchAll(/<time datetime="([^"]+)"/g)].map(([, date]) => date),
      posts.map((post) => post.weekStart));
    assert.equal(blog.match(/<img /g)?.length, 1);
    checkFigureSpace(blog, 1);
    assert.ok(blog.includes(`href="${url(posts[0])}"`));
    for (const [i, post] of posts.entries()) {
      assert.ok(blog.includes(`href="${url(post)}"`));
      const edition = await readAcademicPreview("blog/" + post.weekStart, locale, folder);
      const source = await readFile(path.join("content/pages", locale, post.id + ".html"), "utf8");
      assert.ok(edition.includes(`href="/jorpago2/maqueta/firma/blog/${folder}"`));
      assert.equal(edition.match(/<h1\b/g)?.length, 1);
      assert.equal(edition.match(/class="review-copy"/g)?.length, 3);
      assert.equal(edition.match(/href="#review-/g)?.length, 3);
      assert.match(edition, /<script defer src="\/jorpago2\/maqueta\/sections\.js/);
      assert.match(edition, /property="og:type" content="article"/);
      assert.equal(edition.match(/class="note-meta mention-reference"/g)?.length, 2);
      assert.deepEqual(links(edition), links(source));
      checkFigureSpace(edition, 3);
      for (const [, text] of source.replace(/<p class="blog-back">.*?<\/p>/, "").matchAll(/>([^<>]+)</g)) {
        if (text.trim()) assert.ok(edition.includes(text.trim()), `Missing ${locale} text in ${post.id}: ${text}`);
      }
      for (const other of [posts[i - 1], posts[i + 1]].filter(Boolean)) {
        assert.ok(edition.includes(`href="${url(other)}"`));
      }
    }
  }
});

test("Firma links the biography to its sources and a printable CV in the same language", async () => {
  const dir = path.join(OUTPUT_ROOT, "maqueta", "firma", "trayectoria");
  assert.equal(await exists(dir), IS_PREVIEW);
  if (!IS_PREVIEW) return;

  const biography = JSON.parse(await readFile("preview/biography.json", "utf8"));
  const teaching = JSON.parse(await readFile("content/data/teaching.json", "utf8"));
  const journals = JSON.parse(await readFile("content/data/publications.json", "utf8"));
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const page = await readAcademicPreview("trayectoria", locale, folder);
    assert.ok(page.includes(biography[locale].memory));
    assert.ok(page.includes(`href="/jorpago2/maqueta/firma/trayectoria/cv/${folder}"`));
    assert.ok(page.includes('href="https://doi.org/10.1364/OL.44.003932"'));
    assert.equal(page.match(/<img [^>]+alt="[^"]+"/g)?.length, 3);
    const cv = await readAcademicPreview("trayectoria/cv", locale, folder);
    for (const html of [page, cv]) assert.ok(html.includes('href="https://doi.org/10.4995/thesis/10251/190883"'));
    assert.ok(cv.includes(`href="/jorpago2/maqueta/firma/trayectoria/${folder}"`));
    assert.ok(cv.includes(biography[locale].print));
    const about = await readFile(`content/pages/${locale}/about-me.html`, "utf8");
    const records = [...about.matchAll(/<li><span class="trajectory-date">.*?<\/li>/g)];
    assert.ok(records.length > 0);
    for (const [record] of records) assert.ok(cv.includes(record));
    for (const { title } of teaching.currentCourses) assert.ok(cv.includes(title[locale]));
    for (const { entries } of teaching.thesisGroups) {
      for (const { url } of entries) assert.ok(cv.includes(`href="${url}"`));
    }
    for (const { entries } of journals) {
      for (const entry of entries) assert.ok(cv.includes(entry));
    }
  }
});

test("Firma links each research topic to a paper and retains the complete journal archive", async () => {
  const dir = path.join(OUTPUT_ROOT, "maqueta", "firma", "investigacion");
  assert.equal(await exists(dir), IS_PREVIEW);
  if (!IS_PREVIEW) return;

  const bibliography = JSON.parse(await readFile("content/data/publications.json", "utf8"));
  const { topics } = JSON.parse(await readFile("preview/research.json", "utf8"));
  const dois = (html) => [...html.matchAll(/href="https:\/\/doi\.org\/([^"]+)"/g)].map(([, doi]) => doi);
  const expected = bibliography.flatMap(({ entries }) => entries.flatMap(dois));
  assert.ok(topics.every(({ doi }) => expected.includes(doi)));
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const html = await readAcademicPreview("investigacion", locale, folder);
    const [opening, archive] = html.split('<section id="publications"');
    assert.deepEqual(dois(opening), topics.map(({ doi }) => doi));
    assert.deepEqual(dois(archive), expected);
    assert.deepEqual(dois(archive.split("<details>")[0]), bibliography[0].entries.flatMap(dois));
    assert.match(archive, /<strong>J\. Parra<\/strong>/);
    assert.match(archive, /<span>4 × 4<\/span>/);
    assert.match(archive, /<span>Sb<sub>2<\/sub>Se<sub>3<\/sub><\/span>/);
    assert.match(archive, /<span>P\. Sanchis<\/span>/);
    assert.match(archive, /VO<sub>2<\/sub>/);
  }
});

test("Firma groups teaching by degree and links to UV subjects, materials and theses", async () => {
  const dir = path.join(OUTPUT_ROOT, "maqueta", "firma", "docencia");
  assert.equal(await exists(dir), IS_PREVIEW);
  if (!IS_PREVIEW) return;

  const teaching = JSON.parse(await readFile("content/data/teaching.json", "utf8"));
  const guide = JSON.parse(await readFile("preview/teaching.json", "utf8"));
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const html = await readAcademicPreview("docencia", locale, folder);
    assert.ok(html.includes(`href="/jorpago2/maqueta/firma/software/${folder}"`));
    const [current, history] = html.split('<details class="history">');
    assert.match(current, /#persona-tutories"/);
    assert.equal(current.match(/class="programme"/g)?.length, 3);
    for (const { title, details } of teaching.currentCourses) {
      const { code, degree } = guide.subjects[title.es];
      assert.ok(current.includes(`?idA=${code}&amp;idT=${degree};${guide.academicYear}">${title[locale]}`));
      const [activity, programme] = details[locale].split(", ");
      assert.ok(current.includes(`<h2>${programme}</h2>`));
      assert.ok(current.includes(`${code} · ${activity}`));
    }
    for (const course of [...teaching.uvCourses2025_26, ...teaching.previousCourses]) {
      assert.ok(history.includes(course.title[locale]));
    }
    assert.ok(html.includes(`href="${teaching.book.url}"`));
    assert.ok(html.includes(teaching.book.authors[locale]));
    for (const { url } of guide.simulators) assert.ok(html.includes(`href="${url}"`));
    const original = await readFile(`content/pages/${locale}/contact.html`, "utf8");
    const proposals = original.match(/<ul class="contact-topics">([\s\S]*?)<\/ul>/)[1].trim();
    assert.ok(html.includes(proposals));
    assert.match(html, /<details class="proposals" id="student-projects">/);
    for (const { entries } of teaching.thesisGroups) {
      for (const { url, titleHtml } of entries) assert.ok(html.includes(`href="${url}">${titleHtml}</a>`));
    }
  }
});

test("Firma uses the UV email, office hours and map on a dedicated contact page", async () => {
  const dir = path.join(OUTPUT_ROOT, "maqueta", "firma", "contacto");
  assert.equal(await exists(dir), IS_PREVIEW);
  if (!IS_PREVIEW) return;
  const guide = JSON.parse(await readFile("preview/teaching.json", "utf8"));
  const labels = JSON.parse(await readFile("preview/contact.json", "utf8"));
  const profile = JSON.parse(await readFile("preview/profile.json", "utf8"));
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const html = await readAcademicPreview("contacto", locale, folder);
    assert.match(html, /data-local="jorge\.parra" data-domain="uv\.es"/);
    assert.match(html, /jorge \[dot\] parra \[at\] uv \[dot\] es/);
    assert.doesNotMatch(html, /jorge\.parra@uv\.es|student-projects|contact-topics/);
    assert.match(html, /download="Jorge-Parra-Gomez\.vcf"/);
    assert.match(html, /src="\/jorpago2\/maqueta\/etse\.svg"/);
    assert.match(html, /href="https:\/\/maps\.app\.goo\.gl\/LvbvRk8MteuCgczDA"/);
    assert.ok(html.includes(guide[locale].officeHoursUrl.replaceAll("&", "&amp;")));
    assert.ok(html.includes(profile[locale].location));
    assert.ok(html.includes(labels[locale].floor));
    for (const section of ["docencia", "investigacion", "trayectoria", "trayectoria/cv", "software"]) {
      const page = await readFile(path.join(OUTPUT_ROOT, "maqueta", "firma", section, folder, "index.html"), "utf8");
      assert.ok(page.includes(`href="/jorpago2/maqueta/firma/contacto/${folder}"`));
      assert.doesNotMatch(page, /contacto\/(?:va\/|en\/)?#student-projects-title/);
    }
  }
});

test("Firma offers three interactive examples and the complete software directory", async () => {
  const dir = path.join(OUTPUT_ROOT, "maqueta", "firma", "software");
  assert.equal(await exists(dir), IS_PREVIEW);
  if (!IS_PREVIEW) return;
  const software = JSON.parse(await readFile("preview/software.json", "utf8"));
  assert.ok(await exists(path.join(OUTPUT_ROOT, "maqueta", "fields.js")));
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const html = await readAcademicPreview("software", locale, folder);
    assert.match(html, /type="module" src="\/jorpago2\/maqueta\/software\.js"/);
    assert.doesNotMatch(html, /prisma\.js|optics\.css/);
    assert.equal(html.match(/type="radio"/g)?.length, 3);
    assert.equal(html.match(/type="range"/g)?.length, 1);
    for (const item of [...software.simulators, ...software.tools]) {
      const url = `https://jorpago2.github.io/${item.app}/`;
      assert.ok(html.includes(`href="${url}">${item[locale]}`));
      if (item.demo) {
        const { name, label } = software.demos[item.demo][locale];
        assert.ok(html.includes(`data-url="${url}" data-label="${label}"`));
        assert.ok(html.includes(`<span>${name}</span>`));
      }
    }
    for (const section of ["docencia", "investigacion"]) {
      assert.ok(html.includes(`href="/jorpago2/maqueta/firma/${section}/${folder}"`));
    }
  }
});

test("identical sources interfere symmetrically and reinforce at the midpoint", () => {
  const { cos, sin } = interference(101, 81, 2);
  const centre = 40 * 101 + 50;
  assert.ok(Math.abs(cos[centre] - 2) < .001);
  assert.ok(Math.abs(sin[centre]) < .02);
  for (let i = 0; i < centre; i++) {
    assert.equal(cos[i], cos[2 * centre - i]);
    assert.equal(sin[i], sin[2 * centre - i]);
  }
});

test("guided TE modes satisfy index bounds, symmetry and interface continuity", () => {
  let previous = 2;
  for (let order = 0; order <= 4; order++) {
    const { effectiveIndex, profile, halfWidth: a } = slabMode(order);
    assert.ok(1.45 < effectiveIndex && effectiveIndex < previous);
    previous = effectiveIndex;
    assert.ok(Math.abs(profile(.7) - (-1) ** order * profile(-.7)) < 1e-10);
    const h = 1e-6;
    const left = (profile(a) - profile(a - h)) / h;
    const right = (profile(a + h) - profile(a)) / h;
    assert.ok(Math.abs(left - right) < .0001);
    const field = waveguide(91, 71, order);
    assert.equal(field.effectiveIndex, effectiveIndex);
    assert.ok(Math.abs(field.cos[35 * 91] - profile(0)) < 1e-6);
  }
  assert.throws(() => slabMode(5), RangeError);
});

test("a matched 50 ohm line has a flat envelope and a short has zero load voltage", () => {
  const matched = transmissionLine(101, 50);
  assert.equal(matched.reflection, 0);
  assert.ok(matched.envelope.every((v) => Math.abs(v - 1) < 1e-6));
  const short = transmissionLine(101, 0);
  assert.equal(short.reflection, -1);
  assert.equal(short.envelope[100], 0);
  assert.equal(short.envelope[90], 2);
  const load = transmissionLine(101, 150);
  assert.equal(load.reflection, .5);
  assert.equal(load.envelope[100], 1.5);
  assert.equal(load.envelope[90], .5);
});

test("the comparison opens Firma and links to all the homepage proposals", async () => {
  const dir = path.join(OUTPUT_ROOT, "maqueta", "comparar");
  assert.equal(await exists(dir), IS_PREVIEW);
  if (!IS_PREVIEW) return;
  const comparison = await readFile(path.join(dir, "index.html"), "utf8");
  assert.match(comparison, /<meta name="robots" content="noindex/);
  assert.match(comparison, /<iframe [^>]*src="\.\.\/firma\/"/);
  for (const target of ["../firma/", "../prisma/", "../luz/", "../indice/", "../"]) {
    assert.ok(comparison.includes(`<a href="${target}"`));
    assert.ok(await exists(path.join(dir, target, "index.html")));
  }
  for (const asset of ["compare.js", "compare.css"]) {
    assert.ok(await exists(path.join(dir, asset)));
  }
});

test("UV deployment keeps backups beside the workspace", async () => {
  const deployScript = await readFile(path.resolve("scripts", "deploy_uv.py"), "utf8");

  assert.match(deployScript, /BACKUP_ROOT = PROJECT_ROOT\.parent \/ "web-jorge-uv-backups"/);
  assert.doesNotMatch(deployScript, /Path\.home\(\) \/ "Desktop"/);
});
