export function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function conciseDescription(value) {
  const cleaned = value
    .replace(/\s*(?:…|\.\.\.)\s*Read more\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= 160) return cleaned;
  return `${cleaned.slice(0, 157).replace(/\s+\S*$/, "")}…`;
}

export function externalLinksInNewTab(html) {
  return html.replace(/<a\b(?=[^>]*\bhref="https?:\/\/)[^>]*>/gi, (anchor) => {
    let updated = /\starget="[^"]*"/i.test(anchor)
      ? anchor.replace(/\starget="[^"]*"/i, ' target="_blank"')
      : anchor.replace(/>$/, ' target="_blank">');
    if (!/\bnoopener\b/i.test(updated) || !/\bnoreferrer\b/i.test(updated)) {
      updated = /\srel="/i.test(updated)
        ? updated.replace(/\srel="([^"]*)"/i, ' rel="$1 noopener noreferrer"')
        : updated.replace(/>$/, ' rel="noopener noreferrer">');
    }
    return updated;
  });
}

export function requiredArray(value, label) {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array.`);
  return value;
}

export function localized(value, localeCode, label) {
  const resolved = typeof value === "string" ? value : value?.[localeCode];
  if (typeof resolved !== "string" || !resolved.trim()) {
    throw new Error(`Missing ${localeCode} value for ${label}.`);
  }
  return resolved;
}

export function safeExternalUrl(value, label) {
  if (typeof value !== "string" || !value.startsWith("https://")) {
    throw new Error(`Invalid external URL for ${label}.`);
  }
  return escapeHtml(value);
}
