const mail = document.querySelector(".mail");
const copy = document.querySelector(".email button");
const feedback = document.querySelector(".feedback");
const save = document.querySelector("[download]");
const address = mail.dataset.local + "@" + mail.dataset.domain;

mail.textContent = address;
mail.href = "mailto:" + address;

if (navigator.clipboard?.writeText) {
  copy.hidden = false;
  let reset;
  copy.addEventListener("click", async () => {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(address);
      feedback.textContent = copy.dataset.ok;
      copy.classList.add("copied");
    } catch {
      copy.classList.remove("copied");
      feedback.textContent = copy.dataset.error;
    }
    reset = setTimeout(() => {
      copy.classList.remove("copied");
      feedback.textContent = "";
    }, 3500);
  });
}

// Keep the heading as ordinary text until the map control is available.
const heading = document.querySelector("#office-title");
const office = heading.textContent;
const route = document.createElement("button");
route.type = "button";
route.textContent = office;
route.title = heading.dataset.route;
route.setAttribute("aria-label", office + " · " + route.title);
route.setAttribute("aria-pressed", "false");
heading.replaceChildren(route);

// The same local render supplies the diagram and the glass behind it.
const map = document.querySelector(".campus");
const campus = new Image(920, 696);
campus.alt = map.dataset.drawing;
campus.fetchPriority = "high";
map.prepend(campus);
const assets = new URL(".", document.currentScript.src);
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hourCycle: "h23" });
const previewNight = new URLSearchParams(location.search).get("luz") === "noche";
let lightTimer;

function updateLight() {
  const hour = Number(clock.format(new Date()));
  const night = previewNight || hour < 7 || hour >= 21;
  const view = night ? "etse-night" : hour < 12 ? "etse-morning" : hour < 18 ? "etse" : "etse-evening";
  const src = new URL(view + ".svg#interactive", assets).href;
  if (campus.src !== src) {
    campus.src = src;
    map.style.setProperty("--tram", `url("${new URL(view + ".svg#tram-only", assets)}")`);
    document.body.style.setProperty("--campus-photo", `url("${src}")`);
  }
  // Valencia's clock changes on the hour, including daylight saving time.
  clearTimeout(lightTimer);
  lightTimer = setTimeout(updateLight, 3600000 - Date.now() % 3600000);
}
updateLight();
window.addEventListener("pageshow", updateLight);

// Pause the tram until the map is loaded and visible. Its arrival starts the walk.
// A manual toggle takes precedence, even if the image is still loading.
let onScreen = false;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
map.classList.add("incoming", "waiting");
const observer = new IntersectionObserver(([entry]) => {
  onScreen = entry.intersectionRatio >= .5;
  scheduleIntro();
}, { threshold: .5 });

function stopIntro() {
  map.classList.remove("incoming", "waiting");
  observer.disconnect();
  campus.removeEventListener("load", scheduleIntro);
  document.removeEventListener("visibilitychange", scheduleIntro);
  reducedMotion.removeEventListener("change", scheduleIntro);
}

function startWalk() {
  stopIntro();
  route.setAttribute("aria-pressed", "true");
}

function scheduleIntro() {
  const ready = onScreen && !document.hidden && campus.complete && campus.naturalWidth > 0;
  map.classList.toggle("waiting", !ready);
  if (!ready) return;
  if (reducedMotion.matches) return startWalk();
  map.classList.add("arriving");
}

observer.observe(campus);
campus.addEventListener("load", scheduleIntro);
document.addEventListener("visibilitychange", scheduleIntro);
reducedMotion.addEventListener("change", scheduleIntro);
route.addEventListener("click", () => {
  stopIntro();
  map.classList.remove("located");
  route.setAttribute("aria-pressed", String(route.getAttribute("aria-pressed") !== "true"));
});
map.addEventListener("animationend", (event) => {
  if (event.animationName === "tram-arrival" && map.classList.contains("incoming")) return startWalk();
  if (event.animationName !== "fade-route") return;
  map.classList.add("located");
  route.setAttribute("aria-pressed", "false");
});

// Generate the vCard locally so the published files retain the split email address.
const floor = document.querySelector(".floor").textContent.replaceAll(",", "\\,");
const card = [
  "BEGIN:VCARD",
  "VERSION:3.0",
  "N:Parra Gómez;Jorge;;;",
  "FN:Jorge Parra Gómez",
  "ORG:Universitat de València;ETSE",
  "EMAIL;TYPE=INTERNET,WORK:" + address,
  "ADR;TYPE=WORK:;;Av. de la Universitat s/n;Burjassot;València;46100;ES",
  `NOTE:ETSE · ${office} · ${floor}`,
  "END:VCARD",
  "",
].join("\r\n");
save.href = URL.createObjectURL(new Blob([card], { type: "text/vcard;charset=utf-8" }));
save.hidden = false;
