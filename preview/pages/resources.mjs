import { escapeHtml, externalLinksInNewTab, localized, safeExternalUrl } from "../../scripts/site/html.mjs";
import { elements, readMarkup } from "../markup.mjs";

export function appUrl({ app }) {
  return safeExternalUrl(`https://jorpago2.github.io/${app}/`, "software");
}

export function softwareFields(software, code) {
  const links = (items) => items.map((item) =>
    `<li><a href="${appUrl(item)}">${escapeHtml(item[code])}</a></li>`
  ).join("\n");
  const choices = software.simulators.filter((item) => item.demo).map((item, index) => {
    const { name, label, description } = software.demos[item.demo][code];
    return `<label><input type="radio" name="model" value="${escapeHtml(item.demo)}"${index ? "" : " checked"}
      data-url="${appUrl(item)}" data-label="${escapeHtml(label)}" data-description="${escapeHtml(description)}">
      <span>${escapeHtml(name)}</span></label>`;
  });
  return {
    ...software[code],
    choices: choices.join("\n"),
    simulationLinks: links(software.simulators),
    labLinks: links(software.tools),
  };
}

export function resourceFields({ tools, groups }, code, copy, descriptions) {
  const labels = copy[code];
  // Keep any secondary links when replacing a description with Firma's plain text.
  const description = (item) => {
    const original = localized(item.descriptionHtml, code, "description");
    if (!descriptions[item.url]) return original;
    const text = escapeHtml(localized(descriptions[item.url], code, item.url));
    const { root, outer } = readMarkup(original);
    const links = elements(root, "a").map(outer);
    return links.length ? `${text} (${links.join(", ")}).` : text;
  };
  const links = [];
  const collections = groups.map(({ id, title, items }) => {
    const name = escapeHtml(localized(title, code, id));
    links.push(`<a href="#${id}">${name}</a>`);
    const entries = items.map((item) => `<li>
        <a href="${safeExternalUrl(item.url, "resource")}">${localized(item.labelHtml, code, "label")}</a>
        <p>${description(item)}</p>
      </li>`);
    return `<section class="collection" id="${id}" aria-labelledby="resources-${id}">
      <h2 id="resources-${id}">${name}</h2>
      <ul>${entries.join("\n")}</ul>
    </section>`;
  });
  const applications = tools.filter(({ url }) => url !== "https://jorpago2.github.io/").map(({ url, title }) => {
    const name = localized(copy.applicationLabels[url] ?? title, code, "application");
    return `<li><a href="${safeExternalUrl(url, "application")}">${escapeHtml(name)}</a></li>`;
  });
  return {
    ...labels,
    findResource: labels.findResource.replace("{count}", groups.reduce((total, { items }) => total + items.length, 0)),
    index: links.join("\n"),
    collections: externalLinksInNewTab(collections.join("\n")),
    applications: applications.join("\n"),
  };
}
