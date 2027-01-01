import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { selectTarget } from "../scripts/site/target.mjs";

test("GitHub and the isolated rehearsal cannot change the selected UV layout", () => {
  for (const layout of ["classic", "firma"]) {
    assert.equal(selectTarget({ layout }), layout);
    assert.equal(selectTarget({ layout, github: true }), "github");
    for (const github of [false, true]) {
      assert.equal(selectTarget({ layout, github, rehearsal: true }), "rehearsal");
    }
  }
  assert.throws(() => selectTarget({ layout: "unknown" }), /uv-layout/);
});

// Model the HTML and metadata already produced by the importer. This test
// needs neither the author's private Markdown drafts nor a publishing account.
async function addWeek(folder) {
  const index = path.join(folder, "pages.json");
  const pages = JSON.parse(await readFile(index, "utf8"));
  const last = pages.filter((page) => page.weekStart).sort((a, b) => a.weekStart.localeCompare(b.weekStart)).at(-1);
  const weekStart = last.weekEnd;
  const weekEnd = new Date(Date.parse(weekStart) + 7 * 86400000).toISOString().slice(0, 10);
  const id = "post-week-" + weekStart;
  const slug = "blog-" + weekStart;
  const title = "Local test " + weekStart;
  const source = await readFile(path.join(folder, last.id + ".html"), "utf8");
  const html = source.replace(/<h2 class="weekly-issue-title">[^<]+<\/h2>/, `<h2 class="weekly-issue-title">${title}</h2>`);
  assert.notEqual(source, html);
  await writeFile(path.join(folder, id + ".html"), html);
  pages.push({ id, slug, title, weekStart, weekEnd, modified: weekEnd + "T00:00:00",
    description: last.description, coverDoi: last.coverDoi });
  await writeFile(index, JSON.stringify(pages));
  return { slug, previous: last.slug, title, weekStart };
}

test("the publisher's two local commands handle a new week, validate actual output and switch back", async (t) => {
  const temp = await mkdtemp(path.join(tmpdir(), "uv-integration-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  for (const dir of ["scripts", "content", "src", "preview"]) {
    await cp(dir, path.join(temp, dir), { recursive: true });
  }
  const env = { ...process.env, SITE_PREVIEW: "false", TMPDIR: temp, TMP: temp, TEMP: temp };
  delete env.NODE_TEST_CONTEXT;
  // Resolve the installed modules from the project. Every input and every
  // generated file, including the layout selector, belongs to the sandbox.
  const run = (...args) => promisify(execFile)(process.execPath, args, { cwd: temp, env });
  const build = () => run(path.resolve("scripts/build.mjs"));
  const verify = () => run("--test", path.resolve("tests/site.test.mjs"));
  const root = path.join(temp, "publish", "jorpago2");
  const layout = (value) => writeFile(path.join(temp, "scripts/site/uv-layout.json"), JSON.stringify({ layout: value }));
  const output = (file) => readFile(path.join(root, file), "utf8");
  const { locales } = JSON.parse(await readFile(path.join(temp, "content/locales.json"), "utf8"));

  await layout("classic");
  await build();
  await verify();
  const home = await output("index.html");
  assert.match(home, /class="home-layout"/);
  await layout("typo");
  await assert.rejects(build(), /uv-layout/);
  assert.equal(await output("index.html"), home);

  const weeks = [];
  for (const { code, path: prefix } of locales) {
    const week = await addWeek(path.join(temp, "content/pages", code));
    weeks.push({ prefix, ...week });
  }
  // Model a checkout in which GitHub Pages was the last local build.
  await mkdir(path.join(root, "maqueta"));
  await layout("firma");
  await build();
  const { stdout } = await verify();
  assert.match(stdout, /complete Firma site/);
  assert.match(await output("index.html"), /class="cover frosted"/);
  for (const { prefix, slug, previous, title } of weeks) {
    const edition = await output(path.join(prefix, slug, "index.html"));
    assert.ok(edition.includes(`<h1 class="weekly-issue-title">${title}</h1>`));
    assert.ok(edition.includes("/" + previous + "/"));
    assert.ok((await output(path.join(prefix, previous, "index.html"))).includes("/" + slug + "/"));
  }

  // A test that generates a fresh site instead of inspecting the pending files
  // would miss a damaged review or an absent translation.
  const { prefix, slug } = weeks.at(-1);
  const file = path.join(root, prefix, slug, "index.html");
  const html = await readFile(file, "utf8");
  await writeFile(file, html.replace('class="review-copy"', 'class="missing-review"'));
  await assert.rejects(verify());
  assert.match(await readFile(file, "utf8"), /missing-review/);
  await rm(file);
  await assert.rejects(verify());

  await layout("classic");
  await build();
  await verify();
  assert.match(await output("index.html"), /class="home-layout"/);
  assert.match(await output(path.join(prefix, slug, "index.html")), /class="weekly-review"/);
  await assert.rejects(output("assets/firma/firma-base.css"), { code: "ENOENT" });
});
