const scene = document.querySelector("figure");
const glass = scene.querySelector(".glass");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const count = 20;
glass.style.setProperty("--count", count);
for (let i = 0; i < count; i++) {
  const pane = document.createElement("i");
  pane.style.setProperty("--i", i);
  glass.append(pane);
}
if (!motion.matches) glass.classList.add("enter");

// Let a tap linger briefly, then clear the portrait even if the pointer stays over it.
let timer;
let frame;
function rest() {
  clearTimeout(timer);
  cancelAnimationFrame(frame);
  scene.classList.remove("lit");
}

function illuminate(event) {
  if (motion.matches || !event.isPrimary) return;
  // Only measure the scene and update its glass once per painted frame.
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => pointAt(event));
}

function pointAt(event) {
  const box = scene.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width;
  const y = (event.clientY - box.top) / box.height;
  glass.classList.remove("enter");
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
  glass.classList.remove("enter");
  rest();
});
