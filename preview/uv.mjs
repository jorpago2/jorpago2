import { cp, mkdir, readFile } from "node:fs/promises";
import path from "node:path";

// The ordinary UV build and GitHub Pages never import this module.
const ids = {
  firma: "home", biography: "about-me", investigar: "new-students", blog: "research-notes",
};
const bookSlugs = { es: "libro", ca: "llibre", en: "book" };

function register(bundle, entry, descriptions) {
  const { locale, pages, pagesById, pagesBySlug } = bundle;
  const id = entry.postId ?? ids[entry.name] ?? entry.name;
  let page = pagesById.get(id);
  if (!page) {
    const parent = pagesById.get("about-me").slug;
    const slug = { cv: parent + "/cv", essay: parent + "/" + bookSlugs[locale.code], software: "software" }[id];
    if (!slug || pagesBySlug.has(slug)) throw new Error(`Invalid or duplicate Firma route: ${entry.url}`);
    page = { id, slug, modified: "2026-12-31" };
    pages.push(page);
    pagesById.set(id, page);
    pagesBySlug.set(slug, page);
  }
  if (descriptions[id]) {
    page.title = entry.title;
    page.seoTitle = entry.title + " | Jorge Parra Gómez";
    page.description = descriptions[id];
  }
  return page;
}

export async function prepareFirma(entries, bundles, root, route, basePath) {
  const descriptions = JSON.parse(await readFile("preview/uv-descriptions.json", "utf8"));
  const destinations = new Map();
  // Resolve all locales before rewriting hreflang, including custom weekly slugs.
  for (const entry of entries) {
    const bundle = bundles.find(({ locale }) => locale.code === entry.code);
    const page = register(bundle, entry, descriptions[entry.code]);
    entry.page = page;
    destinations.set(entry.url, route(page.slug, bundle.locale));
  }

  const assets = new Set(["fields.js"]); // imported by software.js
  const prefix = basePath + "/";
  for (const { page, html, url } of entries) {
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
    page.firma = { assets: styles.join("\n  "), body: resolved.slice(body) };
  }

  const destination = path.join(root, "assets", "firma");
  await mkdir(destination, { recursive: true });
  for (const file of [...assets, "fonts/LICENSE", "fonts/newsreader/LICENSE"]) {
    await cp(path.join("preview/maqueta", file), path.join(destination, file));
  }
}
