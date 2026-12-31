const archive = document.querySelector(".archive");
const search = archive.querySelector("search");
const input = search.querySelector("input");
const clear = search.querySelector("button");
const status = search.querySelector("output");
const months = archive.querySelector(".months");
const matches = document.querySelector("#matches");
const list = matches.querySelector("ul");
const more = matches.querySelector("button");
const date = new Intl.DateTimeFormat(document.documentElement.lang, {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

let engine;
let results = [];
let revision = 0;
let timer;
const pageSize = 6;

async function loadIndex() {
  const pagefind = await import("./pagefind/pagefind.js");
  await pagefind.options({ baseUrl: "/" });
  return pagefind;
}

function plain(text) {
  return text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
}

// On a phone it is easier to type MoS2 than MoS₂. Search both spellings
// without changing the typesetting of the original titles and excerpts.
async function findHits(pagefind, query) {
  const normal = query.replace(/[₀-₉]/g, (n) => n.normalize("NFKC"));
  const formula = normal.replace(/(\p{L})(\d+)/gu, (_, letter, digits) =>
    letter + digits.replace(/\d/g, (n) => "₀₁₂₃₄₅₆₇₈₉"[n]));
  const { results } = await pagefind.search(formula);
  if (formula === normal) return results;
  const extra = await pagefind.search(normal);
  const seen = new Set(results.map((hit) => hit.id));
  return results.concat(extra.results.filter((hit) => !seen.has(hit.id)));
}

// Pagefind's Spanish stemmer can match “láser” with “las”. Keep its ranking,
// but verify the words and take the excerpt around the actual match.
function matchReview({ url, meta, content }, terms) {
  const text = plain(content);
  if (!terms.every((term) => text.includes(term))) return null;
  const heading = plain(meta.category + " " + meta.title);
  const bodyTerm = terms.find((term) => !heading.includes(term));
  if (!bodyTerm) return { url, meta };
  const words = content.split(/\s+/);
  const at = words.findIndex((word) => plain(word).includes(bodyTerm));
  return { url, meta, excerpt: words.slice(Math.max(0, at - 6), at + 12), terms };
}

function resultRow({ url, meta, excerpt, terms }) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = url;
  const byline = document.createElement("span");
  byline.className = "result-meta";
  const week = document.createElement("time");
  week.dateTime = meta.week;
  week.textContent = date.format(new Date(meta.week));
  byline.append(meta.category, week);
  const title = document.createElement("strong");
  title.textContent = meta.title;
  link.append(byline, title);

  if (excerpt) {
    const text = document.createElement("small");
    text.className = "excerpt";
    text.append("…");
    for (const word of excerpt) {
      text.append(" ");
      if (terms.some((term) => plain(word).includes(term))) {
        const mark = document.createElement("mark");
        mark.textContent = word;
        text.append(mark);
      } else text.append(word);
    }
    text.append(" …");
    link.append(text);
  }
  item.append(link);
  return item;
}

function appendResults(limit = pageSize) {
  const offset = list.children.length;
  const rows = results.slice(offset, offset + limit).map(resultRow);
  list.append(...rows);
  more.hidden = list.children.length >= results.length;
  if (offset) rows[0].querySelector("a").focus();
}

async function showResults(id, query, limit) {
  status.textContent = status.dataset.loading;
  try {
    engine ??= loadIndex();
    const pagefind = await engine;
    const terms = plain(query).match(/[\p{L}\p{N}]+/gu) ?? [];
    const hits = terms.length ? await findHits(pagefind, query) : [];
    if (revision !== id) return;
    const reviews = await Promise.all(hits.map((hit) => hit.data()));
    if (revision !== id) return;
    results = reviews.map((review) => matchReview(review, terms)).filter(Boolean);
    list.replaceChildren();
    appendResults(limit);
    months.hidden = true;
    matches.hidden = !results.length;
    status.textContent = results.length ? `${status.dataset.results} · ${results.length}` : status.dataset.empty;
  } catch {
    if (revision !== id) return;
    engine = undefined;
    matches.hidden = true;
    months.hidden = false;
    status.textContent = status.dataset.error;
  }
}

function update() {
  const id = ++revision;
  clearTimeout(timer);
  if (history.state?.reviews) history.replaceState({ ...history.state, reviews: null }, "");
  const query = input.value.trim();
  clear.hidden = !input.value;
  more.hidden = true;
  if (archive.getBoundingClientRect().top < 0 && getComputedStyle(search.parentElement).position === "sticky") {
    archive.scrollIntoView();
  }
  if (!query) {
    status.textContent = "";
    matches.hidden = true;
    months.hidden = false;
    return;
  }
  timer = setTimeout(() => showResults(id, query), 160);
}

function reset() {
  input.value = "";
  update();
  input.focus();
}

input.addEventListener("input", update);
input.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && input.value) {
    event.preventDefault();
    reset();
  }
});
clear.addEventListener("click", reset);
more.addEventListener("click", () => appendResults());

// A history navigation can reload the page instead of restoring the DOM from cache.
// Keep expanded results in that history entry, without putting search terms in the URL.
list.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (!link) return;
  const reviews = { query: input.value, count: list.children.length, url: link.href };
  history.replaceState({ ...history.state, reviews }, "");
});
window.addEventListener("pageshow", (event) => {
  if (event.persisted) return;
  const saved = history.state?.reviews;
  if (!saved) {
    if (input.value) update();
    return;
  }
  input.value = saved.query;
  clear.hidden = false;
  const id = ++revision;
  showResults(id, saved.query, saved.count).then(() => {
    if (id !== revision) return;
    const link = Array.from(list.querySelectorAll("a")).find((item) => item.href === saved.url);
    link?.scrollIntoView({ block: "nearest" });
  });
});
search.hidden = false;
