import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { renderBlogFrontPage, renderHomeBlogCard, weeklyPosts } from "./blog-archive.mjs";

const SITE_BASE_PATH = "/jorpago2";
const SITE_ORIGIN = "https://www.uv.es";
// An explicit rehearsal always goes to a new temporary directory, never publish/.
const FIRMA_UV = process.argv.includes("--firma-uv");
const IS_PREVIEW = !FIRMA_UV && process.env.SITE_PREVIEW === "true";
const OUTPUT_ROOT = FIRMA_UV
  ? path.join(await mkdtemp(path.join(tmpdir(), "firma-uv-")), "jorpago2")
  : path.resolve("publish", "jorpago2");
const CONTENT_ROOT = path.resolve("content");
const LOGO_PATH = `${SITE_BASE_PATH}/assets/media/2025/07/cropped-ChatGPT-Image-13-jul-2025-19_12_48-1.png`;
const PROFILE_IMAGE_PATH = `${SITE_BASE_PATH}/assets/github-profile.jpg`;
const PERSON_ID = `${SITE_ORIGIN}${SITE_BASE_PATH}/about-me/#person`;

const navigationIds = ["about-me", "research", "teaching", "resources", "research-notes", "contact"];

const mergedRoutes = {
  publications: { target: "research", anchor: "publications" },
  books: { target: "teaching", anchor: "books" },
  theses: { target: "teaching", anchor: "theses" },
  "post-light-memory": { target: "research-notes" },
  ...(FIRMA_UV ? {
    faq: { target: "new-students", anchor: "doctorado" },
    "career-strategy": { target: "new-students", anchor: "carrera" },
  } : {}),
};

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function route(slug = "", locale) {
  const localePath = locale.path ? `${SITE_BASE_PATH}/${locale.path}` : SITE_BASE_PATH;
  return slug ? `${localePath}/${slug}/` : `${localePath}/`;
}

function canonicalUrl(slug = "", locale) {
  return `${SITE_ORIGIN}${route(slug, locale)}`;
}

function conciseDescription(value) {
  const cleaned = value
    .replace(/\s*(?:…|\.\.\.)\s*Read more\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= 160) return cleaned;
  return `${cleaned.slice(0, 157).replace(/\s+\S*$/, "")}…`;
}

function navigationHtml(activeId, bundle) {
  return navigationIds
    .map((id) => {
      const page = bundle.pagesById.get(id);
      if (!page) return "";
      const current = activeId === id || (id === "research-notes" && activeId.startsWith("post-")) ? ' aria-current="page"' : "";
      return `<a href="${route(page.slug, bundle.locale)}"${current}>${escapeHtml(bundle.strings.navigation[id])}</a>`;
    })
    .filter(Boolean)
    .join("\n          ");
}

function alternateLinks(pageId, localeBundles) {
  const available = localeBundles.filter(({ pagesById }) => pagesById.has(pageId));
  if (available.length < 2) return "";

  const links = available.map(
    ({ locale, pagesById }) =>
      `  <link rel="alternate" hreflang="${locale.code}" href="${canonicalUrl(pagesById.get(pageId).slug, locale)}">`,
  );
  const defaultBundle = available.find(({ locale }) => locale.isDefault);
  if (defaultBundle) {
    links.push(
      `  <link rel="alternate" hreflang="x-default" href="${canonicalUrl(defaultBundle.pagesById.get(pageId).slug, defaultBundle.locale)}">`,
    );
  }
  return links.join("\n");
}

function languageSwitcherHtml(pageId, locale, strings, localeBundles) {
  const available = localeBundles.filter(({ pagesById }) => pagesById.has(pageId));
  if (available.length < 2) return "";

  const links = available
    .map(({ locale: option, pagesById }) => {
      const current = option.code === locale.code ? ' aria-current="page"' : "";
      return `<a href="${route(pagesById.get(pageId).slug, option)}" lang="${option.code}"${current}>${escapeHtml(option.label)}</a>`;
    })
    .join("\n          ");
  return `<span class="language-nav" role="group" aria-label="${escapeHtml(strings.languageNavigation)}">\n          ${links}\n        </span>`;
}

function schemaScript(value) {
  return `<script type="application/ld+json">
${JSON.stringify(value, null, 2)}
</script>`;
}

function personSchemaData(strings) {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: "Jorge Parra Gómez",
    honorificPrefix: "Dr.",
    jobTitle: strings.person.jobTitle,
    description: strings.person.description,
    image: `${SITE_ORIGIN}${PROFILE_IMAGE_PATH}`,
    url: `${SITE_ORIGIN}${SITE_BASE_PATH}/about-me/`,
    worksFor: {
      "@type": "CollegeOrUniversity",
      name: "Universitat de València",
      url: "https://www.uv.es/",
    },
    knowsAbout: strings.person.knowsAbout,
    sameAs: [
      "https://orcid.org/0000-0003-4610-3411",
      "https://scholar.google.es/citations?user=5kYBpXIAAAAJ&hl=en",
      "https://www.linkedin.com/in/jorgeparragomez/",
      "https://www.researchgate.net/profile/Jorge-Parra-11",
      "https://x.com/jorpargo_",
      "https://www.uv.es/uvweb/universidad/es/ficha-persona-1285950309813.html?p2=jorpago2",
    ],
  };
}

function structuredData(page, pageTitle, description, locale, strings) {
  const person = personSchemaData(strings);

  if (page.id === "home") {
    return schemaScript({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "@id": `${canonicalUrl("", locale)}#website`,
          name: strings.siteName,
          url: canonicalUrl("", locale),
          description,
          inLanguage: locale.code,
          author: { "@id": person["@id"] },
        },
        person,
      ],
    });
  }

  if (page.id === "about-me") {
    return schemaScript({
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      "@id": `${canonicalUrl(page.slug, locale)}#profile`,
      url: canonicalUrl(page.slug, locale),
      name: pageTitle,
      description,
      dateModified: page.modified,
      inLanguage: locale.code,
      mainEntity: person,
    });
  }

  return "";
}

function externalLinksInNewTab(html) {
  return html.replace(/<a\b(?=[^>]*\bhref="https?:\/\/)[^>]*>/gi, (anchor) => {
    let updated = /\starget="[^"]*"/i.test(anchor)
      ? anchor.replace(/\starget="[^"]*"/i, ' target="_blank"')
      : anchor.replace(/>$/, ' target="_blank">');
    if (!/\bnoopener\b/i.test(updated) || !/\bnoreferrer\b/i.test(updated)) {
      updated = /\srel="/i.test(updated)
        ? updated.replace(/\srel="([^"]*)"/i, ' rel="$1 noopener noreferrer"')
        : updated.replace(/>$/, ' rel="noopener noreferrer">');
    }
    return updated;
  });
}

