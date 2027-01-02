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
// external images. Each lighting variant shares one set of labels and rails.
const campusViews = ["etse", "etse-morning", "etse-evening", "etse-night"];
async function writeCampus(destination) {
  const map = await readFile("preview/artwork/etse.svg", "utf8");
  await Promise.all(campusViews.map(async (name) => {
    const lighting = name.slice("etse".length);
    let svg = lighting === "-night" ? map.replace("<svg ", '<svg class="night" ') : map;
    for (const model of ["etse", "tram"]) {
      const image = await readFile(`preview/artwork/${model}${lighting}.webp`);
      svg = svg.replace(`href="${model}.webp"`, `href="data:image/webp;base64,${image.toString("base64")}"`);
    }
    await writeFile(path.join(destination, name + ".svg"), svg);
  }));
}

export async function writeAssets(destination, files) {
  await mkdir(destination, { recursive: true });
  await Promise.all([writeBase(destination), writeCampus(destination)]);
  if (files) {
    // The UV version includes only the assets referenced by Firma.
    for (const file of files) {
      if (file === "firma-base.css" || campusViews.some((name) => file === name + ".svg")) continue;
      const folder = file.endsWith(".css") ? "styles" : file.endsWith(".js") ? "scripts" : "static";
      await cp(path.join("preview", folder, file), path.join(destination, file));
    }
    return;
  }
  for (const folder of ["static", "scripts", "legacy/assets"]) {
    await cp(path.join("preview", folder), destination, { recursive: true });
  }
  // Contact sheet for GitHub Pages only.
  await cp("preview/artwork/clase.png", path.join(destination, "cabeceras/clase.png"));
  for (const [source, name] of [
    ["OPTOEL-2025.jpg", "optoel.jpg"],
    ["F98c1r8XcAAuQpE.jpg", "laboratorio.jpg"],
    ["FxdV6TeWcAAx-pZ-scaled.jpg", "circuito.jpg"],
  ]) {
    await cp(path.join("archive/wordpress-media/2025/08", source), path.join(destination, "cabeceras", name));
  }
  for (const file of await readdir("preview/styles")) {
    if (file.endsWith(".css")) await cp(path.join("preview/styles", file), path.join(destination, file));
  }
}
