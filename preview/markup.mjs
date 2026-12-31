import { parseFragment } from "parse5";
import { escapeHtml } from "../scripts/site/html.mjs";

// Read HTML owned by the main site. Locations let us reuse original text,
// references, entities and image credits without serializing an entire page.
export function attribute(node, name) {
  return node?.attrs?.find((item) => item.name === name)?.value;
}

export function hasClass(node, name) {
  return attribute(node, "class")?.split(/\s+/).includes(name) ?? false;
}

export function elements(root, tag, className) {
  const matches = [];
  function visit(parent) {
    for (const child of parent.childNodes ?? []) {
      if (!child.tagName) continue;
      if (child.tagName === tag && (!className || hasClass(child, className))) matches.push(child);
      visit(child);
    }
  }
  visit(root);
  return matches;
}

export function required(root, tag, className) {
  const [node] = elements(root, tag, className);
  if (!node) throw new Error(`Missing ${tag}${className ? "." + className : ""} in source HTML`);
  return node;
}

export function readMarkup(source) {
  const root = parseFragment(source, { sourceCodeLocationInfo: true });
  function outer({ sourceCodeLocation: { startOffset, endOffset } }) {
    return source.slice(startOffset, endOffset);
  }
  function inner({ sourceCodeLocation: { startTag, endTag } }) {
    return source.slice(startTag.endOffset, endTag.startOffset);
  }

  // Patch disjoint elements in document order. Untouched text stays byte-for-byte intact.
  function replace(changes) {
    const edits = changes.map(([node, html]) => ({ ...node.sourceCodeLocation, html }));
    let cursor = 0;
    let result = "";
    for (const { startOffset, endOffset, html } of edits.sort((a, b) => a.startOffset - b.startOffset)) {
      if (cursor > startOffset) throw new Error("Overlapping HTML edits");
      result += source.slice(cursor, startOffset) + html;
      cursor = endOffset;
    }
    return result + source.slice(cursor);
  }
  return { root, outer, inner, replace };
}

// Update a wrapper while respecting extra classes and editorial attributes.
export function wrap(node, content, { tag = node.tagName, attributes = {} } = {}) {
  const attrs = new Map(node.attrs.map(({ name, value }) => [name, value]));
  for (const [name, value] of Object.entries(attributes)) attrs.set(name, value);
  const markup = Array.from(attrs, ([name, value]) => ` ${name}="${escapeHtml(value)}"`).join("");
  return `<${tag}${markup}>${content}</${tag}>`;
}
