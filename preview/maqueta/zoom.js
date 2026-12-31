const dialog = document.querySelector("dialog");
const fullImage = dialog.querySelector("img");
const caption = dialog.querySelector("span");

for (const button of document.querySelectorAll(".zoom")) {
  button.addEventListener("click", () => {
    const image = button.querySelector("img");
    fullImage.src = image.src;
    fullImage.alt = image.alt;
    caption.textContent = button.closest("figure").querySelector("figcaption").textContent;
    dialog.showModal();
  });
}

dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});
