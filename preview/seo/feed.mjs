import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { escapeHtml } from "../../scripts/site/html.mjs";
import { SITE_BASE_PATH } from "../../scripts/site/urls.mjs";

export function feedLink(blog) {
  return `<link rel="alternate" type="application/rss+xml" title="${escapeHtml(blog.name)}" href="${blog.url}feed.xml">`;
}

function item({ title, url, guid, introduction, published }) {
  // RSS dates require a time and zone. Omit optional dates of unknown precision.
  const date = published && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(published)
    ? `\n      <pubDate>${new Date(published).toUTCString()}</pubDate>` : "";
  return `    <item>
      <title>${escapeHtml(title)}</title>
      <link>${escapeHtml(url)}</link>
      <guid isPermaLink="false">${escapeHtml(guid)}</guid>${date}
      <description>${escapeHtml(introduction)}</description>
    </item>`;
}

export async function writeFeed(outputRoot, blog, issues) {
  const folder = path.join(outputRoot, new URL(blog.url).pathname.slice(SITE_BASE_PATH.length + 1));
  const url = escapeHtml(blog.url);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeHtml(blog.name)}</title>
    <link>${url}</link>
    <atom:link href="${url}feed.xml" rel="self" type="application/rss+xml"/>
    <description>${escapeHtml(blog.description)}</description>
    <language>${blog.inLanguage}</language>
${issues.map(item).join("\n")}
  </channel>
</rss>
`;
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, "feed.xml"), xml);
}