function requiredArray(value, label) {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array.`);
  return value;
}

function localized(value, localeCode, label) {
  const resolved = typeof value === "string" ? value : value?.[localeCode];
  if (typeof resolved !== "string" || !resolved.trim()) {
    throw new Error(`Missing ${localeCode} value for ${label}.`);
  }
  return resolved;
}

function safeExternalUrl(value, label) {
  if (typeof value !== "string" || !value.startsWith("https://")) {
    throw new Error(`Invalid external URL for ${label}.`);
  }
  return escapeHtml(value);
}

function renderPublications(publications) {
  return requiredArray(publications, "publications")
    .map((group) => {
      if (!Number.isInteger(group.year) || !Number.isInteger(group.start)) {
        throw new Error("Publication years and list starts must be integers.");
      }
      const entries = requiredArray(group.entries, `publications for ${group.year}`);
      const listAttributes = `${group.reversed ? " reversed" : ""}${group.start > 1 ? ` start="${group.start}"` : ""}`;
      return `<details class="publication-year wp-block-details" name="publication-years"${group.open ? " open" : ""}><summary>${group.year}</summary><ol${listAttributes} class="wp-block-list">
${entries.map((entry) => `<li>${entry}</li>`).join("\n")}
</ol></details>`;
    })
    .join("\n\n");
}

function renderCourses(courses, localeCode) {
  return requiredArray(courses, "courses")
    .map(
      (course) =>
        `    <li><strong>${escapeHtml(localized(course.title, localeCode, "course title"))}</strong><span>${escapeHtml(localized(course.details, localeCode, "course details"))}</span></li>`,
    )
    .join("\n");
}

function renderTheses(entries, localeCode) {
  return requiredArray(entries, "theses")
    .map((entry) => {
      if (!Number.isInteger(entry.year) || typeof entry.titleHtml !== "string") {
        throw new Error("Invalid thesis entry.");
      }
      return `      <li><span class="supervision-year">${entry.year}</span><div><strong><a href="${safeExternalUrl(entry.url, "thesis")}">${entry.titleHtml}</a></strong><p>${escapeHtml(localized(entry.metadata, localeCode, "thesis metadata"))}</p></div></li>`;
    })
    .join("\n");
}

function renderBook(book, localeCode) {
  if (!book || typeof book.title !== "string" || !book.cover?.startsWith(`${SITE_BASE_PATH}/assets/`)) {
    throw new Error("Invalid teaching book data.");
  }
  const url = safeExternalUrl(book.url, "teaching book");
  return `  <article class="book-resource">
    <a class="book-cover" href="${url}">
      <img loading="lazy" decoding="async" width="700" height="1024" src="${escapeHtml(book.cover)}" alt="${escapeHtml(localized(book.coverAlt, localeCode, "book cover alt"))}">
    </a>
    <div class="book-resource-copy">
      <p class="eyebrow">${escapeHtml(localized(book.eyebrow, localeCode, "book eyebrow"))}</p>
      <h3 id="teoria-de-circuitos-electricos-problemas-resueltos"><a href="${url}">${escapeHtml(book.title)}</a></h3>
      <p class="book-authors">${escapeHtml(localized(book.authors, localeCode, "book authors"))}</p>
      <p>${escapeHtml(localized(book.description, localeCode, "book description"))}</p>
      <p class="resource-meta">${escapeHtml(book.metadata)}</p>
      <a class="button" href="${url}">${escapeHtml(localized(book.action, localeCode, "book action"))}</a>
    </div>
  </article>`;
}

function renderOnlineTools(tools, localeCode) {
  return requiredArray(tools, "online tools")
    .map(
      (tool) => `  <a class="online-tool-card" href="${safeExternalUrl(tool.url, "online tool")}">
    <span class="online-tool-number">${escapeHtml(tool.number)}</span>
    <strong>${escapeHtml(localized(tool.title, localeCode, "tool title"))}</strong>
    <span>${escapeHtml(localized(tool.description, localeCode, "tool description"))}</span>
    <span class="online-tool-action">${escapeHtml(localized(tool.action, localeCode, "tool action"))}</span>
  </a>`,
    )
    .join("\n");
}

function renderResourceGroups(groups, localeCode, resourceCountLabel) {
  return requiredArray(groups, "resource groups")
    .map((group) => {
      if (!/^[a-z-]+$/.test(group.id)) throw new Error("Invalid resource group id.");
      const items = requiredArray(group.items, `${group.id} resources`);
      const count = String(items.length).padStart(2, "0");
      const itemHtml = items
        .map(
          (item) =>
            `      <li><a href="${safeExternalUrl(item.url, "resource")}">${localized(item.labelHtml, localeCode, "resource label")}</a>. ${localized(item.descriptionHtml, localeCode, "resource description")}</li>`,
        )
        .join("\n");
      return `  <section class="resource-group resource-${group.id}" aria-labelledby="resources-${group.id}">
    <header class="resource-group-heading">
      <h3 id="resources-${group.id}">${escapeHtml(localized(group.title, localeCode, "resource group title"))}</h3>
      <span aria-label="${items.length} ${escapeHtml(resourceCountLabel)}">${count}</span>
    </header>
    <ul>
${itemHtml}
    </ul>
  </section>`;
    })
    .join("\n\n");
}

function renderSharedContent(pageId, content, localeCode, strings, sharedData) {
  let replacements;
  if (pageId === "research") {
    replacements = [["{{PUBLICATIONS}}", renderPublications(sharedData.publications)]];
  } else if (pageId === "teaching") {
    const thesisGroups = new Map(
      requiredArray(sharedData.teaching.thesisGroups, "thesis groups").map((group) => [group.id, group.entries]),
    );
    replacements = [
      ["{{CURRENT_COURSES}}", renderCourses(sharedData.teaching.currentCourses, localeCode)],
      ["{{UV_COURSES_2025_26}}", renderCourses(sharedData.teaching.uvCourses2025_26, localeCode)],
      ["{{PREVIOUS_COURSES}}", renderCourses(sharedData.teaching.previousCourses, localeCode)],
      ["{{BOOK_RESOURCE}}", renderBook(sharedData.teaching.book, localeCode)],
      ["{{MASTER_THESES}}", renderTheses(thesisGroups.get("masters"), localeCode)],
      ["{{BACHELOR_THESES}}", renderTheses(thesisGroups.get("bachelors"), localeCode)],
    ];
  } else if (pageId === "resources") {
    replacements = [
      ["{{ONLINE_TOOLS}}", renderOnlineTools(sharedData.resources.tools, localeCode)],
      [
        "{{RESOURCE_GROUPS}}",
        renderResourceGroups(sharedData.resources.groups, localeCode, strings.resourceCountLabel),
      ],
    ];
  } else {
    return content;
  }

  let rendered = content;
  for (const [marker, html] of replacements) {
    if (!rendered.includes(marker)) throw new Error(`Missing ${marker} in ${localeCode}/${pageId}.`);
    rendered = rendered.replace(marker, html);
  }
  if (/\{\{[A-Z_]+\}\}/.test(rendered)) throw new Error(`Unresolved content marker in ${localeCode}/${pageId}.`);
  return rendered;
}

async function loadSharedData() {
  const [publications, teaching, resources, weeklyResearch] = await Promise.all(
    ["publications", "teaching", "resources", "weekly-research-2026"].map((name) =>
      readFile(path.join(CONTENT_ROOT, "data", `${name}.json`), "utf8").then(JSON.parse),
    ),
  );
  requiredArray(publications, "publications");
  requiredArray(teaching.currentCourses, "current courses");
  requiredArray(teaching.previousCourses, "previous courses");
  requiredArray(teaching.thesisGroups, "thesis groups");
  if (!teaching.book) throw new Error("Missing teaching book.");
  requiredArray(resources.tools, "online tools");
  requiredArray(resources.groups, "resource groups");
  return { publications, teaching, resources, weeklyResearch };
}

function pageShell({ page, content, locale, strings, localeBundles, coverFigure }) {
  const isHome = page.id === "home";
  const pageTitle = page.weekStart ? page.title : (page.seoTitle || `${page.title} | Dr. Jorge Parra`);
  const socialImage = coverFigure?.socialImage ?? coverFigure ?? {
    url: `${SITE_ORIGIN}${SITE_BASE_PATH}/assets/og.png`, width: 1536, height: 1024,
  };
  const imageAlt = coverFigure
    ? (coverFigure.localizedCaptions?.[locale.code] ?? coverFigure.caption)
    : strings.socialImageAlt;
  const description = conciseDescription(page.description);
  const mainContent = isHome
    ? content
    : `<article class="page-layout page-${page.id}">
        <h1 class="visually-hidden">${escapeHtml(page.title)}</h1>
        <div class="page-content">
${content}
        </div>
      </article>`;

  const appearance = page.firma?.assets ?? `<link rel="stylesheet" href="${SITE_BASE_PATH}/assets/style.css?v=91">
  <meta name="theme-color" content="#f6f7f3">`;
  const head = `<!doctype html>
<html lang="${locale.code}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(pageTitle)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="author" content="Jorge Parra Gómez">
  ${isHome ? '<meta name="google-site-verification" content="s-CARN0HZd9E6lBDvB6sLS076HB8eLKs8p6fHRFt-Xo">' : ""}
  <meta name="robots" content="${IS_PREVIEW ? "noindex, nofollow, noarchive" : "index, follow, max-image-preview:large"}">
  <link rel="canonical" href="${canonicalUrl(page.slug, locale)}">
${alternateLinks(page.id, localeBundles)}
  <link rel="icon" href="${LOGO_PATH}">
  ${appearance}
  <meta property="og:type" content="${page.weekStart ? "article" : "website"}">
  <meta property="og:site_name" content="${escapeHtml(strings.siteName)}">
  <meta property="og:title" content="${escapeHtml(pageTitle)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${canonicalUrl(page.slug, locale)}">
  <meta property="og:image" content="${escapeHtml(socialImage.url)}">${socialImage.width && socialImage.height ? `
  <meta property="og:image:width" content="${socialImage.width}">
  <meta property="og:image:height" content="${socialImage.height}">` : ""}${socialImage.type ? `
  <meta property="og:image:type" content="${escapeHtml(socialImage.type)}">` : ""}
  <meta property="og:image:alt" content="${escapeHtml(imageAlt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(pageTitle)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(socialImage.url)}">
  <meta name="twitter:image:alt" content="${escapeHtml(imageAlt)}">
  ${structuredData(page, pageTitle, description, locale, strings)}
</head>`;
  if (page.firma) return head + "\n" + page.firma.body;
  return externalLinksInNewTab(`${head}
<body data-carousel-previous="${escapeHtml(strings.carousel.previous)}" data-carousel-next="${escapeHtml(strings.carousel.next)}" data-carousel-slide="${escapeHtml(strings.carousel.slide)}" data-carousel-show="${escapeHtml(strings.carousel.show)}" data-carousel-status="${escapeHtml(strings.carousel.status)}">
  <a class="skip-link" href="#main-content">${escapeHtml(strings.skipLink)}</a>
  <header class="site-header">
    <div class="header-inner">
      <a class="identity" href="${route("", locale)}" aria-label="${escapeHtml(strings.homepageLabel)}">
        <img src="${PROFILE_IMAGE_PATH}" alt="" width="52" height="52">
        <span class="identity-copy"><strong>Jorge Parra</strong><small>${escapeHtml(strings.identitySubtitle)}</small></span>
      </a>
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="primary-navigation">${escapeHtml(strings.menu)}</button>
      <nav class="primary-nav" id="primary-navigation" aria-label="${escapeHtml(strings.primaryNavigation)}">
          ${navigationHtml(page.id, localeBundles.find(({ locale: option }) => option.code === locale.code))}
          ${languageSwitcherHtml(page.id, locale, strings, localeBundles)}
      </nav>
    </div>
  </header>
  <main id="main-content">
    ${mainContent}
  </main>
  <footer class="site-footer">
    <div>
      <p><strong>${escapeHtml(strings.footerName)}</strong><br>${escapeHtml(strings.footerInstitution)}</p>
      <nav aria-label="${escapeHtml(strings.professionalProfiles)}">
        <a href="https://www.linkedin.com/in/jorgeparragomez/">${escapeHtml(strings.profiles.linkedin)}</a>
        <a href="https://www.researchgate.net/profile/Jorge-Parra-11">${escapeHtml(strings.profiles.researchGate)}</a>
        <a href="https://x.com/jorpargo_">${escapeHtml(strings.profiles.x)}</a>
        <a href="https://www.uv.es/uvweb/universidad/es/ficha-persona-1285950309813.html?p2=jorpago2">${escapeHtml(strings.profiles.uv)}</a>
      </nav>
      <p class="footer-copy">© ${new Date().getFullYear()} ${escapeHtml(strings.footerCopyright)}</p>
    </div>
  </footer>
  <script src="${SITE_BASE_PATH}/assets/site.js?v=7" defer></script>
</body>
</html>
`);
}

function notFoundPage(locale, strings, localeBundles) {
  const page = {
    id: "404",
    slug: "404",
    title: strings.notFound.title,
    description: strings.notFound.description,
  };
  const content = `<p>${escapeHtml(strings.notFound.message)}</p>
<p><a class="button primary" href="${route("", locale)}">${escapeHtml(strings.notFound.action)}</a></p>`;
  return pageShell({ page, content, locale, strings, localeBundles });
}

function redirectPage(page, destination, bundle) {
  const targetPage = bundle.pagesById.get(destination.target);
  if (!targetPage) throw new Error(`Missing redirect target in ${bundle.locale.code}: ${destination.target}`);
  const target = `${route(targetPage.slug, bundle.locale)}${destination.anchor ? `#${destination.anchor}` : ""}`;
  return `<!doctype html>
<html lang="${bundle.locale.code}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(page.title)} | Dr. Jorge Parra</title>
  <meta name="description" content="${escapeHtml(conciseDescription(page.description))}">
  <link rel="canonical" href="${canonicalUrl(targetPage.slug, bundle.locale)}">
  <meta http-equiv="refresh" content="0; url=${target}">
</head>
<body><p>${escapeHtml(bundle.strings.redirectMessage)} <a href="${target}">${escapeHtml(page.title)}</a>.</p></body>
</html>\n`;
}

async function loadLocaleBundles() {
  const config = JSON.parse(await readFile(path.join(CONTENT_ROOT, "locales.json"), "utf8"));
  if (!Array.isArray(config.locales) || config.locales.length === 0) {
    throw new Error("content/locales.json must define at least one locale.");
  }

  const localeCodes = new Set();
  const localePaths = new Set();
  for (const locale of config.locales) {
    if (!/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(locale.code)) {
      throw new Error(`Invalid locale code: ${locale.code}`);
    }
    if (typeof locale.label !== "string" || !locale.label.trim()) {
      throw new Error(`Missing locale label: ${locale.code}`);
    }
    if (locale.path && !/^[a-z0-9-]+$/.test(locale.path)) {
      throw new Error(`Invalid locale path: ${locale.path}`);
    }
    if (localeCodes.has(locale.code)) throw new Error(`Duplicate locale: ${locale.code}`);
    if (localePaths.has(locale.path)) throw new Error(`Duplicate locale path: ${locale.path}`);
    localeCodes.add(locale.code);
    localePaths.add(locale.path);
  }
  if (!localeCodes.has(config.defaultLocale)) {
    throw new Error(`Default locale is not enabled: ${config.defaultLocale}`);
  }
  const defaultLocale = config.locales.find(({ code }) => code === config.defaultLocale);
  if (defaultLocale.path !== "") {
    throw new Error("The default locale must use the site root path.");
  }

  return Promise.all(
    config.locales.map(async (configuredLocale) => {
      const locale = {
        ...configuredLocale,
        isDefault: configuredLocale.code === config.defaultLocale,
      };
      const localeRoot = path.join(CONTENT_ROOT, "pages", locale.code);
      const [strings, pages] = await Promise.all([
        readFile(path.join(CONTENT_ROOT, "i18n", `${locale.code}.json`), "utf8").then(JSON.parse),
        readFile(path.join(localeRoot, "pages.json"), "utf8").then(JSON.parse),
      ]);
      if (!strings.navigation || navigationIds.some((id) => !strings.navigation[id])) {
        throw new Error(`Missing navigation strings for locale: ${locale.code}`);
      }
      if (!strings.carousel || !Array.isArray(strings.person?.knowsAbout)) {
        throw new Error(`Incomplete shared strings for locale: ${locale.code}`);
      }
      if (!Array.isArray(pages)) throw new Error(`Invalid page list for locale: ${locale.code}`);

      const pagesBySlug = new Map();
      const pagesById = new Map();
      for (const page of pages) {
        if (
          !/^[a-z0-9-]+$/.test(page.id) ||
          !/^[a-z0-9-]*$/.test(page.slug) ||
          !page.title ||
          !page.description ||
          !page.modified
        ) {
          throw new Error(`Invalid page metadata in locale: ${locale.code}`);
        }
        if (pagesById.has(page.id)) {
          throw new Error(`Duplicate page id in ${locale.code}: ${page.id}`);
        }
        if (pagesBySlug.has(page.slug)) {
          throw new Error(`Duplicate page slug in ${locale.code}: ${page.slug}`);
        }
        pagesById.set(page.id, page);
        pagesBySlug.set(page.slug, page);
      }
      return { locale, localeRoot, strings, pages, pagesById, pagesBySlug };
    }),
  );
}

// Keep dimensions, chemical formulas and names together without changing the source citation.
function paperTitle(title) {
  return title.replace(/\d+(?: × \d+)+|\S*<sub>\d+<\/sub>\S*|\p{L}+‐\p{L}+/gu, '<span>$&</span>');
}

function paperAuthors(authors) {
  return authors.split(", ").map((name) => name.replace(/^(and )?(.+)$/, "$1<span>$2</span>")).join(", ");
}

// Read the same citations as the UV site, retaining author emphasis and chemical subscripts.
function previewBibliography(publications) {
  const papers = new Map();
  const years = publications.map(({ year, entries }) => {
    const items = entries.map((entry) => {
      const match = entry.match(/^(.+?), “(.+?),” <em>(.+?)<\/em>(.*?), doi: <a href="https:\/\/doi\.org\/([^"]+)"/);
      if (!match) throw new Error(`Cannot read publication in ${year}: ${entry}`);
      const [, authors, title, journal, details, doi] = match;
      const url = `https://doi.org/${doi}`;
      papers.set(doi, { url, title, journal, year });
      return `<li lang="en">
        <a class="paper" href="${url}">${paperTitle(title)}</a>
        <p class="authors">${paperAuthors(authors)}</p>
        <p><cite>${journal}</cite>${details}.</p>
      </li>`;
    });
    return `<section class="year">
      <h3>${year}</h3>
      <ul>${items.join("\n")}</ul>
    </section>`;
  });
  const paper = (doi) => {
    if (!papers.has(doi)) throw new Error(`Selected paper not found in the bibliography: ${doi}`);
    return papers.get(doi);
  };
  return { paper, years };
}

