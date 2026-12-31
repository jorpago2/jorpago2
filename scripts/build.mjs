import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { renderBlogFrontPage, renderHomeBlogCard, weeklyPosts } from "./blog-archive.mjs";
import { SITE_BASE_PATH, SITE_ORIGIN, canonicalUrl, profiles, route } from "./site/urls.mjs";
import { conciseDescription, escapeHtml, externalLinksInNewTab, localized, requiredArray, safeExternalUrl } from "./site/html.mjs";
import { renderCourses, renderTheses } from "./site/teaching.mjs";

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
    sameAs: Object.values(profiles),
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
      ["{{CURRENT_COURSES}}", renderCourses(sharedData.teaching.currentCourses, localeCode, sharedData.teaching.programmes)],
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

  // The weekly and ordinary UV builds do not load Firma, Pagefind or Playwright.
  if (IS_PREVIEW || FIRMA_UV) {
    const { buildSitePreview } = await import("../preview/build.mjs");
    await buildSitePreview(localeBundles, sharedData, { outputRoot: OUTPUT_ROOT, rehearsal: FIRMA_UV });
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
