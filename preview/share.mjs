import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";

// Use the browser provided by Playwright, or the installed browser on Windows and GitHub runners.
async function openBrowser() {
  try {
    return await chromium.launch();
  } catch (error) {
    if (!error.message.includes("Executable doesn't exist")) throw error;
    return chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chrome" });
  }
}

// Only local artwork is used. Even an edition whose figures live on a publisher's
// website can be rendered offline, using the same fan of pages as the blog.
async function artwork(cards) {
  const pictures = {};
  const captions = {};
  let fan;
  for (const { name, folder, code } of cards) {
    if (name === "edition" || (code !== "es" && name !== "firma")) continue;
    const html = await readFile(path.join(folder, "index.html"), "utf8");
    const photo = html.match(/<img src="\/jorpago2\/assets\/media\/([^"]+)"/);
    if (photo) pictures[name] = "../content/media/" + photo[1];
    if (name === "firma") captions[code] = html.match(/<p>([\s\S]*?)<\/p>/)[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
    if (name === "blog") fan = html.match(/<svg class="leaves"[\s\S]*?<\/svg>/)[0];
  }
  pictures.contact = "maqueta/etse.svg";
  pictures.cv = "../content/media/2025/08/Doctoral-Extraordinary-Prize-2025.jpg";
  pictures.resources = "../content/media/2025/08/SPIE-2024.jpg";
  return { pictures, captions, fan };
}

// Draw the actual simulator once, with its normal initial parameters and motion off.
async function softwareField(page, root, url) {
  const base = new URL("../../", url).href;
  await page.route(base + "**", (route) => {
    const file = route.request().url().slice(base.length).split("?")[0];
    return route.fulfill({ path: path.join(root, file.endsWith("/") ? file + "index.html" : file) });
  });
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

export async function renderShareImages(root, cards) {
  const { pictures, captions, fan } = await artwork(cards);
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.route(/^https?:/, (route) => route.abort());
    await page.goto(new URL("maqueta/firma.svg", import.meta.url).href);
    for (const size of [32, 180]) {
      await page.setViewportSize({ width: size, height: size });
      await page.screenshot({ path: path.join(root, `firma-${size}.png`), omitBackground: true });
    }
    await page.setViewportSize({ width: 1200, height: 630 });
    const software = cards.find((card) => card.name === "software" && card.code === "es");
    pictures.software = await softwareField(page, root, software.url);
    await page.goto(new URL("share.html", import.meta.url).href);
    await page.locator("#fan").evaluate((node, svg) => { node.innerHTML = svg; }, fan);
    for (const card of cards) {
      const { name, code, folder } = card;
      const photo = pictures[name];
      if (!photo && name !== "blog" && name !== "edition") throw new Error(`Missing artwork for ${name}`);
      await page.evaluate(drawCard, { ...card, photo, caption: name === "firma" ? captions[code] : "" });
      await page.screenshot({ path: path.join(folder, "social.jpg"), quality: 87 });
    }
  } finally {
    await browser.close();
  }
}