function previewPublication({ url, title, journal, year }) {
  return `<li>
    <a class="paper" href="${url}" target="_blank" rel="noopener noreferrer">
      <span>${title}</span><svg aria-hidden="true"><use href="#out"/></svg>
    </a>
    <p class="journal"><em>${journal}</em> · ${year}</p>
  </li>`;
}

function previewPaperReference({ url, journal, year }) {
  return `<a class="reference" href="${url}"><cite lang="en">${journal}</cite> (${year})</a>`;
}

function previewResearch(research, code, { paper, years }) {
  const topics = research.topics.map((topic) => {
    const { title, text } = topic[code];
    return `<article>
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(text)}</p>
      ${previewPaperReference(paper(topic.doi))}
    </article>`;
  });
  const [latest, ...earlier] = years;
  const archive = earlier.length ? `<details>
    <summary>${escapeHtml(research[code].previous)}</summary>
    ${earlier.join("\n")}
  </details>` : "";
  return { ...research[code], topics: topics.join("\n"), bibliography: latest + archive };
}

function previewTeaching(teaching, guide, code) {
  const labels = guide[code];
  const programmes = new Map();
  for (const { title, details } of teaching.currentCourses) {
    // The UV course descriptions put the teaching activity before the degree.
    const [activity, ...degree] = localized(details, code, "course details").split(", ");
    const programme = degree.join(", ");
    if (!programmes.has(programme)) programmes.set(programme, []);
    const subject = guide.subjects[title.es];
    const name = escapeHtml(localized(title, code, "course title"));
    let heading = name;
    if (subject) {
      const url = `${labels.catalogue}?idA=${subject.code}&idT=${subject.degree};${guide.academicYear}`;
      heading = `<a href="${safeExternalUrl(url, "UV course")}">${name}</a>`;
    }
    programmes.get(programme).push(`<li>
      ${heading}
      <p>${subject ? subject.code + " · " : ""}${escapeHtml(activity)}</p>
    </li>`);
  }
  const current = Array.from(programmes, ([degree, items]) => `<section class="programme">
    <h2>${escapeHtml(degree)}</h2>
    <ul>${items.join("\n")}</ul>
  </section>`);
  const theses = Object.fromEntries(teaching.thesisGroups.map(({ id, entries }) =>
    [id, renderTheses(entries, code)]));
  const { book } = teaching;
  return {
    ...labels,
    officeHoursUrl: safeExternalUrl(labels.officeHoursUrl, "UV office hours"),
    programmes: current.join("\n"),
    pastUV: renderCourses(teaching.uvCourses2025_26, code),
    pastUPV: renderCourses(teaching.previousCourses, code),
    bookUrl: safeExternalUrl(book.url, "teaching book"),
    bookCover: escapeHtml(book.cover),
    bookTitle: escapeHtml(book.title),
    bookAuthors: escapeHtml(book.authors[code]),
    simulators: guide.simulators.map((item) =>
      `<li><a href="${safeExternalUrl(item.url, "simulator")}">${escapeHtml(item[code])}</a></li>`
    ).join("\n"),
    masters: theses.masters,
    bachelors: theses.bachelors,
  };
}

