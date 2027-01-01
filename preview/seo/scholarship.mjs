import { parseFragment } from "parse5";
import { attribute, elements, hasClass } from "../markup.mjs";
import { appUrl } from "../pages/resources.mjs";

function text(node) {
  return node.value ?? node.childNodes?.map(text).join("") ?? "";
}

function plainText(html) {
  return text(parseFragment(html)).replace(/\s+/g, " ").trim();
}

function article({ doi, title, authors, journal, datePublished, openAlex }) {
  const url = "https://doi.org/" + doi;
  return {
    "@type": "ScholarlyArticle", "@id": url, url,
    name: plainText(title),
    identifier: { "@type": "PropertyValue", propertyID: "DOI", value: doi },
    author: authors,
    isPartOf: { "@type": "Periodical", name: plainText(journal) },
    datePublished,
    ...(openAlex && { sameAs: "https://openalex.org/" + openAlex }),
  };
}

// Link a work to OpenAlex by DOI. The author clusters also contain namesakes.
// The visible bibliography remains the source of the byline and its order.
function publication(paper, record, person) {
  const authors = paper.authors.split(/, (?:and )?/).map((part) => {
    const name = plainText(part);
    if (name === "J. Parra" && part.includes("<strong>")) return { "@id": person["@id"] };
    return { "@type": "Person", name };
  });
  return article({
    ...paper, authors, datePublished: record?.datePublished ?? String(paper.year), openAlex: record?.openAlex,
  });
}

// Read only the cited papers and short mentions, never figure credits or
// suggested reading. Author identifiers from the owner's CV do not apply here.
export function issueReferences(html, url, articles) {
  const root = parseFragment(html);
  const references = new Map();
  for (const paragraph of elements(root, "p")) {
    if (!hasClass(paragraph, "weekly-reference") && !hasClass(paragraph, "mention-reference")) continue;
    const link = elements(paragraph, "a").map((a) => attribute(a, "href"))
      .find((href) => href?.startsWith("https://doi.org/"));
    if (!link) continue;
    const doi = link.slice("https://doi.org/".length);
    const { reference, versionOfRecordDate } = articles[doi] ?? {};
    if (!reference?.title?.[0] || !reference["container-title"]?.[0]) {
      references.set(paragraph, link);
      continue;
    }
    const authors = reference.author?.map(({ given, family, name }) => name
      ? { "@type": "Organization", name }
      : { "@type": "Person", name: [given, family].filter(Boolean).join(" ") });
    references.set(paragraph, article({
      doi, title: reference.title[0], authors,
      journal: reference["container-title"][0], datePublished: versionOfRecordDate,
    }));
  }
  // The three full reviews have individual anchor links. The shorter
  // mentions remain in the issue bibliography without inventing sections.
  const hasPart = elements(root, "article", "weekly-review").map((review) => {
    const [paragraph] = elements(review, "p", "weekly-reference");
    const [heading] = elements(review, "h2", "weekly-review-title");
    const source = references.get(paragraph);
    const anchor = url + "#" + attribute(review, "id");
    return {
      "@type": "WebPageElement", "@id": anchor, url: anchor, name: text(heading).trim(),
      citation: source?.["@id"] ? { "@id": source["@id"] } : source,
    };
  });
  return { citation: [...references.values()], hasPart };
}

function textbook(book, person) {
  const isbn = book.metadata.match(/ISBN ([\d-]+)/)?.[1].replaceAll("-", "");
  return {
    "@type": "Book", "@id": book.url, url: book.url, name: book.title, inLanguage: "es", isbn,
    author: book.authors.en.split(/, | and /).map((name) =>
      name === person.name ? { "@id": person["@id"] } : { "@type": "Person", name }),
  };
}

function application(name, url) {
  return {
    "@type": "SoftwareApplication", "@id": url, url, name,
    applicationCategory: "EducationalApplication", operatingSystem: "Web",
  };
}

export function academicWorks({ papers, data, shared, person, code }) {
  const publications = papers.records.map((paper) => publication(paper, data["publication-records"][paper.doi], person));
  const book = textbook(shared.teaching.book, person);
  const { libro, software, teaching } = data;
  return {
    research: { citation: publications },
    cv: { citation: [...publications, book] },
    essay: {
      mainEntity: {
        "@type": "Book", "@id": "urn:isbn:" + libro.isbn,
        name: libro.title, alternativeHeadline: libro.subtitle, isbn: libro.isbn,
        inLanguage: "es", datePublished: libro.year, numberOfPages: Number(libro.pages),
        author: { "@id": person["@id"] },
      },
    },
    software: {
      mentions: [...software.simulators, ...software.tools].map((app) => application(app[code], appUrl(app))),
    },
    teaching: {
      mentions: [book, ...teaching.simulators.map((item) => application(item[code], item.url))],
    },
  };
}
