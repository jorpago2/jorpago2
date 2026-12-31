// The publishers host the figures. Keep the source link and credit if an image is unavailable.
for (const image of document.querySelectorAll("figure img")) {
  const fallback = () => {
    const figure = image.closest("figure");
    const label = document.querySelector("main").dataset.source;
    // The cover links to the edition. Its credit links directly to the publisher.
    if (figure.classList.contains("blog-card-figure")) {
      const source = figure.querySelector("figcaption a").cloneNode(false);
      source.textContent = label;
      image.parentElement.replaceWith(source);
    } else {
      image.replaceWith(label);
    }
    figure.classList.add("unavailable");
  };
  if (image.complete) {
    if (!image.naturalWidth) fallback();
  } else {
    image.addEventListener("error", fallback, { once: true });
  }
}
