import { readFile } from "node:fs/promises";
import path from "node:path";
import { renderBlogFrontPage, weeklyPosts } from "../../scripts/blog-archive.mjs";
import { escapeHtml } from "../../scripts/site/html.mjs";
import { route } from "../../scripts/site/urls.mjs";
import { paths, previewUrl } from "../routes.mjs";
import { editionContent, featuredCard } from "./presentation.mjs";
import { blogReviews } from "./search.mjs";

function archiveByMonth(posts, code, editionUrl, rehearsal) {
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
    const anchor = rehearsal ? ` id="archive-${key}"` : "";
    return `<details${anchor}${index === 0 ? " open" : ""}><summary><span>${label}</span></summary><ul>${links.join("")}</ul></details>`;
  }).join("\n");
}

// A section through a sheaf of paper, one leaf per edition up to the last year.
function leaves(count) {
  const leaves = Math.min(count, 52);
  return Array.from({ length: leaves }, (_, i) => {
    const t = (i + 1) / leaves;
    const rise = 238 * t ** 1.65;
    const x = 756 - 88 * t ** 3;
    const points = [279 - rise * .04, x, 279 - rise].map((n) => n.toFixed(2));
    return `<path d="M0 279 C380 279 434 ${points.join(" ")}" />`;
  }).join("");
}

// Consume the published posts and the shared archive's credited card, read-only.
export async function blogPages(bundle, { labels, search, articles, sizeFigures, rehearsal, blogTitle }) {
  const { locale, localeRoot, pages, strings } = bundle;
  const { code } = locale;
  const posts = weeklyPosts(pages);
  const [latest, ...older] = posts;
  const editionPath = (post) => paths.blog + post.weekStart + "/";
  const editionUrl = (post) => previewUrl(editionPath(post), code);
  const adjacent = (item, label) => item
    ? `<a href="${editionUrl(item)}" title="${escapeHtml(item.title)}">${label}</a>` : "";
  const { featured } = renderBlogFrontPage(
    posts.slice(0, 1), locale, strings.blogArchive, () => editionUrl(latest), articles,
  );
  const editions = await Promise.all(posts.map(async (post, i) => {
    const fragment = await readFile(path.join(localeRoot, post.id + ".html"), "utf8");
    const content = editionContent(fragment, previewUrl(paths.blog, code), blogTitle, post.title);
    return {
      name: "edition", postId: post.id, path: editionPath(post), title: post.title,
      fields: {
        source: labels.source,
        edition: sizeFigures(content),
        previous: adjacent(posts[i + 1], labels.previous),
        next: adjacent(posts[i - 1], labels.next),
      },
    };
  }));
  const reviews = editions.flatMap(({ fields }, i) => {
    const post = posts[i];
    const url = rehearsal ? route(post.slug, locale) : editionUrl(post);
    return blogReviews(fields.edition, url, code, post.weekStart);
  });
  const archive = {
    name: "blog", path: paths.blog, title: blogTitle,
    fields: {
      ...labels,
      leaves: leaves(posts.length),
      featured: sizeFigures(featuredCard(featured, strings.blogArchive.latest)),
      findReviews: labels.findReviews.replace("{count}", reviews.length),
      clearSearch: search.clearSearch,
      showResults: search.showResults,
      noMatches: search.noMatches,
      archive: archiveByMonth(older, code, editionUrl, rehearsal),
    },
  };
  return { pages: [archive, ...editions], reviews };
}