async function previewCV(localeRoot, teaching, publications, code) {
  // Keep the positions and qualifications in sync with the translated UV page.
  const about = await readFile(path.join(localeRoot, "about-me.html"), "utf8");
  const start = about.indexOf('<section class="about-trajectory"');
  if (start === -1) throw new Error(`Missing academic history in ${localeRoot}/about-me.html`);
  const journals = publications.map(({ year, entries }) =>
    `<section lang="en"><h3>${year}</h3><ul>${entries.map((entry) => `<li>${entry}</li>`).join("\n")}</ul></section>`
  );
  return {
    academicHistory: about.slice(start).trim(),
    current: renderCourses(teaching.currentCourses, code),
    journals: journals.join("\n"),
  };
}

function previewSoftware(software, code) {
  const appUrl = ({ app }) => safeExternalUrl(`https://jorpago2.github.io/${app}/`, "software");
  const links = (items) => items.map((item) =>
    `<li><a href="${appUrl(item)}">${escapeHtml(item[code])}</a></li>`
  ).join("\n");
  const choices = software.simulators.filter((item) => item.demo).map((item, index) => {
    const { name, label, description } = software.demos[item.demo][code];
    return `<label><input type="radio" name="model" value="${escapeHtml(item.demo)}"${index ? "" : " checked"}
      data-url="${appUrl(item)}" data-label="${escapeHtml(label)}" data-description="${escapeHtml(description)}">
      <span>${escapeHtml(name)}</span></label>`;
  });
  return {
    ...software[code],
    choices: choices.join("\n"),
    simulationLinks: links(software.simulators),
    labLinks: links(software.tools),
  };
}

