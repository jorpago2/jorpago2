import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { escapeHtml } from "../../scripts/site/html.mjs";
import { attribute, elements, readMarkup } from "../../preview/markup.mjs";
import {
  IS_PREVIEW, OUTPUT_ROOT, SITE_BASE_PATH, SITE_ORIGIN, exists, localeConfig, localizedPages, outputFileForUrl,
} from "../site-fixtures.mjs";

test("the homepage mockup is only included in the GitHub Pages preview", async () => {
  const mockup = path.join(OUTPUT_ROOT, "maqueta");
  assert.equal(await exists(mockup), IS_PREVIEW);
  assert.doesNotMatch(await readFile(path.join(OUTPUT_ROOT, "sitemap.xml"), "utf8"), /\/maqueta\//);
  if (!IS_PREVIEW) return;

  const { selectedDois } = JSON.parse(await readFile("preview/data/profile.json", "utf8"));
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

test("Firma serves a localized, unindexed error page with absolute home links", async () => {
  if (!IS_PREVIEW) return;
  const root = path.join(OUTPUT_ROOT, "maqueta", "firma");
  assert.equal(await readFile(path.join(OUTPUT_ROOT, "404.html"), "utf8"), await readFile(path.join(root, "404.html"), "utf8"));
  for (const [locale, folder] of firmaLocales) {
    const html = await readFile(path.join(root, folder, "404.html"), "utf8");
    const { notFound } = JSON.parse(await readFile("content/i18n/" + locale + ".json", "utf8"));
    assert.ok(html.includes(`<html lang="${locale}">`));
    assert.match(html, /name="robots" content="noindex/);
    assert.ok(html.includes(`href="/jorpago2/maqueta/firma/${folder}">${notFound.action}</a>`));
    for (const [, suffix] of firmaLocales) assert.ok(html.includes(`href="/jorpago2/maqueta/firma/${suffix}404.html"`));
    assert.doesNotMatch(html, /WordPress|rel="canonical"/);
  }
});

test("small secondary photos offer lighter local files and the original source", async () => {
  if (!IS_PREVIEW) return;
  for (const section of ["docencia", "trayectoria"]) {
    const html = await readFile(path.join(OUTPUT_ROOT, "maqueta", "firma", section, "index.html"), "utf8");
    const sets = [...html.matchAll(/srcset="([^"]+)"/g)];
    assert.equal(sets.length, section === "docencia" ? 1 : 3);
    for (const [, set] of sets) {
      const [small, medium, original] = await Promise.all(set.split(", ").map((candidate) =>
        readFile(outputFileForUrl(candidate.split(" ")[0]))));
      for (const file of [small, medium]) {
        assert.equal(file.toString("ascii", 8, 12), "WEBP");
        assert.ok(file.length < original.length);
      }
    }
  }
});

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
    assert.match(html, /class="skip-link" href="#main-content" tabindex="0">[^<]+<\/a>/);
    assert.match(html, /<main id="main-content" tabindex="-1"/);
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

test("Firma links both academic pages to research training and preserves the three guides’ references", async () => {
  if (!IS_PREVIEW) return;
  const training = JSON.parse(await readFile("preview/data/investigar.json", "utf8"));
  for (const [locale, folder] of firmaLocales) {
    const guide = await readAcademicPreview("investigar", locale, folder);
    const { title, phdTopics, careerNotes } = training[locale];
    const asHtml = ({ title, text }) => ({ title: escapeHtml(title), text: escapeHtml(text) });
    assert.ok(guide.includes(`<h1 data-headline="investigar">${title}</h1>`));
    assert.ok(guide.includes(`<title>${title} | Jorge Parra Gómez</title>`));
    for (const section of ["docencia", "investigacion"]) {
      const page = await readAcademicPreview(section, locale, folder);
      assert.ok(page.includes(`href="/jorpago2/maqueta/firma/investigar/${folder}"`));
    }
    for (const id of ["empezar", "doctorado", "carrera"]) {
      assert.ok(guide.includes(`href="#${id}"`));
      assert.ok(guide.includes(`id="${id}"`));
    }
    for (const name of ["new-students", "faq", "career-strategy"]) {
      const original = await readFile(path.join("content/pages", locale, name + ".html"), "utf8");
      for (const [, href] of original.matchAll(/href="(https:[^"]+)"/g)) assert.ok(guide.includes(href), href);
    }
    const doctorate = guide.match(/<section id="doctorado">([\s\S]*?)<\/section>/)[1];
    const topics = [...doctorate.matchAll(/<details><summary>(.*?)<\/summary><p>(.*?)<\/p>([\s\S]*?)<\/details>/g)];
    assert.deepEqual(topics.map(([, title, text]) => ({ title, text })), phdTopics.map(asHtml));
    assert.match(topics[1][3], /BOE-B-2026-444/);
    assert.match(topics[2][3], /BOE-A-2019-3700/);
    const career = guide.match(/<section id="carrera">([\s\S]*?)<\/section>/)[1];
    assert.match(career, /oecd\.org/);
    assert.deepEqual([...career.matchAll(/<h3>(.*?)<\/h3><p>(.*?)<\/p>/g)]
      .map(([, title, text]) => ({ title, text })), careerNotes.map(asHtml));
    assert.doesNotMatch(guide.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1].replace(/<[^>]*>/g, ""), /[¿?]/);
    assert.ok(guide.includes(`href="/jorpago2/maqueta/firma/docencia/${folder}#student-projects-title"`));
  }
});

test("Firma retains every tool and resource in the right language, including secondary links", async () => {
  if (!IS_PREVIEW) return;
  const { groups, tools } = JSON.parse(await readFile("content/data/resources.json", "utf8"));
  const { applicationLabels } = JSON.parse(await readFile("preview/data/recursos.json", "utf8"));
  const descriptions = JSON.parse(await readFile("preview/data/resource-descriptions.json", "utf8"));
  const urls = new Set(groups.flatMap((group) => group.items.map((item) => item.url)));
  for (const url of Object.keys(descriptions)) assert.ok(urls.has(url), url);
  for (const [locale, folder] of firmaLocales) {
    const software = await readAcademicPreview("software", locale, folder);
    const library = await readAcademicPreview("recursos", locale, folder);
    assert.ok(software.includes(`href="/jorpago2/maqueta/firma/recursos/${folder}"`));
    assert.ok(library.includes(`href="/jorpago2/maqueta/firma/software/${folder}"`));
    for (const tool of tools) assert.ok(software.includes(`href="${tool.url}"`));
    for (const [url, title] of Object.entries(applicationLabels)) {
      assert.ok(software.includes(`href="${url}">${title[locale]}</a>`));
    }
    assert.equal(library.match(/class="collection"/g)?.length, groups.length);
    assert.match(library, /<search hidden>/);
    assert.match(library, /<input type="search" aria-label="[^"]+"/);
    for (const group of groups) {
      assert.ok(library.includes(group.title[locale]));
      for (const item of group.items) {
        assert.ok(library.includes(`href="${item.url.replaceAll("&", "&amp;")}"`), item.url);
        assert.ok(library.includes(item.labelHtml[locale]));
        const text = descriptions[item.url]?.[locale] ?? item.descriptionHtml[locale];
        assert.ok(library.includes(text), item.url);
        for (const [link] of item.descriptionHtml[locale].matchAll(/href="[^"]+"/g)) assert.ok(library.includes(link));
      }
    }
  }
});

test("Firma distinguishes the personal essay from the textbook and restores professional profiles", async () => {
  if (!IS_PREVIEW) return;
  const book = JSON.parse(await readFile("preview/data/libro.json", "utf8"));
  for (const [locale, folder] of firmaLocales) {
    const bio = await readAcademicPreview("trayectoria", locale, folder);
    const essay = await readAcademicPreview("trayectoria/libro", locale, folder);
    const contact = await readAcademicPreview("contacto", locale, folder);
    const textbook = await readAcademicPreview("docencia", locale, folder);
    assert.ok(bio.includes(`href="/jorpago2/maqueta/firma/trayectoria/libro/${folder}"`));
    assert.ok(essay.includes(book.title) && essay.includes(book.isbn) && essay.includes(book[locale].quoteSource));
    assert.ok(essay.includes(`<figcaption>${book[locale].quoteSource}</figcaption>`));
    assert.ok(essay.includes(book.quote));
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

  const { blogReviews } = await import("../../preview/blog/search.mjs");
  const { languages } = JSON.parse(await readFile(path.join(index, "pagefind-entry.json"), "utf8"));
  const labels = JSON.parse(await readFile("preview/data/blog.json", "utf8"));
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

  const labels = JSON.parse(await readFile("preview/data/profile.json", "utf8"));
  const archived = JSON.parse(await readFile("preview/data/blog-figure-sizes.json", "utf8"));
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
      // The RSS discovery link and the machine-readable citations live in the head.
      const body = edition.slice(edition.indexOf("<body"));
      assert.deepEqual(links(body), links(source));
      checkFigureSpace(body, 3);
      for (const [, text] of source.replace(/<p class="blog-back">.*?<\/p>/, "").matchAll(/>([^<>]+)</g)) {
        if (text.trim()) assert.ok(body.includes(text.trim()), `Missing ${locale} text in ${post.id}: ${text}`);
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

  const biography = JSON.parse(await readFile("preview/data/biography.json", "utf8"));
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
    const awards = cv.split('<section id="awards">')[1].split("</section>")[0];
    assert.ok(awards.includes(`<span>2024</span><div><a href="https://www.upv.es/entidades/edoctorado/download/32417">${biography[locale].upv}</a>`));
    assert.equal(awards.match(/<span>2021<\/span>/g)?.length, 2);
    for (const award of ["huawei", "coit"]) {
      assert.ok(awards.includes(`>${biography[locale][award]}</a>`));
    }
    const about = await readFile(`content/pages/${locale}/about-me.html`, "utf8");
    const records = [...about.matchAll(/<li><span class="trajectory-date">.*?<\/li>/g)];
    assert.ok(records.length > 0);
    for (const [record] of records) assert.ok(cv.includes(record));
    for (const { title } of teaching.currentCourses) assert.ok(cv.includes(title[locale]));
    const teachingPage = await readAcademicPreview("docencia", locale, folder);
    for (const view of [cv, teachingPage]) {
      assert.match(view, /class="supervision-year">2025<\/span><div><strong><a href="https:\/\/riunet\.upv\.es\/handle\/10251\/226830">/);
      assert.match(view, /class="supervision-year">2020<\/span><div><strong><a href="https:\/\/riunet\.upv\.es\/handle\/10251\/165143">/);
    }
    for (const { entries } of teaching.thesisGroups) {
      for (const { url, metadata } of entries) {
        const student = metadata[locale].split(", ").slice(0, -1).join(", ");
        for (const view of [cv, teachingPage]) {
          assert.ok(view.includes(`href="${url}"`));
          assert.ok(view.includes(`<p>${student}</p>`));
        }
      }
    }
    for (const { entries } of journals) {
      for (const entry of entries) {
        const published = entry
          .replace("Materials</em>, Art. no. e71583", "Materials</em>, vol. 14, no. 32, Art. no. e71583")
          .replace("p. 29741, 2026", "pp. 29741–29750, 2026");
        assert.ok(cv.includes(published), published);
      }
    }
  }
});

test("Firma keeps conference proceedings separate from journal articles in every CV", async () => {
  if (!IS_PREVIEW) return;
  const { labels, led, team } = JSON.parse(await readFile("preview/data/cv.json", "utf8"));
  const { research, workshops, education } = JSON.parse(await readFile("preview/data/conferences.json", "utf8"));
  const proceedings = [...research, ...workshops, ...education].map((r) => r.doi).filter(Boolean);
  assert.equal(new Set(proceedings.map((doi) => doi.toLowerCase())).size, proceedings.length);
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const cv = await readAcademicPreview("trayectoria/cv", locale, folder);
    const [before, after] = cv.split('<section id="conferences">');
    const articles = before.split('<section id="publications">')[1];
    const congresses = after.split("</section>")[0];
    assert.ok(congresses.includes(labels[locale].conferencesTitle));
    assert.ok(articles.includes(labels[locale].articlesTitle));
    for (const doi of ["10.1364/ECEOC.2026.We4_P22", "10.1109/PSC70689.2026.11805423"]) {
      assert.ok(congresses.includes(`href="https://doi.org/${doi}"`));
    }
    for (const doi of proceedings) assert.ok(!articles.includes(doi), doi);
    for (const record of [...research, ...workshops]) assert.ok(congresses.includes(escapeHtml(record.title)));
    for (const record of education) assert.ok(before.includes(escapeHtml(record.title)));
    const projects = before.split('<section id="projects">')[1].split("</section>")[0];
    const [direction, participation] = projects.split(`<h3>${labels[locale].teamTitle}</h3>`);
    for (const project of led) assert.ok(direction.includes(project.detail));
    for (const project of team) assert.ok(participation.includes(project.detail));
    assert.ok(direction.includes("CIGE/2026/54"));
    assert.ok(projects.includes("P202130999"));
  }
});

test("Firma links each research topic to a paper and numbers the journal archive consistently with the CV", async () => {
  const dir = path.join(OUTPUT_ROOT, "maqueta", "firma", "investigacion");
  assert.equal(await exists(dir), IS_PREVIEW);
  if (!IS_PREVIEW) return;

  const bibliography = JSON.parse(await readFile("content/data/publications.json", "utf8"));
  const research = JSON.parse(await readFile("preview/data/research.json", "utf8"));
  const { topics } = research;
  const dois = (html) => [...html.matchAll(/href="https:\/\/doi\.org\/([^"]+)"/g)].map(([, doi]) => doi);
  const expected = bibliography.flatMap(({ entries }) => entries.flatMap(dois));
  assert.ok(topics.every(({ doi }) => expected.includes(doi)));
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const html = await readAcademicPreview("investigacion", locale, folder);
    const [opening, archive] = html.split('<section id="publications"');
    assert.ok(opening.includes(`<p>${research[locale].lead}</p>`));
    assert.ok(opening.includes(`href="#topics">${research[locale].areas}</a>`));
    assert.deepEqual(dois(opening), topics.map(({ doi }) => doi));
    assert.deepEqual(dois(archive), expected);
    const cv = await readAcademicPreview("trayectoria/cv", locale, folder);
    for (const page of [html, cv]) {
      const { root, inner } = readMarkup(page);
      const section = elements(root, "section").find((node) => attribute(node, "id") === "publications");
      const lists = elements(section, "ol");
      assert.equal(lists.length, bibliography.length);
      let next = expected.length;
      for (const [index, list] of lists.entries()) {
        assert.equal(attribute(list, "reversed"), "");
        assert.equal(Number(attribute(list, "start")), next);
        assert.deepEqual(dois(inner(list)), bibliography[index].entries.flatMap(dois));
        next -= elements(list, "li").length;
      }
      assert.equal(next, 0);
    }
    assert.ok(archive.includes("Advanced Optical Materials</cite>, vol. 14, no. 32, Art. no. e71583"));
    assert.ok(archive.includes("Optics Express</cite>, vol. 34, no. 16, pp. 29741–29750"));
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
  const guide = JSON.parse(await readFile("preview/data/teaching.json", "utf8"));
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const html = await readAcademicPreview("docencia", locale, folder);
    assert.ok(html.includes(`href="/jorpago2/maqueta/firma/software/${folder}"`));
    const [current, history] = html.split('<details class="history">');
    assert.ok(current.includes(`<p>${guide[locale].lead}</p>`));
    assert.match(current, /#persona-tutories"/);
    assert.equal(current.match(/class="programme"/g)?.length, 3);
    for (const { title, activity, code, degree } of teaching.currentCourses) {
      assert.ok(current.includes(`?idA=${code}&amp;idT=${degree};${guide.academicYear}">${title[locale]}`));
      const programme = teaching.programmes[degree][locale];
      assert.ok(current.includes(`<h2>${programme}</h2>`));
      assert.ok(current.includes(`${code} · ${activity[locale]}`));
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
  const guide = JSON.parse(await readFile("preview/data/teaching.json", "utf8"));
  const labels = JSON.parse(await readFile("preview/data/contact.json", "utf8"));
  for (const view of ["etse.svg", "etse-morning.svg", "etse-evening.svg", "etse-night.svg"]) {
    const campus = await readFile(path.join(OUTPUT_ROOT, "maqueta", view), "utf8");
    assert.equal(campus.match(/<image href="data:image\/webp;base64,UklGR/g)?.length, 2, view);
    assert.ok(campus.includes(">À Punt</text>"), view);
    assert.ok(campus.includes('id="tram-only"'), view);
    assert.equal(campus.startsWith('<svg class="night"'), view === "etse-night.svg");
    assert.match(campus, /prefers-reduced-motion: no-preference/);
  }
  const profile = JSON.parse(await readFile("preview/data/profile.json", "utf8"));
  for (const [locale, folder] of [["es", ""], ["ca", "va/"], ["en", "en/"]]) {
    const html = await readAcademicPreview("contacto", locale, folder);
    assert.match(html, /data-local="jorge\.parra" data-domain="uv\.es"/);
    assert.match(html, /jorge \[dot\] parra \[at\] uv \[dot\] es/);
    assert.doesNotMatch(html, /jorge\.parra@uv\.es|student-projects|contact-topics/);
    assert.match(html, /download="Jorge-Parra-Gomez\.vcf"/);
    assert.match(html, /src="\/jorpago2\/maqueta\/etse\.svg"/);
    assert.ok(html.includes(`alt="${labels[locale].drawing}"`));
    assert.ok(html.includes(labels[locale].tram) && labels[locale].tram.includes("À Punt"));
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
  const software = JSON.parse(await readFile("preview/data/software.json", "utf8"));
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
