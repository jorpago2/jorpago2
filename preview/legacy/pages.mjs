import { canonicalUrl } from "../../scripts/site/urls.mjs";
import { escapeHtml } from "../../scripts/site/html.mjs";
import { courseDetails } from "../../scripts/site/teaching.mjs";
import { weeklyPosts } from "../../scripts/blog-archive.mjs";
import { languages, previewUrl } from "../routes.mjs";
import { render } from "../templates.mjs";

// Earlier proposals are retained for the comparison page only.
const layouts = [
  { name: "cover", path: "" },
  { name: "luz", path: "luz/" },
  { name: "indice", path: "indice/" },
  { name: "prisma", path: "prisma/" },
  { name: "poster", path: "v6/", template: "profile", themeColor: "#faf9f5" },
  { name: "classic", path: "v5/", template: "profile", themeColor: "#0c253e" },
];

function previewPublication({ url, title, journal, year }) {
  return `<li>
    <a class="paper" href="${url}" target="_blank" rel="noopener noreferrer">
      <span>${title}</span><svg aria-hidden="true"><use href="#out"/></svg>
    </a>
    <p class="journal"><em>${journal}</em> · ${year}</p>
  </li>`;
}

export function legacyPages(bundle, locales, templates, common, teaching, selectedPapers) {
  const { pages, pagesById, locale, strings } = bundle;
  const { code } = locale;
  const url = (id) => canonicalUrl(pagesById.get(id).slug, locale);
  const [latest] = weeklyPosts(pages);
  const dates = new Intl.DateTimeFormat(code, { dateStyle: "long", timeZone: "UTC" });
  const fields = {
    ...common,
    skipLink: strings.skipLink,
    menu: strings.menu,
    researchField: escapeHtml(strings.person.knowsAbout[0]),
    department: strings.footerInstitution.split(",")[0],
    aboutUrl: url("about-me"),
    researchUrl: url("research"),
    teachingUrl: url("teaching"),
    resourcesUrl: url("resources"),
    blogUrl: url("research-notes"),
    contactUrl: url("contact"),
    studentsUrl: url("new-students"),
    phdUrl: url("faq"),
    selectedPapers: selectedPapers.map(previewPublication).join("\n"),
    courses: teaching.currentCourses.map((course) =>
      `<details><summary>${escapeHtml(course.title[code])}<svg aria-hidden="true"><use href="#plus"/></svg></summary>
        <p>${escapeHtml(courseDetails(course, code, teaching.programmes))}</p></details>`,
    ).join("\n"),
    recent: latest ? `<article>
      <time datetime="${latest.weekStart}">${dates.formatRange(new Date(latest.weekStart), new Date(Date.parse(latest.weekEnd) - 86400000))}</time>
      <h3><a href="${url(latest.id)}">${escapeHtml(latest.title)}</a></h3>
    </article>` : "",
  };
  return layouts.map(({ name, path, template, themeColor }) => {
    const source = templates[template ?? name].replace(/<template data-layout="(\w+)">([\s\S]*?)<\/template>/g,
      (_, layout, text) => layout === name ? text : "");
    const html = render(source, {
      ...fields, themeColor, home: previewUrl(path, code), languages: languages(path, code, locales),
    }, name);
    return { path, html };
  });
}