async function previewContact(localeRoot, code) {
  // Keep the address, map destination and proposed projects tied to the UV page.
  const source = await readFile(path.join(localeRoot, "contact.html"), "utf8");
  const email = source.match(/data-email-local="([^"]+)" data-email-domain="([^"]+)"/);
  const fallback = source.match(/<address class="contact-email">([^<]+)<\/address>/);
  const map = source.match(/class="contact-map" href="([^"]+)"/);
  const topics = source.match(/<ul class="contact-topics">([\s\S]*?)<\/ul>/);
  if (!email || !fallback || !map || !topics) throw new Error(`Incomplete contact data for ${code}`);
  return {
    emailLocal: escapeHtml(email[1]),
    emailDomain: escapeHtml(email[2]),
    emailFallback: escapeHtml(fallback[1]),
    mapUrl: safeExternalUrl(map[1], "ETSE location"),
    proposedTopics: topics[1].trim(),
  };
}

// The preview reads the existing editions. The weekly importer and UV pages keep their own markup.
function previewFigureLayout(articles, archiveSizes) {
  // Only dimensions for the displayed URL apply. Social cards can use a different image.
  const sizes = new Map(Object.entries(archiveSizes));
  for (const { figure } of Object.values(articles)) {
    if (figure?.width && figure.height) sizes.set(figure.url, [figure.width, figure.height]);
  }
  return (html) => html.replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/g, (figure) => {
    const url = figure.match(/<img\b[^>]*\bsrc="([^"]+)"/)?.[1]?.replaceAll("&amp;", "&");
    const [width, height] = sizes.get(url) ?? [];
    if (![width, height].every((n) => Number.isInteger(n) && n > 0)) return figure;
    return figure.replace("<figure ", `<figure style="--figure-width: ${width}px; --figure-ratio: ${width} / ${height}" `);
  });
}

function previewArchive(posts, code, editionUrl) {
  const format = (options) => new Intl.DateTimeFormat(code, { ...options, timeZone: "UTC" });
  const month = format({ month: "long", year: "numeric" });
  const date = format({ day: "numeric", month: "short" });
  const months = new Map();
  for (const post of posts) {
    // Match the blog archive, including weeks that cross a month or year boundary.
    const end = new Date(Date.parse(post.weekEnd) - 86_400_000);
    const key = end.toISOString().slice(0, 7);
    if (!months.has(key)) months.set(key, { label: month.format(end), links: [] });
    const range = date.formatRange(new Date(post.weekStart), end);
    months.get(key).links.push(`<li><a href="${editionUrl(post)}">
      <time datetime="${post.weekStart}">${range}</time><span class="issue-title">${escapeHtml(post.title)}</span>
    </a></li>`);
  }
  return [...months].map(([key, { label, links }], index) => {
    const anchor = FIRMA_UV ? ` id="archive-${key}"` : "";
    return `<details${anchor}${index === 0 ? " open" : ""}><summary><span>${label}</span></summary><ul>${links.join("")}</ul></details>`;
  }).join("\n");
}

function previewLatest(featured, label) {
  // Reuse the full, credited cover. The date and label share a line above the headline.
  return externalLinksInNewTab(featured
    .replace(/<h3 id="blog-latest">.*?<\/h3>/, "")
    .replace('<time ', `<strong id="blog-latest">${escapeHtml(label)}</strong> <time `)
    .replace(/<(\/?)h4\b/g, "<$1h2")
    .replace(/(<figure\b[\s\S]*?<\/figure>)\s*(<div class="blog-card-copy">[\s\S]*?<\/div>)/, "$2$1"));
}

function previewEdition(fragment, blogUrl, blogTitle, title) {
  const jumps = [];
  const content = fragment
    .replace(/<p class="blog-back">.*?<\/p>/, `<p class="blog-back"><a href="${blogUrl}">${blogTitle}</a></p>`)
    .replace(/<h2 class="weekly-issue-title">([\s\S]*?)<\/h2>/, '<h1 class="weekly-issue-title">$1</h1>')
    .replace(/<(\/?)h3\b/g, "<$1h2")
    .replaceAll('<aside class="further-reading">', '<aside class="further-reading" role="note">')
    .replace(/<article class="weekly-review">\s*<p class="eyebrow weekly-review-category">([^<]+)<\/p>/g,
      (_, category) => {
        const id = `review-${jumps.length + 1}`;
        jumps.push(`<a href="#${id}">${category}</a>`);
        return `<article class="weekly-review" id="${id}" tabindex="-1"><p class="eyebrow weekly-review-category">${category}</p>`;
      })
    // Keep references together in the margin on desktop, after the review on small screens.
    .replace(/(<p class="note-meta weekly-reference">[\s\S]*?<\/p>(?:\s*<p class="note-meta institutions">[\s\S]*?<\/p>)?)([\s\S]*?)<\/article>/g,
      '<div class="review-copy">$2</div><div class="sources">$1</div></article>');
  const nav = jumps.length ? `<nav class="reviews" aria-label="${escapeHtml(title)}">${jumps.join("")}</nav>` : "";
  return externalLinksInNewTab(content.replace(/(<p class="weekly-lead">[\s\S]*?<\/p>)/, `$1${nav}`));
}

// A section through a sheaf of paper, one leaf per edition up to the last year.
function previewLeaves(count) {
  const leaves = Math.min(count, 52);
  return Array.from({ length: leaves }, (_, i) => {
    const t = (i + 1) / leaves;
    const rise = 238 * t ** 1.65;
    const x = 756 - 88 * t ** 3;
    const points = [279 - rise * .04, x, 279 - rise].map((n) => n.toFixed(2));
    return `<path d="M0 279 C380 279 434 ${points.join(" ")}" />`;
  }).join("");
}

async function previewAdvice(localeRoot, advice, code, { paper }) {
  const copy = advice[code];
  // Keep the five questions and their original references tied to the UV guides.
  const [start, faq, career] = await Promise.all(["new-students", "faq", "career-strategy"].map(
    (id) => readFile(path.join(localeRoot, id + ".html"), "utf8"),
  ));
  const references = (source) => source.replaceAll(" ↗</a>", "</a>").match(/<a href="https:\/\/[^"]+"[^>]*>[^<]+<\/a>/g) ?? [];
  const notes = (source) => {
    const links = references(source);
    return links.length ? `<ul class="references">${links.map((a) => `<li>${a}</li>`).join("")}</ul>` : "";
  };
  const prompts = [...faq.matchAll(/<summary>([^<]+)<\/summary>([\s\S]*?)<\/details>/g)];
  if (prompts.length !== copy.answers.length) throw new Error(`Check the PhD questions for ${localeRoot}`);
  return {
    ...copy,
    startingPoint: references(start)[0],
    questions: prompts.map(([, question, answer], i) =>
      `<details><summary>${question}</summary><p>${escapeHtml(copy.answers[i])}</p>${notes(answer)}</details>`,
    ).join("\n"),
    careerNotes: advice.careerNotes.map((note) => {
      const { title, text } = note[code];
      const source = note.doi ? `<p class="source">${previewPaperReference(paper(note.doi))}</p>` : "";
      return `<li><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>${source}</li>`;
    }).join("\n"),
    furtherReading: notes(career),
  };
}

