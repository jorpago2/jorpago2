import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { SITE_BASE_PATH } from "../scripts/site/urls.mjs";
import { attribute, elements, readMarkup } from "./markup.mjs";

const directory = "assets/firma/images";

// Use the approved slide viewport for the banner, glass and link previews.
// The original still includes the university logo above it and the player below.
export async function writeSlide(outputRoot) {
  const still = await readFile("preview/artwork/clase.png");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="818" height="311" viewBox="14.5 93 818 311">
    <image width="847" height="480" href="data:image/png;base64,${still.toString("base64")}"/>
  </svg>`;
  await writeFile(path.join(outputRoot, "assets/media/generated/diapositiva.svg"), svg);
}

// Only local photographs marked with sizes opt in. Keep the original as the
// fallback and the largest candidate. All translations share the same files.
export function responsivePhotos(html, photos) {
  const { root, outer, replace } = readMarkup(html);
  const changes = [];
  for (const image of elements(root, "img")) {
    if (!attribute(image, "sizes") || attribute(image, "srcset")) continue;
    const src = attribute(image, "src");
    const width = Number(attribute(image, "width"));
    if (!src.startsWith(SITE_BASE_PATH + "/assets/media/") || !Number.isInteger(width) || width <= 0) {
      throw new Error("Missing local source or intrinsic width for " + src);
    }
    const candidates = [384, 768].filter((size) => size < width).map((size) => {
      const file = path.posix.parse(src).name + "-" + size + ".webp";
      if (photos.has(file) && photos.get(file).src !== src) throw new Error("Duplicate photo name " + file);
      photos.set(file, { src, size });
      return `${SITE_BASE_PATH}/${directory}/${file} ${size}w`;
    });
    candidates.push(src + " " + width + "w");
    changes.push([image, outer(image).replace(/>$/, ` srcset="${candidates.join(", ")}">`)]);
  }
  return replace(changes);
}

// Use the card renderer's offline browser, without another encoder or runtime script.
export async function writePhotos(page, photos, outputRoot) {
  const folder = path.join(outputRoot, directory);
  await mkdir(folder, { recursive: true });
  for (const [file, photo] of photos) {
    const data = await page.evaluate(async ({ src, size }) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = Math.round(size * image.naturalHeight / image.naturalWidth);
      const context = canvas.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/webp", .9);
    }, photo);
    if (!data.startsWith("data:image/webp;base64,")) throw new Error("Could not encode " + file);
    await writeFile(path.join(folder, file), Buffer.from(data.split(",")[1], "base64"));
  }
}
