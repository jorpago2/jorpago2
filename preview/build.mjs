import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { SITE_BASE_PATH } from "../scripts/site/urls.mjs";
import { writeAssets } from "./assets.mjs";
import { blogPages } from "./blog/pages.mjs";
import { figureLayout } from "./blog/presentation.mjs";
import { buildBlogIndex } from "./blog/search.mjs";
import { legacyPages } from "./legacy/pages.mjs";
import { previewMetadata, shareCard } from "./metadata.mjs";
import { commonFields, sectionPages } from "./pages/index.mjs";
import { bibliography } from "./pages/research.mjs";
import { directory, previewUrl, sourceId } from "./routes.mjs";
import { writeFeed } from "./seo/feed.mjs";
import { localeSeo } from "./seo/index.mjs";
import { loadTemplates, readDirectory, renderPage } from "./templates.mjs";

async function writePage(folder, html) {
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "index.html"), html);
}

// Two targets share the same localized views. Only GitHub Pages includes
// earlier designs, icons and social cards. Neither target writes into content/.
export async function buildSitePreview(bundles, shared, { outputRoot, rehearsal }) {
  const root = rehearsal ? path.join(outputRoot, "assets", "firma") : path.join(outputRoot, "maqueta");
  const [templates, data, legacy] = await Promise.all([
    loadTemplates(),
    readDirectory("preview/data", ".json"),
    rehearsal ? null : readDirectory("preview/legacy", ".html"),
  ]);
  const locales = bundles.map(({ locale }) => locale);
  const papers = bibliography(shared.publications, data["publication-records"]);
  const { articles } = shared.weeklyResearch;
  const sizeFigures = figureLayout(articles, data["blog-figure-sizes"]);
  const uv = rehearsal ? await import("./uv.mjs") : null;
  const reviews = [];
  const cards = [];
  const draft = [];

  if (!rehearsal) await writeAssets(root);
  for (const bundle of bundles) {
    const { code } = bundle.locale;
    const common = commonFields(bundle, data);
    const [sections, blog] = await Promise.all([
      sectionPages(bundle, shared, data, papers, common),
      blogPages(bundle, {
        labels: data.blog[code], search: data.recursos[code], articles, sizeFigures, rehearsal, blogTitle: common.blog,
      }),
    ]);
    reviews.push(...blog.reviews);
    const views = [...sections, ...blog.pages];
    if (uv) {
      for (const view of views) uv.registerFirmaPage(bundle, view);
    }
    const seo = localeSeo({ bundle, data, shared, papers, views, rehearsal });
    await writeFeed(outputRoot, seo.blog, seo.issues);
    for (const page of views) {
      const url = previewUrl(page.path, code);
      const metadata = seo.metadata(page);
      if (rehearsal) {
        const html = renderPage(page, common, locales, templates);
        draft.push({ page: bundle.pagesById.get(sourceId(page)), url, html, seo: metadata });
      } else {
        const folder = path.join(root, directory(page.path, code));
        const card = shareCard(page, bundle, common, metadata.url, folder);
        cards.push(card);
        const head = { title: metadata.title, metadata: "\n    " + previewMetadata(card, metadata) };
        await writePage(folder, renderPage(page, common, locales, templates, head));
      }
    }
    if (legacy) {
      const selected = data.profile.selectedDois.map(papers.paper);
      for (const page of legacyPages(bundle, locales, legacy, common, shared.teaching, selected)) {
        await writePage(path.join(root, directory(page.path, code)), page.html);
      }
    }
  }

  await buildBlogIndex(reviews, root);
  if (uv) {
    await uv.prepareFirma(draft, outputRoot, SITE_BASE_PATH);
  } else {
    const { renderShareImages } = await import("./share.mjs");
    await renderShareImages(root, cards);
  }
}