function previewResources({ tools, groups }, code, labels) {
  const links = [];
  const collections = groups.map(({ id, title, items }) => {
    const name = escapeHtml(localized(title, code, id));
    links.push(`<a href="#${id}">${name}</a>`);
    const entries = items.map((item) => `<li>
        <a href="${safeExternalUrl(item.url, "resource")}">${localized(item.labelHtml, code, "label")}</a>
        <p>${localized(item.descriptionHtml, code, "description")}</p>
      </li>`);
    return `<section class="collection" id="${id}" aria-labelledby="resources-${id}">
      <h2 id="resources-${id}">${name}</h2>
      <ul>${entries.join("\n")}</ul>
    </section>`;
  });
  const applications = tools.filter(({ url }) => url !== "https://jorpago2.github.io/").map(({ url, title }) =>
    `<li><a href="${safeExternalUrl(url, "application")}">${escapeHtml(title[code])}</a></li>`,
  );
  return {
    ...labels,
    findResource: labels.findResource.replace("{count}", groups.reduce((total, { items }) => total + items.length, 0)),
    index: links.join("\n"),
    collections: externalLinksInNewTab(collections.join("\n")),
    applications: applications.join("\n"),
  };
}

function previewMetadata({ url, code, name, title, description }) {
  const image = url + "social.jpg";
  const label = escapeHtml(title + (name === "firma" ? " | Universitat de València" : " | Jorge Parra Gómez"));
  const summary = escapeHtml(conciseDescription(description));
  const locale = { es: "es_ES", en: "en_GB", ca: "ca_ES" }[code];
  return `<link rel="icon" href="${SITE_BASE_PATH}/maqueta/firma-32.png" sizes="32x32" type="image/png">
    <link rel="icon" href="${SITE_BASE_PATH}/maqueta/firma.svg" sizes="any" type="image/svg+xml">
    <link rel="apple-touch-icon" href="${SITE_BASE_PATH}/maqueta/firma-180.png" sizes="180x180">
    <meta name="description" content="${summary}">
    <meta property="og:type" content="${name === "edition" ? "article" : "website"}">
    <meta property="og:locale" content="${locale}">
    <meta property="og:site_name" content="Jorge Parra Gómez">
    <meta property="og:title" content="${label}">
    <meta property="og:description" content="${summary}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${label}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${label}">
    <meta name="twitter:description" content="${summary}">
    <meta name="twitter:image" content="${image}">
    <meta name="twitter:image:alt" content="${label}">`;
}

