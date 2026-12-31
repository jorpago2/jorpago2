import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { route, SITE_BASE_PATH } from "../scripts/site/urls.mjs";
import { writeAssets } from "./assets.mjs";
import { blogPages } from "./blog/pages.mjs";
import { figureLayout } from "./blog/presentation.mjs";
import { buildBlogIndex } from "./blog/search.mjs";
import { legacyPages } from "./legacy/pages.mjs";
import { previewMetadata, shareCard } from "./metadata.mjs";
import { commonFields, sectionPages } from "./pages/index.mjs";
import { bibliography } from "./pages/research.mjs";
import { directory, previewUrl } from "./routes.mjs";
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
  const papers = bibliography(shared.publications);
  const { articles } = shared.weeklyResearch;
  const sizeFigures = figureLayout(articles, data["blog-figure-sizes"]);
  const descriptions = data["uv-descriptions"];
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
    for (const page of [...sections, ...blog.pages]) {
      const url = previewUrl(page.path, code);
      if (rehearsal) {
        const html = renderPage(page, common, locales, templates);
        draft.push({ name: page.name, postId: page.postId, code, url, title: page.title, html });
      } else {
        const folder = path.join(root, directory(page.path, code));
        const card = shareCard(page, bundle, common, descriptions[code], url, folder);
        cards.push(card);
        const metadata = "\n    " + previewMetadata(card);
        await writePage(folder, renderPage(page, common, locales, templates, metadata));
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
  if (rehearsal) {
    const { prepareFirma } = await import("./uv.mjs");
    await prepareFirma(draft, bundles, outputRoot, route, SITE_BASE_PATH, descriptions);
  } else {
    const { renderShareImages } = await import("./share.mjs");
    await renderShareImages(root, cards);
  }
}
