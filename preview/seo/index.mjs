import { personSchemaData } from "../../scripts/site/identity.mjs";
import { canonicalUrl, profiles } from "../../scripts/site/urls.mjs";
import { paths, previewOrigin, previewUrl, sourceId } from "../routes.mjs";
import { issueMetadata, latestDay, posting, summary } from "./blog.mjs";
import { feedLink } from "./feed.mjs";
import { academicWorks } from "./scholarship.mjs";

// The new sections were written on this date. Rebuilding does not change it.
const sectionDate = "2026-12-31";
const editorialReview = "2027-01-01";
const revised = new Set(["firma", "biography", "cv", "essay", "research", "teaching", "investigar", "software", "resources", "contact"]);

function identity(strings) {
  const person = personSchemaData(strings);
  return {
    ...person, alternateName: ["Jorge Parra", "J. Parra"],
    identifier: { "@type": "PropertyValue", propertyID: "ORCID", value: profiles.orcid.split("/").at(-1) },
    sameAs: [...person.sameAs, "https://producciocientifica.uv.es/investigadores/2163218/detalle"],
  };
}

function schema(nodes) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": nodes });
  // An article title may contain a literal end tag. Keep it inside the JSON.
  return `<script type="application/ld+json">${json.replaceAll("<", "\\u003c")}</script>`;
}

const types = {
  biography: "ProfilePage", contact: "ContactPage", research: "CollectionPage",
  resources: "CollectionPage", software: "CollectionPage", blog: "CollectionPage",
};

export function localeSeo({ bundle, data, shared, papers, views, forUV }) {
  const { locale, strings, pagesById } = bundle;
  const { code } = locale;
  const profile = data.profile[code];
  const descriptions = data["uv-descriptions"][code];
  const source = (view) => pagesById.get(sourceId(view));
  const address = (view) => forUV
    ? canonicalUrl(source(view).slug, locale)
    : previewOrigin + previewUrl(view.path, code);
  const section = (name) => address({ name, path: paths[name] });
  const person = identity(strings);
  const owner = { "@id": person["@id"] };
  const website = {
    "@type": "WebSite", "@id": section("firma") + "#website",
    name: strings.siteName, url: section("firma"), inLanguage: code, publisher: owner,
  };
  const works = academicWorks({ papers, data, shared, person, code });
  const byPost = new Map(views.filter((view) => view.postId).map((view) => [
    view.postId, issueMetadata(view, source(view), locale, address(view), shared.weeklyResearch.articles, data["blog-releases"]),
  ]));
  const issues = [...byPost.values()];
  const blog = {
    "@type": "Blog", "@id": section("blog") + "#blog", url: section("blog"),
    name: profile.blog, inLanguage: code, description: profile.credit, creditText: profile.credit,
    publisher: owner, isPartOf: { "@id": website["@id"] },
    dateModified: latestDay(pagesById.get("research-notes").modified, ...issues.map((item) => item.modified)),
  };

  function metadata(view) {
    const { name, postId } = view;
    const page = source(view);
    const url = address(view);
    const issue = byPost.get(postId);
    const archive = name === "blog";
    const title = issue?.title ?? data["seo-titles"][code][sourceId(view)] ?? view.title + " | " + person.name;
    const text = archive ? blog.description : descriptions[sourceId(view)] ?? page?.description;
    if (!text) throw new Error(`Missing description for ${code}.${sourceId(view)}`);
    const description = issue?.description ?? summary(text, code);
    const revision = revised.has(name) ? editorialReview : sectionDate;
    const modified = issue?.modified ?? (archive ? blog.dateModified : latestDay(revision, page?.modified));
    const document = {
      "@type": types[name] ?? "WebPage", "@id": url, url, name: view.title,
      description, inLanguage: code, dateModified: modified, isPartOf: { "@id": website["@id"] },
      ...works[name],
    };
    if (name === "firma" || name === "cv" || name === "contact") document.about = owner;
    if (name === "biography") document.mainEntity = owner;
    if (archive) document.mainEntity = { ...blog, blogPost: issues.map((item) => ({ "@id": item.url + "#post" })) };
    if (issue) document.mainEntity = posting(issue, blog);

    const graph = [document, website, person];
    if (issue) graph.push(blog);
    const tags = [feedLink(blog), schema(graph)];
    return { title, description, url, modified, head: tags.join("\n    "), byline: !issue && !archive };
  }
  return { metadata, issues, blog };
}
