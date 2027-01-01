import assert from "node:assert/strict";

// The two designs consume the same reviewed fragment. Preserve the editorial checks
// independently of Firma moving sources beside the text and changing heading levels.
export function checkWeeklyEdition(html, locale, page) {
  const issueTitle = html.match(/<h2 class="weekly-issue-title">([^<]+)<\/h2>/)?.[1];
  const reviews = [...html.matchAll(/<article class="weekly-review">([\s\S]*?)<\/article>/g)];
  const lead = html.match(/<p class="weekly-lead">([\s\S]+?)<\/p>/);
  const mention = html.match(/<section class="notes-mention"><h3>[^<]+<\/h3>([\s\S]*?)<\/section>/);
  assert.equal(reviews.length, 3);
  assert.ok(lead && lead.index < reviews[0].index && lead[1].length > 100,
    `${locale.code}/${page.id} should introduce the edition before its reviews`);
  assert.ok(mention && mention.index > reviews[2].index);
  const mentionReferences = [...mention[1].matchAll(/class="note-meta mention-reference">\[(\d+)\][^]*?href="https:\/\/doi\.org\/([^"]+)"/g)];
  assert.deepEqual(mentionReferences.map(match => Number(match[1])), [4, 5]);
  assert.equal(new Set(mentionReferences.map(match => match[2])).size, 2);
  assert.ok(!html.includes(String.raw`\n\n`), `${locale.code}/${page.id} should render paragraph breaks`);
  assert.equal((mention[1].match(/<li>/g) ?? []).length, 2,
    `${locale.code}/${page.id} should have two highlights`);
  const reviewTitles = reviews.map(([, review], index) => {
    const header = review.match(/^\s*<p class="eyebrow weekly-review-category">[^<]+<\/p>\s*<h3 class="weekly-review-title">([^<]+)<\/h3>\s*<p class="note-meta weekly-reference">\[(\d+)\]/);
    assert.ok(header, `${locale.code}/${page.id} review ${index + 1} should use the common header`);
    assert.equal(Number(header[2]), index + 1);
    assert.match(review, /<aside class="further-reading"><p>[^<]+<a href="https:\/\//);
    assert.equal((review.match(/class="paper-figure weekly-figure"/g) ?? []).length, 1);
    return header[1];
  });
  assert.ok(issueTitle, `${locale.code}/${page.id} should have a visible edition title`);
  assert.equal(new Set(reviewTitles).size, 3);
  assert.ok(!reviewTitles.includes(issueTitle), "Review titles should be distinct from the edition title");
  assert.equal((html.match(/class="note-meta weekly-reference"/g) ?? []).length, 3);
  assert.doesNotMatch(html, /10\.1038\/s41598-/i);
  const figures = [...html.matchAll(/<figure class="paper-figure weekly-figure">[\s\S]*?<\/figure>/g)];
  assert.equal(figures.length, 3, `${locale.code}/${page.id} should have one figure per review`);
  assert.equal((html.match(/class="note-meta mention-source"/g) ?? []).length, 1);
  const figureSources = new Set();
  for (const [figure] of figures) {
    assert.match(figure, /<img src="https:\/\/(?:media\.springernature\.com|cdn\.ncbi\.nlm\.nih\.gov|www\.frontiersin\.org|aipp\.silverchair-cdn\.com|(?:advanced\.)?onlinelibrary\.wiley\.com\/cms\/asset)\//);
    assert.match(figure, /href="https:\/\/creativecommons\.org\/licenses\//);
    assert.match(figure.match(/alt="([^"]*)"/)?.[1] ?? "", /\p{L}{2}/u);
    figureSources.add(figure.match(/<img src="([^"]+)"/)[1]);
  }
  assert.equal(figureSources.size, 3);
  assert.doesNotMatch(html, /BORRADOR DE TRADUCCIÓN AUTOMÁTICA|NO PUBLICAR/);
}