async function buildSitePreview(bundles, { publications, teaching, weeklyResearch, resources }, draft) {
  const root = path.join(OUTPUT_ROOT, "maqueta");
  const profile = await readFile(path.resolve("preview/profile.html"), "utf8");
  const cover = await readFile(path.resolve("preview/cover.html"), "utf8");
  const labels = JSON.parse(await readFile(path.resolve("preview/profile.json"), "utf8"));
  const research = JSON.parse(await readFile("preview/research.json", "utf8"));
  const guide = JSON.parse(await readFile("preview/teaching.json", "utf8"));
  const biography = JSON.parse(await readFile("preview/biography.json", "utf8"));
  const software = JSON.parse(await readFile("preview/software.json", "utf8"));
  const contact = JSON.parse(await readFile("preview/contact.json", "utf8"));
  const advice = JSON.parse(await readFile("preview/investigar.json", "utf8"));
  const library = JSON.parse(await readFile("preview/recursos.json", "utf8"));
  const essay = JSON.parse(await readFile("preview/libro.json", "utf8"));
  const blog = JSON.parse(await readFile("preview/blog.json", "utf8"));
  const sizeFigures = previewFigureLayout(weeklyResearch.articles,
    JSON.parse(await readFile("preview/blog-figure-sizes.json", "utf8")));
  const blogTemplate = await readFile("preview/blog.html", "utf8");
  const { blogReviews, buildBlogIndex } = await import("../preview/blog-search.mjs");
  const searchReviews = [];
  const cards = [];
  const descriptions = JSON.parse(await readFile("preview/uv-descriptions.json", "utf8"));
  const pageMotion = (await readFile("preview/navigation.html", "utf8")).trim();
  const academic = await readFile("preview/academic.html", "utf8");
  if (!draft) await cp(path.resolve("preview/maqueta"), root, { recursive: true });

  const folders = { es: "", en: "en/", ca: "va/" };
  const signaturePath = "firma/";
  const biographyPath = signaturePath + "trayectoria/";
  const cvPath = biographyPath + "cv/";
  const researchPath = signaturePath + "investigacion/";
  const teachingPath = signaturePath + "docencia/";
  const softwarePath = signaturePath + "software/";
  const contactPath = signaturePath + "contacto/";
  const blogPath = signaturePath + "blog/";
  const advicePath = signaturePath + "investigar/";
  const libraryPath = signaturePath + "recursos/";
  const essayPath = biographyPath + "libro/";
  const layouts = [
    { name: "cover", path: "", template: cover },
    { name: "luz", path: "luz/", template: await readFile("preview/luz.html", "utf8") },
    { name: "indice", path: "indice/", template: await readFile("preview/indice.html", "utf8") },
    { name: "prisma", path: "prisma/", template: await readFile("preview/prisma.html", "utf8") },
    { name: "firma", path: signaturePath, template: await readFile("preview/firma.html", "utf8") },
    { name: "biography", path: biographyPath, template: academic },
    { name: "cv", path: cvPath, template: await readFile("preview/cv.html", "utf8") },
    { name: "research", path: researchPath, template: academic },
    { name: "teaching", path: teachingPath, template: academic },
    { name: "software", path: softwarePath, template: academic },
    { name: "contact", path: contactPath, template: await readFile("preview/contact.html", "utf8") },
    { name: "investigar", path: advicePath, template: academic },
    { name: "resources", path: libraryPath, template: await readFile("preview/recursos.html", "utf8") },
    { name: "essay", path: essayPath, template: await readFile("preview/libro.html", "utf8") },
    { name: "poster", path: "v6/", template: profile, themeColor: "#faf9f5" },
    { name: "classic", path: "v5/", template: profile, themeColor: "#0c253e" },
  ];
  const bibliography = previewBibliography(publications);
  const selectedPapers = labels.selectedDois.map(bibliography.paper).map(previewPublication).join("\n");
  for (const { locale, localeRoot, strings, pages, pagesById } of bundles) {
    const { code } = locale;
    const url = (id) => canonicalUrl(pagesById.get(id).slug, locale);
    const profiles = personSchemaData(strings).sameAs;
    const profileUrl = (domain) => safeExternalUrl(profiles.find((link) => new URL(link).hostname === domain), "profile");
    const posts = weeklyPosts(pages);
    const [latest, ...older] = posts;
    const dates = new Intl.DateTimeFormat(code, { dateStyle: "long", timeZone: "UTC" });
    const values = {
      ...strings,
      ...strings.navigation,
      ...labels[code],
      lang: code,
      jobTitle: strings.person.jobTitle,
      researchField: escapeHtml(strings.person.knowsAbout[0]),
      department: strings.footerInstitution.split(",")[0],
      uv: strings.profiles.uv,
      uvUrl: profileUrl("www.uv.es"),
      aboutUrl: url("about-me"),
      researchUrl: url("research"),
      teachingUrl: url("teaching"),
      resourcesUrl: url("resources"),
      blogUrl: url("research-notes"),
      contactUrl: url("contact"),
      studentsUrl: url("new-students"),
      phdUrl: url("faq"),
      selectedPapers,
      courses: teaching.currentCourses.map(({ title, details }) =>
        `<details><summary>${escapeHtml(title[code])}<svg aria-hidden="true"><use href="#plus"/></svg></summary>
          <p>${escapeHtml(details[code])}</p></details>`,
      ).join("\n"),
      recent: latest ? `<article>
        <time datetime="${latest.weekStart}">${dates.formatRange(new Date(latest.weekStart), new Date(Date.parse(latest.weekEnd) - 86400000))}</time>
        <h3><a href="${url(latest.id)}">${escapeHtml(latest.title)}</a></h3>
      </article>` : "",
    };
    const previewUrl = (directory, language = code) => `${SITE_BASE_PATH}/maqueta/${directory}${folders[language]}`;
    const signatureLinks = {
      aboutUrl: previewUrl(biographyPath),
      cvUrl: previewUrl(cvPath),
      researchUrl: previewUrl(researchPath),
      teachingUrl: previewUrl(teachingPath),
      softwareUrl: previewUrl(softwarePath),
      contactUrl: previewUrl(contactPath),
      blogUrl: previewUrl(blogPath),
      adviceUrl: previewUrl(advicePath),
      resourcesUrl: previewUrl(libraryPath),
      essayUrl: previewUrl(essayPath),
      investigar: advice[code].title,
      linkedinUrl: profileUrl("www.linkedin.com"),
      researchGateUrl: profileUrl("www.researchgate.net"),
      xUrl: profileUrl("x.com"),
    };
    const studentGuide = await previewAdvice(localeRoot, advice, code, bibliography);
    const titles = { biography: values.bio, cv: biography[code].cv, investigar: advice[code].title, essay: essay.title };
    const catalogue = previewResources(resources, code, library[code]);
    const courses = previewTeaching(teaching, guide, code);
    const { proposedTopics, ...visit } = await previewContact(localeRoot, code);
    const cv = await previewCV(localeRoot, teaching, publications, code);
    const editionPath = (post) => blogPath + post.weekStart + "/";
    const editionUrl = (post) => previewUrl(editionPath(post));
    const adjacent = (item, label) => item
      ? `<a href="${editionUrl(item)}" title="${escapeHtml(item.title)}">${label}</a>` : "";
    const { featured } = renderBlogFrontPage(
      posts.slice(0, 1), locale, strings.blogArchive, () => editionUrl(latest), weeklyResearch.articles,
    );
    const editions = await Promise.all(posts.map(async (post, i) => {
      const fragment = await readFile(path.join(localeRoot, post.id + ".html"), "utf8");
      return { name: "edition", postId: post.id, path: editionPath(post), template: blogTemplate, fields: {
        ...blog[code],
        pageTitle: escapeHtml(post.title),
        edition: sizeFigures(previewEdition(fragment, signatureLinks.blogUrl, values.blog, post.title)),
        previous: adjacent(posts[i + 1], blog[code].previous),
        next: adjacent(posts[i - 1], blog[code].next),
      } };
    }));
    const reviews = editions.flatMap(({ fields }, i) => {
      const post = posts[i];
      return blogReviews(fields.edition, draft ? route(post.slug, locale) : editionUrl(post), code, post.weekStart);
    });
    searchReviews.push(...reviews);
    const blogLayouts = [
      { name: "blog", path: blogPath, template: blogTemplate, fields: {
        ...blog[code],
        leaves: previewLeaves(posts.length),
        featured: sizeFigures(previewLatest(featured, strings.blogArchive.latest)),
        findReviews: blog[code].findReviews.replace("{count}", reviews.length),
        clearSearch: library[code].clearSearch,
        showResults: library[code].showResults,
        noMatches: library[code].noMatches,
        archive: previewArchive(older, code, editionUrl),
      } },
      ...editions,
    ];
    for (const layout of [...layouts, ...blogLayouts]) {
      if (draft && !layout.path.startsWith(signaturePath)) continue;
      const home = (language) => previewUrl(layout.path, language);
      const fields = {
        ...values,
        pageMotion,
        back: guide[code].back,
        ...(layout.path.startsWith(signaturePath) ? signatureLinks : {}),
        ...(layout.name === "research" ? previewResearch(research, code, bibliography) : {}),
        ...(layout.name === "teaching" || layout.name === "research" ? { adviceIntro: library[code].adviceIntro } : {}),
        ...(layout.name === "investigar" ? studentGuide : {}),
        ...(layout.name === "resources" || layout.name === "software" ? catalogue : {}),
        ...(layout.name === "essay" || layout.name === "biography" ? { ...essay, ...essay[code] } : {}),
        ...(layout.name === "software" ? previewSoftware(software, code) : {}),
        ...(layout.name === "contact" ? { ...contact[code], ...visit, officeHoursUrl: courses.officeHoursUrl } : {}),
        ...(layout.name === "teaching" ? { proposedTopics } : {}),
        ...(layout.name === "teaching" || layout.name === "cv" ? courses : {}),
        ...(layout.name === "biography" || layout.name === "cv" ? biography[code] : {}),
        ...(layout.name === "cv" ? cv : {}),
        pageTitle: titles[layout.name] ?? values[layout.name],
        ...layout.fields,
        visualAssets: layout.name === "software"
          ? '<script type="module" src="/jorpago2/maqueta/software.js"></script>'
          : '<link rel="stylesheet" href="/jorpago2/maqueta/optics.css?v=3">\n    <script defer src="/jorpago2/maqueta/prisma.js"></script>',
        layout: layout.name,
        signatureUrl: previewUrl(signaturePath),
        themeColor: layout.themeColor,
        home: home(code),
        languages: bundles.map(({ locale: option }) =>
          `<a href="${home(option.code)}" lang="${option.code}" hreflang="${option.code}"${option.code === code ? ' aria-current="page"' : ""}>${option.label}</a>`,
        ).join(""),
      };
      // Resolve the layouts at build time so only the chosen photographs are loaded.
      const html = layout.template
        .replace(/<template data-layout="(\w+)">([\s\S]*?)<\/template>/g,
          (_, name, fragment) => name === layout.name ? fragment : "")
        .replace(/<template data-locale="(\w+)">([\s\S]*?)<\/template>/g,
          (_, language, fragment) => language === code ? fragment : "")
        .replace(/\{\{(\w+)\}\}/g, (_, key) => {
          if (typeof fields[key] !== "string") throw new Error(`Missing preview string ${code}.${key}`);
          return fields[key];
        });
      if (draft) {
        draft.push({ name: layout.name, postId: layout.postId, code, url: home(code), title: fields.pageTitle, html });
        continue;
      }
      const folder = path.join(root, layout.path, folders[code]);
      await mkdir(folder, { recursive: true });
      let output = html;
      if (layout.path.startsWith(signaturePath)) {
        const name = layout.name;
        const id = layout.postId ?? ({ firma: "home", biography: "about-me", investigar: "new-students" }[name] ?? name);
        const source = pagesById.get(id);
        const card = {
          folder, code, name, url: "https://jorpago2.github.io" + home(code),
          title: name === "firma" ? "Jorge Parra Gómez" : layout.postId ? source.title : fields.pageTitle,
          description: name === "blog" ? values.credit : descriptions[code][id] ?? source.description,
          blog: values.blog,
          date: layout.postId ? dates.format(new Date(source.weekStart)) : "",
        };
        cards.push(card);
        output = html.replace("</title>", () => "</title>\n    " + previewMetadata(card));
      }
      await writeFile(path.join(folder, "index.html"), output);
    }
  }
  await buildBlogIndex(searchReviews, draft ? path.join(OUTPUT_ROOT, "assets", "firma") : root);
  if (!draft) {
    const { renderShareImages } = await import("../preview/share.mjs");
    await renderShareImages(root, cards);
  }
}

