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
route.addEventListener("click", () => {
  route.setAttribute("aria-pressed", String(route.getAttribute("aria-pressed") !== "true"));
});
heading.replaceChildren(route);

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
