const scene = document.querySelector("[data-prism]") ?? document.querySelector("figure");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const count = 20;
for (const glass of scene.querySelectorAll(".glass")) {
  glass.style.setProperty("--count", count);
  // Pane zero always lines up with the left edge of the photograph.
  const extra = Number(glass.dataset.extend ?? 0);
  for (let i = -extra; i < count; i++) {
    const pane = document.createElement("i");
    if (i < 0) pane.className = "extra";
    pane.style.setProperty("--i", i);
    glass.append(pane);
  }
}
if (!motion.matches) scene.classList.add("enter");

// Let a tap linger briefly, then clear the portrait even if the pointer stays over it.
let timer;
function rest() {
  clearTimeout(timer);
  scene.classList.remove("lit");
}

function illuminate(event) {
  if (motion.matches || !event.isPrimary) return;
  const box = scene.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width;
  const y = (event.clientY - box.top) / box.height;
  scene.classList.remove("enter");
  scene.style.setProperty("--pointer", Math.max(0, Math.min(1, x)));
  scene.style.setProperty("--light", Math.max(.03, Math.min(.95, y)));
  scene.classList.add("lit");
  clearTimeout(timer);
  timer = setTimeout(rest, 1150);
}

scene.addEventListener("pointermove", illuminate);
scene.addEventListener("pointerdown", illuminate);
scene.addEventListener("pointerleave", (event) => {
  if (event.pointerType === "mouse") rest();
});
scene.addEventListener("pointercancel", rest);
motion.addEventListener("change", () => {
  scene.classList.remove("enter");
  rest();
});
