const frame = document.querySelector("iframe");
const openPage = document.querySelector("#open");
const options = [...document.querySelectorAll("nav a:not(#open)")].map((link) => {
  link.target = frame.name;
  return { link, root: link.href };
});

function syncPreview() {
  const page = frame.contentDocument;
  const active = page?.querySelector(".languages [aria-current]");
  if (!active) return;

  // Keep the language when switching layouts. Open destinations outside the frame.
  const suffix = { es: "", en: "en/", ca: "va/" }[active.hreflang];
  for (const { link, root } of options) {
    link.href = root + suffix;
    if (link.href === active.href) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
  openPage.href = active.href;
  for (const link of page.links) {
    if (!link.hreflang) link.target = "_top";
  }
}

frame.addEventListener("load", syncPreview);
syncPreview();
