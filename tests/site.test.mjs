import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import {
  OUTPUT_ROOT, exists, localeConfig, localizedPages, outputFileForUrl, outputFileForPage,
} from "./site-fixtures.mjs";
import "./preview/fields.mjs";
import { FIRMA_UV } from "../scripts/site/target.mjs";

// Validate the exact output the publisher will send. Never rebuild inside this suite.
if (FIRMA_UV) {
  const { checkFirmaOutput } = await import("./preview/uv-output.mjs");
  test("the UV output contains the complete Firma site and weekly archive", () => checkFirmaOutput(OUTPUT_ROOT));
} else {
  await import("./classic.mjs");
}

test("local links and assets resolve", async () => {
  for (const locale of localeConfig.locales) {
    for (const page of localizedPages.get(locale.code)) {
      const html = await readFile(outputFileForPage(page, locale), "utf8");
      const urls = [
        ...html.matchAll(/(?:href|src|data-src)="(\/jorpago2(?:\/[^"#?]*)?)/g),
      ].map((match) => match[1]);

      for (const url of new Set(urls)) {
        assert.equal(await exists(outputFileForUrl(url)), true, `Missing target for ${url}`);
      }
    }
  }
});

test("migrated content images have alternative text", async () => {
  for (const locale of localeConfig.locales) {
    const contentRoot = path.resolve("content", "pages", locale.code);
    const fragments = await readdir(contentRoot);

    for (const fragment of fragments.filter((name) => name.endsWith(".html"))) {
      const html = await readFile(path.join(contentRoot, fragment), "utf8");
      for (const image of html.matchAll(/<img\b[^>]*>/gi)) {
        assert.match(image[0], /\salt="[^"]+"/i, `${locale.code}/${fragment} contains an image without alt text`);
      }
    }
  }
});

test("UV deployment keeps backups beside the workspace", async () => {
  const deployScript = await readFile(path.resolve("scripts", "deploy_uv.py"), "utf8");

  assert.match(deployScript, /BACKUP_ROOT = PROJECT_ROOT\.parent \/ "web-jorge-uv-backups"/);
  assert.doesNotMatch(deployScript, /Path\.home\(\) \/ "Desktop"/);
});
