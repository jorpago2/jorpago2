import { SITE_BASE_PATH } from "../scripts/site/urls.mjs";

const folders = { es: "", en: "en/", ca: "va/" };
export const previewOrigin = "https://jorpago2.github.io";
export const previewRoot = SITE_BASE_PATH + "/maqueta/";

// Paths are independent of titles. The UV rehearsal remaps these to the
// existing localized slugs, including the original URLs of weekly editions.
export const paths = {
  firma: "firma/",
  biography: "firma/trayectoria/",
  cv: "firma/trayectoria/cv/",
  essay: "firma/trayectoria/libro/",
  research: "firma/investigacion/",
  teaching: "firma/docencia/",
  software: "firma/software/",
  contact: "firma/contacto/",
  investigar: "firma/investigar/",
  resources: "firma/recursos/",
  blog: "firma/blog/",
};

export function sourceId({ name, postId }) {
  const ids = { firma: "home", biography: "about-me", investigar: "new-students", blog: "research-notes" };
  return postId ?? ids[name] ?? name;
}

export function directory(path, code) {
  if (!Object.hasOwn(folders, code)) throw new Error("Missing preview folder for " + code);
  return path + folders[code];
}

export function previewUrl(path, code) {
  return previewRoot + directory(path, code);
}

export function languages(path, code, locales) {
  return languageLinks(code, locales, (option) => previewUrl(path, option.code));
}

// Keep the short labels on screen and announce the language in its own voice.
const languageNames = { en: "English", ca: "Valencià", es: "Español" };

export function languageLinks(code, locales, destination) {
  return locales.map((option) => {
    const current = option.code === code ? ' aria-current="page"' : "";
    const label = `${option.label} (${languageNames[option.code]})`;
    return `<a href="${destination(option)}" lang="${option.code}" hreflang="${option.code}" aria-label="${label}"${current}>${option.label}</a>`;
  }).join("");
}

export function pageLinks(code) {
  return {
    signatureUrl: previewUrl(paths.firma, code),
    aboutUrl: previewUrl(paths.biography, code),
    cvUrl: previewUrl(paths.cv, code),
    researchUrl: previewUrl(paths.research, code),
    teachingUrl: previewUrl(paths.teaching, code),
    softwareUrl: previewUrl(paths.software, code),
    contactUrl: previewUrl(paths.contact, code),
    blogUrl: previewUrl(paths.blog, code),
    adviceUrl: previewUrl(paths.investigar, code),
    resourcesUrl: previewUrl(paths.resources, code),
    essayUrl: previewUrl(paths.essay, code),
  };
}
