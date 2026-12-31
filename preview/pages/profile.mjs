import { readFile } from "node:fs/promises";
import path from "node:path";
import { escapeHtml, safeExternalUrl } from "../../scripts/site/html.mjs";
import { renderCourses } from "../../scripts/site/teaching.mjs";
import { attribute, readMarkup, required } from "../markup.mjs";

export async function cvFields(localeRoot, teaching, publications, code) {
  const { root, outer } = readMarkup(await readFile(path.join(localeRoot, "about-me.html"), "utf8"));
  const history = required(root, "section", "about-trajectory");
  const journals = publications.map(({ year, entries }) =>
    `<section lang="en"><h3>${year}</h3><ul>${entries.map((entry) => `<li>${entry}</li>`).join("\n")}</ul></section>`
  );
  return {
    academicHistory: outer(history),
    current: renderCourses(teaching.currentCourses, code, teaching.programmes),
    journals: journals.join("\n"),
  };
}

export async function contactFields(localeRoot) {
  const { root, inner } = readMarkup(await readFile(path.join(localeRoot, "contact.html"), "utf8"));
  const button = required(root, "button", "copy-email");
  const address = required(root, "address", "contact-email");
  const map = required(root, "a", "contact-map");
  const topics = required(root, "ul", "contact-topics");
  const local = attribute(button, "data-email-local");
  const domain = attribute(button, "data-email-domain");
  if (!local || !domain) throw new Error("Incomplete email in " + localeRoot);
  return {
    emailLocal: escapeHtml(local),
    emailDomain: escapeHtml(domain),
    emailFallback: inner(address),
    mapUrl: safeExternalUrl(attribute(map, "href"), "ETSE location"),
    proposedTopics: inner(topics).trim(),
  };
}
