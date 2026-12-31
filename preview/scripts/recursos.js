// The full bibliography and its table of contents also work without JavaScript.
const search = document.querySelector("search");
const input = search.querySelector("input");
const clear = search.querySelector("button");
const status = search.querySelector("output");
const index = document.querySelector(".index");
const catalogue = document.querySelector(".catalogue");

function plain(text) {
  // Match “fotónica” with “fotónicos” and “fotònics”, including unaccented queries.
  return text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/\b(fotonic|photonic|electronic)[ao]?s?\b/g, "$1");
}

const groups = Array.from(document.querySelectorAll(".collection"), (section) => {
  const link = document.querySelector(`.contents a[href="#${section.id}"]`);
  const items = Array.from(section.querySelectorAll("li"), (row) => ({
    row,
    terms: plain(link.textContent + " " + row.textContent),
  }));
  return { section, link, items };
});

function filter() {
  const terms = plain(input.value).split(/\s+/).filter(Boolean);
  let count = 0;
  for (const { section, link, items } of groups) {
    let matches = 0;
    for (const { row, terms: text } of items) {
      row.hidden = !terms.every((term) => text.includes(term));
      if (!row.hidden) matches++;
    }
    section.hidden = link.hidden = matches === 0;
    count += matches;
  }
  clear.hidden = !input.value;
  status.textContent = !terms.length ? "" : count ? `${status.dataset.results} · ${count}` : status.dataset.empty;
}

function reset() {
  input.value = "";
  filter();
  input.focus();
}

input.addEventListener("input", () => {
  // When searching from the sticky index halfway down the page, show the first result.
  const belowStart = getComputedStyle(index).position === "sticky" && catalogue.getBoundingClientRect().top < 0;
  filter();
  if (belowStart) index.parentElement.scrollIntoView();
});
input.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && input.value) {
    event.preventDefault();
    reset();
  }
});
clear.addEventListener("click", reset);
window.addEventListener("pageshow", filter);
search.hidden = false;
