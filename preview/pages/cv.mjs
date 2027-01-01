import { readFile } from "node:fs/promises";
import path from "node:path";
import { escapeHtml, localized, safeExternalUrl } from "../../scripts/site/html.mjs";
import { renderCourses } from "../../scripts/site/teaching.mjs";
import { readMarkup, required } from "../markup.mjs";

function recordTitle({ title, lang, url, doi }, code) {
  const text = escapeHtml(localized(title, code, "CV title"));
  const language = lang ? ` lang="${escapeHtml(lang)}"` : "";
  const href = doi ? "https://doi.org/" + doi : url;
  if (href) return `<a${language} href="${safeExternalUrl(href, "CV record")}">${text}</a>`;
  return lang ? `<span${language}>${text}</span>` : text;
}

function datedRecords(records, code) {
  return records.map((record) => {
    const detail = record.detail ? `<p>${escapeHtml(localized(record.detail, code, "CV details"))}</p>` : "";
    return `<li><span>${escapeHtml(record.year)}</span><div>${recordTitle(record, code)}${detail}</div></li>`;
  }).join("\n");
}

function contributions(records) {
  return records.map((record) => {
    const title = recordTitle({ lang: "en", ...record });
    const authors = record.authors ? `<p>${escapeHtml(record.authors)}</p>` : "";
    return `<li><strong>${title}</strong>${authors}<p>${escapeHtml(record.venue)}&nbsp;·&nbsp;${record.year}</p></li>`;
  }).join("\n");
}

// Group by the year of the meeting, even if the proceedings came out later.
function conferenceYears(records, labels) {
  const years = Object.groupBy(records, (item) => item.year);
  return Object.keys(years).sort((a, b) => b - a).map((year, index) => {
    const count = years[year].length;
    const unit = count === 1 ? labels.contribution : labels.contributions;
    return `<details${index === 0 ? " open" : ""}>
      <summary>${escapeHtml(year)} <span>${count} ${unit}</span></summary>
      <ul>${contributions(years[year])}</ul>
    </details>`;
  }).join("\n");
}

export async function cvFields(localeRoot, teaching, publications, cv, conferences, code) {
  const { root, outer } = readMarkup(await readFile(path.join(localeRoot, "about-me.html"), "utf8"));
  const history = required(root, "section", "about-trajectory");
  const journals = publications.map(({ year, start, entries }) =>
    `<section lang="en"><h3>${year}</h3>
      <ol reversed start="${start}">${entries.map((entry) => `<li>${entry}</li>`).join("\n")}</ol>
    </section>`
  );
  const labels = Object.fromEntries(Object.entries(cv.labels[code]).map(([key, text]) => [key, escapeHtml(text)]));
  return {
    ...labels,
    academicHistory: outer(history),
    credentials: datedRecords(cv.credentials, code),
    otherAwards: datedRecords(cv.otherAwards, code),
    grants: datedRecords(cv.grants, code),
    groups: datedRecords(cv.groups, code),
    led: datedRecords(cv.led, code),
    team: datedRecords(cv.team, code),
    patents: datedRecords(cv.patents, code),
    current: renderCourses(teaching.currentCourses, code, teaching.programmes),
    innovation: datedRecords(cv.innovation, code),
    reviews: datedRecords(cv.reviews, code),
    journals: journals.join("\n"),
    conferenceYears: conferenceYears(conferences.research, labels),
    workshops: contributions(conferences.workshops),
    educationEvents: contributions(conferences.education),
  };
}
