import { conciseDescription, escapeHtml } from "../scripts/site/html.mjs";
import { SITE_BASE_PATH } from "../scripts/site/urls.mjs";
import { sourceId } from "./routes.mjs";

export function previewMetadata({ url, code, name, title, description }) {
  const image = url + "social.jpg";
  const label = escapeHtml(title + (name === "firma" ? " | Universitat de València" : " | Jorge Parra Gómez"));
  const summary = escapeHtml(conciseDescription(description));
  const locale = { es: "es_ES", en: "en_GB", ca: "ca_ES" }[code];
  return `<link rel="icon" href="${SITE_BASE_PATH}/maqueta/firma-32.png" sizes="32x32" type="image/png">
    <link rel="icon" href="${SITE_BASE_PATH}/maqueta/firma.svg" sizes="any" type="image/svg+xml">
    <link rel="apple-touch-icon" href="${SITE_BASE_PATH}/maqueta/firma-180.png" sizes="180x180">
    <meta name="description" content="${summary}">
    <meta property="og:type" content="${name === "edition" ? "article" : "website"}">
    <meta property="og:locale" content="${locale}">
    <meta property="og:site_name" content="Jorge Parra Gómez">
    <meta property="og:title" content="${label}">
    <meta property="og:description" content="${summary}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:image:alt" content="${label}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${label}">
    <meta name="twitter:description" content="${summary}">
    <meta name="twitter:image" content="${image}">
    <meta name="twitter:image:alt" content="${label}">`;
}

export function shareCard(page, { locale: { code }, pagesById }, common, descriptions, url, folder) {
  const id = sourceId(page);
  const source = pagesById.get(id);
  const description = page.name === "blog" ? common.credit : descriptions[id] ?? source?.description;
  if (!description) throw new Error(`Missing description for ${code}.${id}`);
  return {
    folder, code, name: page.name, url: "https://jorpago2.github.io" + url,
    title: page.title, description, blog: common.blog,
    date: page.postId
      ? new Intl.DateTimeFormat(code, { dateStyle: "long", timeZone: "UTC" }).format(new Date(source.weekStart))
      : "",
  };
}
