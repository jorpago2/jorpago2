import { escapeHtml, safeExternalUrl } from "../../scripts/site/html.mjs";
import { attribute, elements, readMarkup, required } from "../markup.mjs";

// Keep dimensions, chemical formulas and names together without changing the source citation.
function paperTitle(title) {
  return title.replace(/\d+(?: × \d+)+|\S*<sub>\d+<\/sub>\S*|\p{L}+‐\p{L}+/gu, '<span>$&</span>');
}

function paperAuthors(authors) {
  // Keep the comma with the preceding author when a numbered line wraps.
  return authors.split(/(?<=,) /).map((name) => name.replace(/^(and )?(.+)$/, "$1<span>$2</span>")).join(" ");
}

// The main site owns these formatted citations. Read the journal and DOI
// link as elements; only the quoted-title convention belongs to the text.
export function readCitation(entry, year) {
  const { root, inner } = readMarkup(entry);
  const journal = required(root, "em");
  const link = elements(root, "a").find((node) => attribute(node, "href")?.startsWith("https://doi.org/"));
  const url = attribute(link, "href");
  const heading = entry.slice(0, journal.sourceCodeLocation.startOffset).trim();
  const match = heading.match(/^(.+?),\s*[“"](.+?)(?:,\s*)?[”"],?$/su);
  if (!match || !url) throw new Error(`Cannot read publication in ${year}: ${entry}`);
  const [, authors, title] = match;
  const details = entry.slice(journal.sourceCodeLocation.endOffset, link.sourceCodeLocation.startOffset)
    .replace(/[\s,.]*(?:doi\s*:?\s*)?$/i, "");
  const doi = url.slice("https://doi.org/".length);
  if (!doi) throw new Error("Missing DOI in " + entry);
  return { authors, title, journal: inner(journal), details, doi, url: safeExternalUrl(url, "DOI"), year };
}

// Complete online-first references only where the shared citation lacks final issue data.
function completeDetails(details, record) {
  if (record?.volume && record.issue && !details.includes("vol. ")) {
    details = `, vol. ${record.volume}, no. ${record.issue}${details}`;
  }
  if (record?.lastPage) {
    details = details.replace(/, p\. (\d+),/, `, pp. $1–${record.lastPage},`);
  }
  return details;
}

export function bibliography(publications, records = {}) {
  const papers = new Map();
  const citations = [];
  const total = publications.reduce((sum, { entries }) => sum + entries.length, 0);
  const years = publications.map(({ year, entries }) => {
    // Both views count down across years, including the collapsed archive.
    const start = total - papers.size;
    const cvEntries = [];
    const items = entries.map((entry) => {
      const { doi, authors, title, journal, details: original, url } = readCitation(entry, year);
      const details = completeDetails(original, records[doi]);
      cvEntries.push(entry.replace("</em>" + original, "</em>" + details));
      if (papers.has(doi)) throw new Error(`Duplicate publication: ${doi}`);
      papers.set(doi, { doi, url, title, journal, year, authors });
      return `<li lang="en">
        <a class="paper" href="${url}">${paperTitle(title)}</a>
        <p class="authors">${paperAuthors(authors)}</p>
        <p><cite>${journal}</cite>${details}.</p>
      </li>`;
    });
    citations.push({ year, start, entries: cvEntries });
    return `<section class="year">
      <h3>${year}</h3>
      <ol reversed start="${start}">${items.join("\n")}</ol>
    </section>`;
  });
  const paper = (doi) => {
    if (!papers.has(doi)) throw new Error(`Selected paper not found in the bibliography: ${doi}`);
    return papers.get(doi);
  };
  return { paper, years, citations, records: [...papers.values()] };
}

export function paperReference({ url, journal, year }) {
  return `<a class="reference" href="${url}"><cite lang="en">${journal}</cite> (${year})</a>`;
}

export function researchFields(research, code, { paper, years }) {
  const topics = research.topics.map((topic) => {
    const { title, text } = topic[code];
    return `<article>
      <h2>${escapeHtml(title)}</h2>
      <p>${escapeHtml(text)}</p>
      ${paperReference(paper(topic.doi))}
    </article>`;
  });
  const [latest, ...earlier] = years;
  const archive = earlier.length ? `<details>
    <summary>${escapeHtml(research[code].previous)}</summary>
    ${earlier.join("\n")}
  </details>` : "";
  return { ...research[code], topics: topics.join("\n"), bibliography: latest + archive };
}
