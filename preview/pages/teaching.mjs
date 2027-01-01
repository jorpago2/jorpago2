import { escapeHtml, localized, safeExternalUrl } from "../../scripts/site/html.mjs";
import { renderCourses, renderTheses } from "../../scripts/site/teaching.mjs";

// UV identifiers stay the same when a translation or punctuation changes.
export function currentProgrammes(teaching, guide, code) {
  const groups = new Map();
  const subjects = new Set();
  for (const { code: subject, degree, title, activity } of teaching.currentCourses) {
    if (![subject, degree, guide.academicYear].every((n) => Number.isInteger(n) && n > 0)) {
      throw new Error("Missing UV course, degree or year for " + title[code]);
    }
    const key = degree + "/" + subject;
    if (subjects.has(key)) throw new Error("Duplicate UV subject " + key);
    subjects.add(key);
    if (!groups.has(degree)) groups.set(degree, []);
    const url = `${guide[code].catalogue}?idA=${subject}&idT=${degree};${guide.academicYear}`;
    const name = escapeHtml(localized(title, code, "course title"));
    const description = escapeHtml(localized(activity, code, "course activity"));
    groups.get(degree).push(`<li>
      <a href="${safeExternalUrl(url, "UV course")}">${name}</a>
      <p>${subject} · ${description}</p>
    </li>`);
  }
  return Array.from(groups, ([id, items]) => {
    const degree = localized(teaching.programmes[id], code, "programme " + id);
    return `<section class="programme">
    <h2>${escapeHtml(degree)}</h2>
    <ul>${items.join("\n")}</ul>
  </section>`;
  }).join("\n");
}

// The CV and teaching page share the same historical courses, book and theses.
export function teachingRecords(teaching, supervision, code) {
  const { book, thesisGroups } = teaching;
  // The headings identify Jorge as co-supervisor. Each line identifies the student and degree.
  const theses = Object.fromEntries(thesisGroups.map(({ id, entries }) => {
    // The classic records use the first year of the academic session. Firma lists defences.
    const students = [...(supervision[id] ?? []), ...entries].map((entry) => ({
      ...entry,
      year: supervision.defenceYears[entry.url.split("/").at(-1)] ?? entry.year,
      metadata: localized(entry.metadata, code, "thesis metadata").replace(/, (?:Codirector|Co-supervisor)$/, ""),
    })).sort((a, b) => b.year - a.year);
    return [id, renderTheses(students, code)];
  }));
  return {
    pastUV: renderCourses(teaching.uvCourses2025_26, code),
    pastUPV: renderCourses(teaching.previousCourses, code),
    bookUrl: safeExternalUrl(book.url, "teaching book"),
    bookCover: escapeHtml(book.cover),
    bookTitle: escapeHtml(book.title),
    bookAuthors: escapeHtml(book.authors[code]),
    masters: theses.masters,
    bachelors: theses.bachelors,
  };
}

export function teachingFields(teaching, guide, code) {
  return {
    ...guide[code],
    officeHoursUrl: safeExternalUrl(guide[code].officeHoursUrl, "UV office hours"),
    programmes: currentProgrammes(teaching, guide, code),
    simulators: guide.simulators.map((item) =>
      `<li><a href="${safeExternalUrl(item.url, "simulator")}">${escapeHtml(item[code])}</a></li>`
    ).join("\n"),
  };
}
