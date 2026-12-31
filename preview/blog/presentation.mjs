import { escapeHtml, externalLinksInNewTab } from "../../scripts/site/html.mjs";
import { attribute, elements, hasClass, readMarkup, required, wrap } from "../markup.mjs";

// The dimensions belong to the displayed URL. The importer may choose another
// image for social media. Unmeasured figures use the existing CSS fallback.
export function figureLayout(articles, archiveSizes) {
  const sizes = new Map(Object.entries(archiveSizes));
  for (const { figure } of Object.values(articles)) {
    if (figure?.width && figure.height) sizes.set(figure.url, [figure.width, figure.height]);
  }
  return (html) => {
    const { root, inner, replace } = readMarkup(html);
    const edits = [];
    for (const figure of elements(root, "figure")) {
      const [image] = elements(figure, "img");
      const [width, height] = sizes.get(attribute(image, "src")) ?? [];
      if (![width, height].every((n) => Number.isInteger(n) && n > 0)) continue;
      const style = `--figure-width: ${width}px; --figure-ratio: ${width} / ${height}`;
      const existing = attribute(figure, "style");
      edits.push([figure, wrap(figure, inner(figure), { attributes: { style: existing ? existing + "; " + style : style } })]);
    }
    return replace(edits);
  };
}

export function featuredCard(featured, label) {
  if (!featured) return "";
  const { root, inner, outer, replace } = readMarkup(featured);
  const title = required(root, "h3");
  const [figure] = elements(root, "figure");
  const copy = required(root, "div", "blog-card-copy");
  const date = required(copy, "time");
  const heading = required(copy, "h4");
  const edited = inner(copy)
    .replace(outer(date), () => `<strong id="blog-latest">${escapeHtml(label)}</strong> ${outer(date)}`)
    .replace(outer(heading), () => wrap(heading, inner(heading), { tag: "h2" }));
  const changes = [[title, ""], [copy, wrap(copy, edited) + (figure ? outer(figure) : "")]];
  if (figure) changes.push([figure, ""]);
  return externalLinksInNewTab(replace(changes));
}

function editionHeadings(fragment, blogUrl, blogTitle) {
  const { root, inner, replace } = readMarkup(fragment);
  const back = required(root, "p", "blog-back");
  const title = required(root, "h2", "weekly-issue-title");
  const edits = [
    [back, wrap(back, `<a href="${blogUrl}">${blogTitle}</a>`)],
    [title, wrap(title, inner(title), { tag: "h1" })],
  ];
  for (const heading of elements(root, "h3")) {
    edits.push([heading, wrap(heading, inner(heading), { tag: "h2" })]);
  }
  for (const aside of elements(root, "aside", "further-reading")) {
    edits.push([aside, wrap(aside, inner(aside), { attributes: { role: "note" } })]);
  }
  return replace(edits);
}

// Keep the sources beside the text on desktop and below it on mobile.
// Group actual paragraph elements, independently of attribute order or whitespace.
export function editionContent(fragment, blogUrl, blogTitle, title) {
  const { root, outer, inner, replace } = readMarkup(editionHeadings(fragment, blogUrl, blogTitle));
  const jumps = [];
  const edits = [];
  for (const article of elements(root, "article", "weekly-review")) {
    const category = required(article, "p", "weekly-review-category");
    const reference = required(article, "p", "weekly-reference");
    const id = "review-" + (jumps.length + 1);
    jumps.push(`<a href="#${id}">${inner(category)}</a>`);

    const nodes = article.childNodes;
    const start = nodes.indexOf(reference);
    if (start < 0) throw new Error(`Expected a reference paragraph in ${title}, ${id}`);
    const end = nodes.findIndex((node, i) => i > start && hasClass(node, "institutions"));
    const split = end < 0 ? start + 1 : end + 1;
    const heading = nodes.slice(0, start).map(outer).join("").trimStart();
    const sources = nodes.slice(start, split).map(outer).join("");
    const copy = nodes.slice(split).map(outer).join("");
    const content = `${heading}<div class="review-copy">${copy}</div><div class="sources">${sources}</div>`;
    edits.push([article, wrap(article, content, { attributes: { id, tabindex: "-1" } })]);
  }
  if (jumps.length) {
    const lead = required(root, "p", "weekly-lead");
    const nav = `<nav class="reviews" aria-label="${escapeHtml(title)}">${jumps.join("")}</nav>`;
    edits.push([lead, outer(lead) + nav]);
  }
  return externalLinksInNewTab(replace(edits));
}
