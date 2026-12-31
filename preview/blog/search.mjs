import path from "node:path";
import * as pagefind from "pagefind";
import { attribute, elements, readMarkup, required, wrap } from "../markup.mjs";

// Each result links to a single review, never to the entire edition.
export function blogReviews(html, url, code, week) {
  const { root, outer, inner } = readMarkup(html);
  return elements(root, "article", "weekly-review").map((article) => {
    const id = attribute(article, "id");
    if (!/^review-\d+$/.test(id)) throw new Error("Missing review anchor at " + url);
    const title = required(article, "h2", "weekly-review-title");
    const category = required(article, "p", "weekly-review-category");
    const body = outer(article)
      .replace(outer(title), () => wrap(title, inner(title), {
        attributes: { "data-pagefind-meta": "title", "data-pagefind-weight": "6" },
      }))
      .replace(outer(category), () => wrap(category, inner(category), { attributes: { "data-pagefind-meta": "category" } }));
    return {
      url: url + "#" + id,
      content: `<html lang="${code}"><head><meta data-pagefind-meta="week[content]" content="${week}"></head>
        <body>${body}</body></html>`,
    };
  });
}

export async function buildBlogIndex(reviews, directory) {
  if (!reviews.length) return;
  try {
    const { index, errors } = await pagefind.createIndex({
      excludeSelectors: ["figure", ".further-reading"],
      // Bound the number of requests when checking common terms in a whole language.
      maxFragments: 6,
    });
    if (!index) throw new Error(errors.join("\n"));
    for (const review of reviews) {
      const { file, errors } = await index.addHTMLFile(review);
      if (!file?.meta.title || !file.meta.category || !file.meta.week) {
        throw new Error(`Missing search data for ${review.url}. ${errors.join("\n")}`);
      }
    }
    const written = await index.writeFiles({ outputPath: path.join(directory, "pagefind") });
    if (written.errors.length) throw new Error(written.errors.join("\n"));
  } finally {
    await pagefind.close();
  }
}
