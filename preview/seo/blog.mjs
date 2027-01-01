import { canonicalUrl } from "../../scripts/site/urls.mjs";
import { issueReferences } from "./scholarship.mjs";

// Keep whole sentences. The original, longer introduction goes in the feed.
export function summary(text, code) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= 160) return clean;
  let result = "";
  for (const { segment } of new Intl.Segmenter(code, { granularity: "sentence" }).segment(clean)) {
    if (result && (result + segment).trimEnd().length > 160) break;
    result += segment;
  }
  return result.trim();
}

export function latestDay(...dates) {
  return dates.filter(Boolean).map((date) => date.slice(0, 10)).sort().at(-1);
}

export function issueDates(post, releases) {
  // A week describes the papers, not the publication of the review. Some
  // editions were published in one batch, others days after the week ended.
  const release = releases.find(({ firstWeek, lastWeek }) => firstWeek <= post.weekStart && post.weekStart <= lastWeek);
  const published = post.datePublished ?? post.published ?? release?.available;
  const lastDay = new Date(Date.parse(post.weekEnd) - 86_400_000).toISOString().slice(0, 10);
  return {
    published,
    modified: latestDay(post.modified, published),
    coverage: post.weekStart + "/" + lastDay,
  };
}

export function issueMetadata(view, post, locale, url, articles, releases) {
  const dates = issueDates(post, releases);
  const figure = articles[post.coverDoi]?.figure;
  return {
    ...dates, url, title: post.title, introduction: post.description,
    // Preserve each edition's ID if its public presentation or domain changes.
    guid: canonicalUrl(post.slug, locale),
    description: summary(post.description, locale.code),
    image: figure?.url,
    ...issueReferences(view.fields.edition, url, articles),
  };
}

export function posting(issue, blog) {
  return {
    "@type": "BlogPosting", "@id": issue.url + "#post", url: issue.url,
    mainEntityOfPage: { "@id": issue.url },
    isPartOf: { "@id": blog["@id"] },
    inLanguage: blog.inLanguage,
    headline: issue.title, description: issue.description, image: issue.image,
    temporalCoverage: issue.coverage,
    datePublished: issue.published?.slice(0, 10), dateModified: issue.modified,
    publisher: blog.publisher, creditText: blog.creditText,
    citation: issue.citation, hasPart: issue.hasPart,
  };
}
