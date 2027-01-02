import { mkdir } from "node:fs/promises";
import path from "node:path";
import { openBrowser } from "./browser.mjs";
import { writePhotos } from "./photos.mjs";
import { attribute, elements, readMarkup, required } from "./markup.mjs";
import { SITE_BASE_PATH } from "../scripts/site/urls.mjs";

// Only local artwork is used. Even an edition whose figures live on a publisher's
// website can be rendered offline, using the same fan of pages as the blog.
function artwork(cards) {
  const pictures = {};
  const captions = {};
  let fan;
  for (const { name, html, code } of cards) {
    if (name === "edition" || (code !== "es" && name !== "firma")) continue;
    const { root, inner, outer } = readMarkup(html);
    const photo = elements(root, "img").map((image) => attribute(image, "src"))
      .find((src) => src?.startsWith(SITE_BASE_PATH + "/assets/media/"));
    if (photo) pictures[name] = photo;
    if (name === "firma") captions[code] = inner(required(root, "p")).replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    if (name === "blog") fan = outer(required(root, "svg", "leaves"));
  }
  pictures.biography = "maqueta/OPTOEL-2025.jpg";
  pictures.contact = "maqueta/etse.svg";
  pictures.cv = "assets/media/2025/08/Doctoral-Extraordinary-Prize-2025.jpg";
  pictures.resources = "assets/media/2025/08/SPIE-2024.jpg";
  return { pictures, captions, fan };
}

// Draw the actual simulator once, with its normal initial parameters and motion off.
async function softwareField(page, url) {
  await page.goto(url);
  await page.addStyleTag({ content: ".field { width: 588px; height: 630px }" });
  await page.waitForFunction(() => document.querySelector(".field").height === 630);
  return page.locator(".field").evaluate((canvas) => canvas.toDataURL());
}

async function drawCard({ name, code, title, blog, date, photo, caption }) {
  document.documentElement.lang = code;
  document.body.className = name;
  const main = document.querySelector("main");
  const figure = document.querySelector("figure");
  const image = figure.querySelector("img");
  figure.hidden = !photo;
  document.querySelector("#fan").hidden = !!photo;
  if (photo) {
    image.src = photo;
    await image.decode();
    figure.style.setProperty("--photo-ratio", image.naturalWidth / image.naturalHeight);
  }
  if (photo && name !== "software") {
    main.style.setProperty("--photo", `url("${image.src}")`);
  } else {
    main.style.removeProperty("--photo");
  }
  const heading = document.querySelector("h1");
  heading.textContent = title;
  heading.style.removeProperty("font-size");
  document.querySelector(".mark").hidden = !!date;
  document.querySelector(".copy span").textContent = date ? blog : "";
  document.querySelector(".copy p").textContent = caption || (date ? `Jorge Parra Gómez · ${date}` : "Jorge Parra Gómez");
  await document.fonts.ready;
  // Fit the whole headline, including single long words, without clipping a weekly title.
  let size = parseFloat(getComputedStyle(heading).fontSize);
  while (heading.scrollWidth > heading.clientWidth || heading.offsetHeight > 332) {
    size -= 2;
    if (size < 24) throw new Error(`Title does not fit: ${title}`);
    heading.style.fontSize = size + "px";
  }
}

export async function renderShareImages(root, cards, outputRoot, photos) {
  const { pictures, captions, fan } = artwork(cards);
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const software = cards.find((card) => card.name === "software" && card.code === "es");
    const base = new URL(SITE_BASE_PATH + "/", software.url).href;
    // Load the very same compiled fonts, styles, simulator and photos as the site.
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (!url.startsWith(base)) return route.abort();
      const file = url.slice(base.length).split("?")[0];
      if (file === "share.html") return route.fulfill({ path: "preview/templates/share.html" });
      if (url === software.url) return route.fulfill({ contentType: "text/html", body: software.html });
      // The card template and simulator share this virtual directory on both hosts.
      const source = file.startsWith("maqueta/") ? path.join(root, file.slice("maqueta/".length)) : path.join(outputRoot, file);
      return route.fulfill({ path: source });
    });
    await page.goto(base + "maqueta/firma.svg");
    for (const size of [32, 180]) {
      await page.setViewportSize({ width: size, height: size });
      await page.screenshot({ path: path.join(root, `firma-${size}.png`), omitBackground: true });
    }
    await page.setViewportSize({ width: 1200, height: 630 });
    pictures.software = await softwareField(page, software.url);
    await page.goto(base + "share.html");
    await writePhotos(page, photos, outputRoot);
    await page.locator("#fan").evaluate((node, svg) => { node.innerHTML = svg; }, fan);
    for (const card of cards) {
      const { name, code, folder } = card;
      await mkdir(folder, { recursive: true });
      const photo = pictures[name];
      if (!photo && name !== "blog" && name !== "edition") throw new Error(`Missing artwork for ${name}`);
      await page.evaluate(drawCard, { ...card, photo, caption: name === "firma" ? captions[code] : "" });
      await page.screenshot({ path: path.join(folder, "social.jpg"), quality: 87 });
    }
  } finally {
    await browser.close();
  }
}
