import path from "node:path";
import { writeAssets } from "./assets.mjs";
import { sourceId } from "./routes.mjs";

// Only the Firma version for UV and its local rehearsal use this module.
const bookSlugs = { es: "libro", ca: "llibre", en: "book" };

export function registerFirmaPage(bundle, entry) {
  const { locale, pages, pagesById, pagesBySlug } = bundle;
  const id = sourceId(entry);
  let page = pagesById.get(id);
  if (!page) {
    const parent = pagesById.get("about-me").slug;
    const slug = { cv: parent + "/cv", essay: parent + "/" + bookSlugs[locale.code], software: "software" }[id];
    if (!slug || pagesBySlug.has(slug)) throw new Error(`Invalid or duplicate Firma route: ${entry.path}`);
    page = { id, slug, title: entry.title };
    pages.push(page);
    pagesById.set(id, page);
    pagesBySlug.set(slug, page);
  }
}

export async function prepareFirma(entries, root, basePath) {
  // Resolve all locales before rewriting hreflang, including custom weekly slugs.
  const destinations = new Map(entries.map(({ url, seo }) => [url, new URL(seo.url).pathname]));

  // The two frost textures are referenced from escarcha.css, outside the HTML scan.
  const assets = new Set(["fields.js", "firma.svg", "not-found.css", "escarcha.svg", "rime.svg"]);
  const prefix = basePath + "/";
  for (const { page, html, url, seo, sharing } of entries) {
    const resolved = html.replace(/(href|src)="([^"#?]+)([^"]*)"/g, (original, attr, src, suffix) => {
      if (!src.startsWith(prefix + "maqueta/")) return original;
      let target = destinations.get(src);
      if (!target) {
        const name = src.slice((prefix + "maqueta/").length);
        if (!/^(?:fonts\/newsreader\/|fonts\/)?[\w.-]+\.(?:css|js|jpg|svg|woff2)$/.test(name)) {
          throw new Error(`Unmapped link from ${url} to ${src}`);
        }
        assets.add(name);
        target = prefix + "assets/firma/" + name;
      }
      return `${attr}="${target}${suffix}"`;
    });
    const body = resolved.indexOf("<body");
    const styles = resolved.slice(0, body).match(/<(?:link|meta name="theme-color")[^>]*>|<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g);
    if (body < 0 || !styles?.length || page.firma) throw new Error(`Invalid Firma layout for ${url}`);
    if (page.id === "research-notes") {
      styles.push(`<script defer src="${prefix}assets/firma/sections.js"></script>`);
    }
    page.modified = seo.modified;
    page.firma = { assets: styles.join("\n  "), body: resolved.slice(body), seo, sharing };
  }

  const destination = path.join(root, "assets", "firma");
  await writeAssets(destination, [...assets, "fonts/LICENSE", "fonts/newsreader/LICENSE"]);
}
