import { cp, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const baseStyles = ["foundation", "glass", "transitions"];

// Preserve the public filenames and cascade order. No runtime @imports.
async function writeBase(destination) {
  const parts = await Promise.all(baseStyles.map((file) =>
    readFile(path.join("preview/styles/base", file + ".css"), "utf8")));
  await writeFile(path.join(destination, "firma-base.css"), parts.join("\n"));
}

// A standalone SVG used as an <img> or CSS background cannot fetch its own
// external images. Embed the model once, keeping the labels and route editable.
async function writeCampus(destination) {
  const [map, model] = await Promise.all([
    readFile("preview/artwork/etse.svg", "utf8"),
    readFile("preview/artwork/etse.webp"),
  ]);
  const svg = map.replace('href="etse.webp"', `href="data:image/webp;base64,${model.toString("base64")}"`);
  await writeFile(path.join(destination, "etse.svg"), svg);
}

export async function writeAssets(destination, files) {
  await mkdir(destination, { recursive: true });
  await Promise.all([writeBase(destination), writeCampus(destination)]);
  if (files) {
    // The local UV rehearsal includes only the assets referenced by Firma.
    for (const file of files) {
      if (file === "firma-base.css" || file === "etse.svg") continue;
      const folder = file.endsWith(".css") ? "styles" : file.endsWith(".js") ? "scripts" : "static";
      await cp(path.join("preview", folder, file), path.join(destination, file));
    }
    return;
  }
  for (const folder of ["static", "scripts", "legacy/assets"]) {
    await cp(path.join("preview", folder), destination, { recursive: true });
  }
  for (const file of await readdir("preview/styles")) {
    if (file.endsWith(".css")) await cp(path.join("preview/styles", file), path.join(destination, file));
  }
}
