import { readFile } from "node:fs/promises";
import path from "node:path";
import { escapeHtml } from "../../scripts/site/html.mjs";
import { attribute, elements, readMarkup, required } from "../markup.mjs";
import { paperReference } from "./research.mjs";

export async function adviceFields(localeRoot, advice, code, { paper }) {
  const copy = advice[code];
  // Keep the five questions and their original references tied to the UV guides.
  const [start, faq, career] = await Promise.all(["new-students", "faq", "career-strategy"].map(
    (id) => readFile(path.join(localeRoot, id + ".html"), "utf8").then(readMarkup),
  ));
  const references = ({ root, outer }) => elements(root, "a")
    .filter((link) => attribute(link, "href")?.startsWith("https://"))
    .map((link) => outer(link).replace(" ↗</a>", "</a>"));
  const notes = (source) => {
    const links = references(source);
    return links.length ? `<ul class="references">${links.map((a) => `<li>${a}</li>`).join("")}</ul>` : "";
  };
  const prompts = elements(faq.root, "details", "faq-item");
  if (prompts.length !== copy.answers.length) throw new Error(`Check the PhD questions for ${localeRoot}`);
  return {
    ...copy,
    startingPoint: references(start)[0],
    questions: prompts.map((item, i) =>
      `<details><summary>${faq.inner(required(item, "summary"))}</summary><p>${escapeHtml(copy.answers[i])}</p>${notes({ ...faq, root: item })}</details>`,
    ).join("\n"),
    careerNotes: advice.careerNotes.map((note) => {
      const { title, text } = note[code];
      const source = note.doi ? `<p class="source">${paperReference(paper(note.doi))}</p>` : "";
      return `<li><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>${source}</li>`;
    }).join("\n"),
    furtherReading: notes(career),
  };
}