async function main() {
  const [localeBundles, sharedData] = await Promise.all([loadLocaleBundles(), loadSharedData()]);
  const socialImagePath = path.join(CONTENT_ROOT, "og.png");

  if (!FIRMA_UV) await rm(OUTPUT_ROOT, { recursive: true, force: true });
  await mkdir(path.join(OUTPUT_ROOT, "assets"), { recursive: true });
  await cp(path.join(CONTENT_ROOT, "media"), path.join(OUTPUT_ROOT, "assets", "media"), {
    recursive: true,
  });
  await cp(path.resolve("src", "style.css"), path.join(OUTPUT_ROOT, "assets", "style.css"));
  await cp(path.resolve("src", "site.js"), path.join(OUTPUT_ROOT, "assets", "site.js"));
  await cp(path.join(CONTENT_ROOT, "github-profile.jpg"), path.join(OUTPUT_ROOT, "assets", "github-profile.jpg"));
  await cp(socialImagePath, path.join(OUTPUT_ROOT, "assets", "og.png"));

  if (IS_PREVIEW) await buildSitePreview(localeBundles, sharedData);
  if (FIRMA_UV) {
    const { prepareFirma } = await import("../preview/uv.mjs");
    const draft = [];
    await buildSitePreview(localeBundles, sharedData, draft);
    await prepareFirma(draft, localeBundles, OUTPUT_ROOT, route, SITE_BASE_PATH);
  }

  for (const bundle of localeBundles) {
    const blogMasthead = await readFile(path.join(bundle.localeRoot, "blog-masthead.html"), "utf8");
    const localeOutputRoot = bundle.locale.path
      ? path.join(OUTPUT_ROOT, bundle.locale.path)
      : OUTPUT_ROOT;
    for (const page of bundle.pages) {
      const outputDirectory = page.slug
        ? path.join(localeOutputRoot, page.slug)
        : localeOutputRoot;
      await mkdir(outputDirectory, { recursive: true });
      const redirect = mergedRoutes[page.id];
      if (FIRMA_UV && !redirect && !page.firma) throw new Error(`Missing Firma page for ${page.id}`);
      const fragmentName = page.id;
      const fragment = redirect || page.firma
        ? ""
        : await readFile(path.join(bundle.localeRoot, `${fragmentName}.html`), "utf8");
      let content = redirect || page.firma
        ? ""
        : renderSharedContent(page.id, fragment, bundle.locale.code, bundle.strings, sharedData);
      if (!page.firma && page.id === "home") {
        const card = renderHomeBlogCard(
          bundle.pages, bundle.locale, bundle.strings.blogArchive, route,
        );
        content = content.replace("<!-- HOME_BLOG_FEATURED -->", card);
      }
      if (!page.firma && page.id === "research-notes") {
        const { featured, archive } = renderBlogFrontPage(
          bundle.pages, bundle.locale, bundle.strings.blogArchive, route, sharedData.weeklyResearch.articles,
        );
        content = content.replace("<!-- BLOG_FEATURED -->", featured)
          .replace("<!-- BLOG_ARCHIVE -->", archive);
      }
      if (!page.firma && (page.id === "research-notes" || page.weekStart)) {
        content = blogMasthead + "\n" + content;
      }
      await writeFile(
        path.join(outputDirectory, "index.html"),
        redirect
          ? redirectPage(page, redirect, bundle)
          : pageShell({
              page,
              content,
              coverFigure: page.weekStart ? sharedData.weeklyResearch.articles[page.coverDoi].figure : undefined,
              locale: bundle.locale,
              strings: bundle.strings,
              localeBundles,
            }),
        "utf8",
      );
      if (page.weekStart && page.slug !== `blog-${page.weekStart}`) {
        const dateSlug = `blog-${page.weekStart}`;
        if (bundle.pagesBySlug.has(dateSlug)) throw new Error(`Conflicting weekly permalink: ${dateSlug}`);
        const oldDirectory = path.join(localeOutputRoot, dateSlug);
        await mkdir(oldDirectory, { recursive: true });
        await cp(path.join(outputDirectory, "index.html"), path.join(oldDirectory, "index.html"));
      }
    }
  }

  const defaultBundle = localeBundles.find(({ locale }) => locale.isDefault);
  const oldThesesRoute = path.join(OUTPUT_ROOT, "theases");
  await mkdir(oldThesesRoute, { recursive: true });
  await writeFile(
    path.join(oldThesesRoute, "index.html"),
    redirectPage(
      { id: "theases", slug: "theases", title: "Theses", description: "Supervised theses." },
      mergedRoutes.theses,
      defaultBundle,
    ),
    "utf8",
  );

  const oldBlogRoute = path.join(OUTPUT_ROOT, "research-notes");
  await mkdir(oldBlogRoute, { recursive: true });
  await writeFile(
    path.join(oldBlogRoute, "index.html"),
    redirectPage(
      { id: "old-blog", slug: "research-notes", title: "Blog", description: "Research blog." },
      { target: "research-notes" },
      defaultBundle,
    ),
    "utf8",
  );

  const sitemap = localeBundles
    .flatMap((bundle) =>
      bundle.pages
        .filter((page) => !mergedRoutes[page.id])
        .map(
          (page) =>
            `  <url><loc>${canonicalUrl(page.slug, bundle.locale)}</loc><lastmod>${page.modified.slice(0, 10)}</lastmod></url>`,
        ),
    )
    .join("\n");
  await writeFile(
    path.join(OUTPUT_ROOT, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap}\n</urlset>\n`,
    "utf8",
  );
  await writeFile(
    path.join(OUTPUT_ROOT, "robots.txt"),
    IS_PREVIEW
      ? "User-agent: *\nDisallow: /\n"
      : `User-agent: *\nAllow: /\nSitemap: ${SITE_ORIGIN}${SITE_BASE_PATH}/sitemap.xml\n`,
    "utf8",
  );
  await writeFile(
    path.join(OUTPUT_ROOT, "404.html"),
    notFoundPage(defaultBundle.locale, defaultBundle.strings, localeBundles),
    "utf8",
  );
  const retiredBlogRedirects = localeBundles.map(({ locale, pagesById }) => {
    const pilot = pagesById.get("post-light-memory");
    const blog = pagesById.get("research-notes");
    return `Redirect 301 ${route(pilot.slug, locale)} ${route(blog.slug, locale)}`;
  }).join("\n");
  await writeFile(
    path.join(OUTPUT_ROOT, ".htaccess"),
    `Options -Indexes\nDirectoryIndex index.html\nErrorDocument 404 ${SITE_BASE_PATH}/404.html\nRedirect 301 ${SITE_BASE_PATH}/publications/ ${SITE_BASE_PATH}/research/#publications\nRedirect 301 ${SITE_BASE_PATH}/books/ ${SITE_BASE_PATH}/teaching/#books\nRedirect 301 ${SITE_BASE_PATH}/theses/ ${SITE_BASE_PATH}/teaching/#theses\nRedirect 301 ${SITE_BASE_PATH}/theases/ ${SITE_BASE_PATH}/teaching/#theses\nRedirect 301 ${SITE_BASE_PATH}/research-notes/ ${SITE_BASE_PATH}/blog/\n${retiredBlogRedirects}\n`,
    "utf8",
  );

  const pageCount = localeBundles.reduce(
    (count, bundle) => count + bundle.pages.filter((page) => !mergedRoutes[page.id]).length,
    0,
  );
  const redirectCount = localeBundles.reduce(
    (count, bundle) => count + bundle.pages.filter((page) => mergedRoutes[page.id]).length,
    2,
  );
  console.log(`Built ${pageCount} pages and ${redirectCount} redirects in ${OUTPUT_ROOT}.`);
}

await main();
