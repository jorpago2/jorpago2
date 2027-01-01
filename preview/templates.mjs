import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { escapeHtml } from "../scripts/site/html.mjs";
import { IS_PREVIEW } from "../scripts/site/target.mjs";
import { languages, previewRoot } from "./routes.mjs";

export async function readDirectory(directory, extension) {
  const files = (await readdir(directory)).filter((file) => file.endsWith(extension));
  const entries = await Promise.all(files.map(async (file) => {
    const source = await readFile(path.join(directory, file), "utf8");
    return [path.basename(file, extension), extension === ".json" ? JSON.parse(source) : source];
  }));
  return Object.fromEntries(entries);
}

export async function loadTemplates() {
  const [document, pages, components] = await Promise.all([
    readFile("preview/templates/document.html", "utf8"),
    readDirectory("preview/templates/pages", ".html"),
    readDirectory("preview/templates/components", ".html"),
  ]);
  return { document, pages, components };
}

// Templates are local and trusted. Escape user-visible data where it enters
// the view model. Never interpret placeholders in an inserted article.
export function render(template, fields, name) {
  if (!template) throw new Error("Missing preview template " + name);
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (typeof fields[key] !== "string") throw new Error(`Missing preview value ${name}.${key}`);
    return fields[key];
  });
}

const academic = new Set(["biography", "research", "teaching", "software", "investigar"]);
const style = (file) => `<link rel="stylesheet" href="${previewRoot}${file}">`;
const script = (file, type = "defer") => `<script ${type} src="${previewRoot}${file}"></script>`;
const join = (tags) => tags.join("\n    ");

function pageHead(name, components) {
  const sectionLinks = script("sections.js?v=3");
  const optics = style("optics.css?v=5");
  const panes = style("panes.css?v=1");
  if (name === "firma") {
    return {
      visualAssets: join([optics, panes, sectionLinks]),
      pageAssets: join([style("firma.css?v=19"), script("prisma.js?v=4")]),
      bodyAttributes: "",
    };
  }
  if (name === "cv") {
    return { visualAssets: "", pageAssets: style("cv.css?v=4"), bodyAttributes: ' id="top" class="frosted"' };
  }
  if (academic.has(name)) {
    const visual = name === "software" ? [script("software.js", 'type="module"')] : [optics, script("prisma.js?v=4")];
    return {
      visualAssets: join([...visual, panes, sectionLinks]),
      pageAssets: join([style("academic.css?v=9"), style(name + ".css?v=" + (name === "research" ? 13 : 12))]),
      bodyAttributes: ' id="top" class="academic"',
    };
  }
  const assets = {
    contact: [style("contact.css?v=9"), script("contact.js?v=5"), script("sections.js")],
    resources: [style("search.css"), style("recursos.css?v=4"), sectionLinks, script("recursos.js")],
    essay: [style("libro.css?v=5")],
    blog: [
      style("blog.css?v=7"), style("search.css"), ...(IS_PREVIEW ? [style("escarcha.css?v=4")] : []),
      script("blog-search.js", 'type="module"'), script("blog.js?v=3"),
    ],
    edition: [style("blog.css?v=7"), script("sections.js?v=4"), components["edition-motion"].trim(), script("blog.js?v=3")],
  };
  const body = {
    contact: ' class="frosted"',
    blog: ' class="blog frosted"',
    edition: ' class="edition frosted"',
  };
  return {
    visualAssets: "",
    pageAssets: join([style("academic.css?v=7"), ...assets[name]]),
    bodyAttributes: body[name] ?? ' id="top" class="frosted"',
  };
}

function backLink(name, fields) {
  const arrow = '<span aria-hidden="true">←</span>';
  if (name === "cv") return `<a href="${fields.aboutUrl}">${arrow} ${fields.bio}</a>`;
  const text = academic.has(name)
    ? `<bdi class="profile-name" data-headline="${name}">Jorge Parra Gómez</bdi>`
    : "Jorge Parra Gómez";
  return `<a class="home" href="${fields.signatureUrl}">${arrow} ${text}</a>`;
}

function siblings(name, fields) {
  const about = `<a href="${fields.aboutUrl}">${fields.bio}</a>`;
  const teaching = `<a href="${fields.teachingUrl}">${fields.teaching}</a>`;
  const research = `<a href="${fields.researchUrl}">${fields.research}</a>`;
  if (name === "research") return join([about, teaching]);
  if (name === "teaching") return join([research, about]);
  return join([teaching, research]);
}

export function renderPage(page, common, locales, templates, head = {}) {
  const { name } = page;
  const { lang } = common;
  const { components, document, pages } = templates;
  const fields = { ...common, ...page.fields, languages: languages(page.path, lang, locales) };
  const component = (key) => render(components[key].trim(), fields, `${lang}.${name}.${key}`);
  fields.languageNav = component("languages");
  if (name !== "firma") {
    fields.backLink = backLink(name, fields);
    fields.header = component("header");
  }
  if (academic.has(name)) {
    fields.siblings = siblings(name, fields);
    fields.academicFooter = component("academic-footer");
  }
  if (name === "contact") fields.campusRoute = component("campus-route");
  if (name === "blog") {
    fields.ice = IS_PREVIEW ? `<span class="ice" aria-hidden="true" data-title="${escapeHtml(fields.blog)}"></span>` : "";
  }
  if (name === "blog" || name === "edition") fields.blogFooter = component("blog-footer");
  const source = pages[name]?.replace(/<template data-locale="(\w+)">([\s\S]*?)<\/template>/g,
    (_, option, text) => option === lang ? text : "");
  return render(document, {
    lang, skipLink: common.skipLink, metadata: head.metadata ?? "",
    themeColor: name === "cv" ? "" : '<meta name="theme-color" content="#fbfbfa">',
    preloads: name === "cv" ? "" : components.fonts.trim(),
    documentTitle: escapeHtml(head.title ?? page.title),
    ...pageHead(name, components),
    pageMotion: components.navigation.trim(),
    body: render(source, fields, `${lang}.${name}`).trimEnd(),
  }, "document");
}
