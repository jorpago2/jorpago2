import { readFile } from "node:fs/promises";

// Build and validation must use the same release decision. A rehearsal can
// override the layout only when its output is in a fresh temporary directory.
export function selectTarget({ layout, github, rehearsal }) {
  if (layout !== "classic" && layout !== "firma") {
    throw new Error('Expected "classic" or "firma" in scripts/site/uv-layout.json');
  }
  if (rehearsal) return "rehearsal";
  return github ? "github" : layout;
}

const config = JSON.parse(await readFile("scripts/site/uv-layout.json", "utf8"));
const target = selectTarget({
  layout: config.layout,
  github: process.env.SITE_PREVIEW === "true",
  rehearsal: process.argv.includes("--firma-uv"),
});

export const IS_PREVIEW = target === "github";
export const IS_REHEARSAL = target === "rehearsal";
export const FIRMA_UV = target === "firma" || IS_REHEARSAL;
