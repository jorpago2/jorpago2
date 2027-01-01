import { escapeHtml } from "../scripts/site/html.mjs";
import { SITE_BASE_PATH } from "../scripts/site/urls.mjs";

export function previewMetadata({ code, name }, { url, title, description, head }) {
  const image = url + "social.jpg";
  const label = escapeHtml(title);
  const summary = escapeHtml(description);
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
    <meta name="twitter:image:alt" content="${label}">
    ${head}`;
}

export function shareCard(page, { locale: { code }, pagesById }, common, url, folder) {
  const source = pagesById.get(page.postId);
  return {
    folder, code, url, name: page.name, title: page.title, blog: common.blog,
    date: page.postId
      ? new Intl.DateTimeFormat(code, { dateStyle: "long", timeZone: "UTC" }).format(new Date(source.weekStart))
      : "",
  };
}
