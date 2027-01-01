import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { checkFirmaOutput } from "./preview/uv-output.mjs";

test("the UV rehearsal preserves permalinks, translations and section targets with local Firma cards", async (t) => {
  const temp = await mkdtemp(path.join(tmpdir(), "test-firma-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await promisify(execFile)(process.execPath, ["scripts/build.mjs", "--firma-uv"], {
    env: { ...process.env, TMPDIR: temp, TMP: temp, TEMP: temp, SITE_PREVIEW: "true" },
  });
  const builds = (await readdir(temp)).filter((dir) => dir.startsWith("firma-uv-"));
  assert.equal(builds.length, 1);
  const root = path.join(temp, builds[0], "jorpago2");
  await checkFirmaOutput(root);
});
