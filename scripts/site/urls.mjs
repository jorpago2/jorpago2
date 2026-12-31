export const SITE_BASE_PATH = "/jorpago2";
export const SITE_ORIGIN = "https://www.uv.es";

export const profiles = {
  orcid: "https://orcid.org/0000-0003-4610-3411",
  scholar: "https://scholar.google.es/citations?user=5kYBpXIAAAAJ&hl=en",
  linkedin: "https://www.linkedin.com/in/jorgeparragomez/",
  researchGate: "https://www.researchgate.net/profile/Jorge-Parra-11",
  x: "https://x.com/jorpargo_",
  uv: "https://www.uv.es/uvweb/universidad/es/ficha-persona-1285950309813.html?p2=jorpago2",
};

export function route(slug = "", locale) {
  const localePath = locale.path ? `${SITE_BASE_PATH}/${locale.path}` : SITE_BASE_PATH;
  return slug ? `${localePath}/${slug}/` : `${localePath}/`;
}

export function canonicalUrl(slug = "", locale) {
  return `${SITE_ORIGIN}${route(slug, locale)}`;
}
