const menu = document.querySelector(".menu");
const navigation = document.querySelector("#sections");
const photo = document.querySelector(".photo");
const dialog = document.querySelector("dialog");
const picker = document.querySelector(".picker");
const year = document.querySelector("#year");
const issues = document.querySelectorAll(".issue");

function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
}
menu.addEventListener("click", () => setMenu(menu.getAttribute("aria-expanded") !== "true"));
navigation.addEventListener("click", () => setMenu(false));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    setMenu(false);
    menu.focus();
  }
});
window.matchMedia("(max-width: 67rem)").addEventListener("change", () => setMenu(false));

function filterPublications() {
  for (const issue of issues) {
    issue.hidden = year.value !== "all" && year.value !== issue.dataset.year;
    issue.querySelector("h3").hidden = year.value !== "all";
  }
}
year.addEventListener("change", filterPublications);
window.addEventListener("pageshow", filterPublications);
filterPublications();
picker.hidden = false;

photo.addEventListener("click", () => dialog.showModal());
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});
document.documentElement.classList.add("interactive");
