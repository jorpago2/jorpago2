import { readFile } from "node:fs/promises";
import path from "node:path";
import { escapeHtml } from "../../scripts/site/html.mjs";
import { attribute, elements, readMarkup } from "../markup.mjs";

export async function adviceFields(localeRoot, advice, code) {
  const copy = advice[code];
  // Firma has its own editorial copy but shares the references with the UV guides.
  const [start, faq, career] = await Promise.all(["new-students", "faq", "career-strategy"].map(
    (id) => readFile(path.join(localeRoot, id + ".html"), "utf8").then(readMarkup),
  ));
  const references = ({ root, outer }) => elements(root, "a")
    .filter((link) => attribute(link, "href")?.startsWith("https://"))
    .map((link) => outer(link).replace(" ↗</a>", "</a>"));
  const notes = (links) => links.length
    ? `<ul class="references">${links.map((a) => `<li>${a}</li>`).join("")}</ul>` : "";
  // The first FAQ item covers employment after graduation.
  const [employment, ...doctoral] = elements(faq.root, "details", "faq-item")
    .map((root) => references({ ...faq, root }));
  if (doctoral.length !== copy.phdTopics.length) throw new Error(`Check the PhD topics for ${localeRoot}`);
  return {
    ...copy,
    startingPoint: references(start)[0],
    phdTopics: copy.phdTopics.map(({ title, text }, i) =>
      `<details><summary>${escapeHtml(title)}</summary><p>${escapeHtml(text)}</p>${notes(doctoral[i])}</details>`,
    ).join("\n"),
    careerNotes: copy.careerNotes.map(({ title, text }) =>
      `<li><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p></li>`,
    ).join("\n"),
    furtherReading: notes([...employment, ...references(career)]),
  };
}
