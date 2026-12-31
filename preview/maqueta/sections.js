// Follow a deep link into a closed section, including when switching languages.
function followFragment() {
  const section = document.getElementById(location.hash.slice(1));
  // Old UV bookmarks can point at content now housed on a different page.
  const moved = {
    "#student-projects-title": ["[data-projects]", "#student-projects-title"],
    "#online-tools": ["[data-apps]", "#simulators"],
    "#academic-trajectory-title": ["[data-cv]", "#academic-trajectory-title"],
    "#academic-positions-title": ["[data-cv]", "#academic-positions-title"],
    "#education-title": ["[data-cv]", "#education-title"],
  }[location.hash];
  if (!section && moved) {
    const destination = document.querySelector(moved[0]);
    if (destination) {
      location.replace(destination.href + moved[1]);
      return;
    }
  }
  const panel = section?.closest("details");
  if (panel) panel.open = true;
  for (const link of document.querySelectorAll(".languages a")) {
    link.hash = section?.id ?? "";
  }
}

followFragment();
window.addEventListener("hashchange", followFragment);

// Two links can point to the book. Only the full title should travel, including
// when the reader taps the cover or activates the link with the keyboard.
let headlineLink;
window.navigation?.addEventListener("navigate", ({ sourceElement }) => {
  headlineLink = sourceElement?.closest("a[data-headline]");
});
window.addEventListener("pageswap", ({ activation, viewTransition }) => {
  if (!viewTransition || activation?.navigationType !== "push" || !headlineLink ||
      headlineLink.href !== activation.entry.url) return;
  const title = headlineLink.querySelector("h2, .profile-name") ?? headlineLink;
  // Only an opaque navigation ID and the heading key cross the page boundary.
  try {
    sessionStorage.setItem("firma-headline", activation.from.id + headlineLink.dataset.headline);
  } catch {
    return; // Keep the ordinary transition when storage is disabled.
  }
  title.classList.add("shared-title");
  viewTransition.finished.then(() => title.classList.remove("shared-title"));
});
