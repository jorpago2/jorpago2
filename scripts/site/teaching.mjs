import { escapeHtml, localized, requiredArray, safeExternalUrl } from "./html.mjs";

// The older course lists store the complete line. Active subjects share a programme by UV degree code.
export function courseDetails(course, locale, programmes) {
  if (course.details) return localized(course.details, locale, "course details");
  const activity = localized(course.activity, locale, "course activity");
  const degree = localized(programmes[course.degree], locale, "programme " + course.degree);
  return activity + ", " + degree;
}

export function renderCourses(courses, localeCode, programmes) {
  return requiredArray(courses, "courses")
    .map(
      (course) =>
        `    <li><strong>${escapeHtml(localized(course.title, localeCode, "course title"))}</strong><span>${escapeHtml(courseDetails(course, localeCode, programmes))}</span></li>`,
    )
    .join("\n");
}

export function renderTheses(entries, localeCode) {
  return requiredArray(entries, "theses")
    .map((entry) => {
      if (!Number.isInteger(entry.year) || typeof entry.titleHtml !== "string") {
        throw new Error("Invalid thesis entry.");
      }
      return `      <li><span class="supervision-year">${entry.year}</span><div><strong><a href="${safeExternalUrl(entry.url, "thesis")}">${entry.titleHtml}</a></strong><p>${escapeHtml(localized(entry.metadata, localeCode, "thesis metadata"))}</p></div></li>`;
    })
    .join("\n");
}
