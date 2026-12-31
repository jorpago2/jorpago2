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

// Generate the vCard locally so the published files retain the split email address.
const office = document.querySelector("#office-title").textContent;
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
