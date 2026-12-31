// The publishers host the figures. Keep the source link and credit if an image is unavailable.
for (const image of document.querySelectorAll("figure img")) {
  const fallback = () => {
    const figure = image.closest("figure");
    if (figure.classList.contains("blog-card-figure")) {
      image.parentElement.hidden = true;
    } else {
      image.replaceWith(document.querySelector("main").dataset.source);
    }
    figure.classList.add("unavailable");
  };
  if (image.complete) {
    if (!image.naturalWidth) fallback();
  } else {
    image.addEventListener("error", fallback, { once: true });
  }
}
