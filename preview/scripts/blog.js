// Match only the outgoing edition. Review links have fragments and jump directly to their text.
window.addEventListener("pageswap", ({ activation, viewTransition }) => {
  if (!viewTransition || activation?.navigationType !== "push") return;
  const link = Array.from(document.querySelectorAll(".latest h2 a, .months a"))
    .find((item) => item.href === activation.entry.url);
  if (!link) return;
  const title = link.closest("h2") ?? link.querySelector(".issue-title");
  title.classList.add("shared-title");
  viewTransition.finished.then(() => title.classList.remove("shared-title"));
});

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
