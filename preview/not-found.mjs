import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { escapeHtml } from "../scripts/site/html.mjs";
import { SITE_BASE_PATH } from "../scripts/site/urls.mjs";
import { icons } from "./metadata.mjs";
import { directory, languageLinks, paths } from "./routes.mjs";
import { render } from "./templates.mjs";

// Error documents also load at arbitrary nested addresses. Use absolute paths,
// keep the failed address in the browser and never redirect to a successful page.
export async function writeNotFound(bundles, outputRoot, rehearsal) {
  const source = await readFile("preview/templates/not-found.html", "utf8");
  const assets = rehearsal ? "assets/firma" : "maqueta";
  const root = SITE_BASE_PATH + "/";
  const targets = bundles.map(({ locale, strings }) => {
    const folder = rehearsal
      ? (locale.path ? locale.path + "/" : "")
      : "maqueta/" + directory(paths.firma, locale.code);
    return { ...locale, strings, folder, home: root + folder };
  });
  for (const { code, folder, strings, home } of targets) {
    const languages = languageLinks(code, targets, (item) => item.home + "404.html");
    const html = render(source, {
      lang: code, languages, home, icons: icons(assets), assets: root + assets,
      skipLink: escapeHtml(strings.skipLink), languageNavigation: escapeHtml(strings.languageNavigation),
      title: escapeHtml(strings.notFound.title), action: escapeHtml(strings.notFound.action),
    }, "404");
    await mkdir(path.join(outputRoot, folder), { recursive: true });
    await writeFile(path.join(outputRoot, folder, "404.html"), html);
    if (!rehearsal && code === "es") await writeFile(path.join(outputRoot, "404.html"), html);
  }
}
