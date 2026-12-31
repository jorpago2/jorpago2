import { access, readFile } from "node:fs/promises";
import path from "node:path";

export const SITE_BASE_PATH = "/jorpago2";
export const SITE_ORIGIN = "https://www.uv.es";
export const IS_PREVIEW = process.env.SITE_PREVIEW === "true";
export const OUTPUT_ROOT = path.resolve("publish", "jorpago2");
export const localeConfig = JSON.parse(await readFile(path.resolve("content", "locales.json"), "utf8"));
export const defaultLocale = localeConfig.locales.find(
  (locale) => locale.code === localeConfig.defaultLocale,
);
export const DEFAULT_CONTENT_ROOT = path.resolve("content", "pages", defaultLocale.code);
export const pages = JSON.parse(await readFile(path.join(DEFAULT_CONTENT_ROOT, "pages.json"), "utf8"));
export const localizedPages = new Map(
  await Promise.all(
    localeConfig.locales.map(async (locale) => [
      locale.code,
      JSON.parse(
        await readFile(path.resolve("content", "pages", locale.code, "pages.json"), "utf8"),
      ),
    ]),
  ),
);
export async function exists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export function outputFileForUrl(urlPath) {
  const cleanPath = decodeURIComponent(urlPath.split(/[?#]/, 1)[0]);
  const relativePath = cleanPath.replace(new RegExp(`^${SITE_BASE_PATH}/?`), "");

  if (!relativePath) return path.join(OUTPUT_ROOT, "index.html");
  if (path.extname(relativePath)) return path.join(OUTPUT_ROOT, relativePath);
  return path.join(OUTPUT_ROOT, relativePath, "index.html");
}

export function outputFileForPage(page, locale) {
  return path.join(OUTPUT_ROOT, locale.path, page.slug, "index.html");
}
