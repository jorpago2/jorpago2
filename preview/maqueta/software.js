import { interference, transmissionLine, waveguide } from "./fields.js";

const canvas = document.querySelector(".field");
const context = canvas.getContext("2d", { alpha: false });
const experiment = document.querySelector(".experiment");
const slider = experiment.querySelector("#parameter");
const button = experiment.querySelector("button");
const description = experiment.querySelector("#description");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const language = document.documentElement.lang;
const decimal = (n, digits) => n.toLocaleString(language, {
  minimumFractionDigits: digits,
  maximumFractionDigits: digits,
});

const models = {
  waves: {
    min: .4, max: 5.6, step: .1, value: 2.8,
    format: (value) => decimal(value, 1) + " λ",
    calculate: interference,
    result: () => "",
  },
  guide: {
    min: 0, max: 4, step: 1, value: 2,
    format: (value) => "TE" + "₀₁₂₃₄"[value],
    calculate: waveguide,
    result: (field) => " " + decimal(field.effectiveIndex, 4) + ".",
  },
  line: {
    min: 0, max: 200, step: 5, value: 150,
    format: (value) => value + " Ω",
    calculate: (width, height, value) => transmissionLine(width, value),
    result: (field) => " Γ = " + decimal(field.reflection, 3) + ".",
  },
};

// Diverging colour scale. Zero is the paper colour in all field plots.
function palette() {
  const stops = [
    [21, 28, 53], [14, 63, 180], [135, 174, 237], [233, 239, 251],
    [251, 251, 250],
    [250, 241, 231], [255, 199, 110], [253, 112, 6], [221, 78, 20],
  ];
  const rgba = new Uint8ClampedArray(2049 * 4);
  for (let i = 0; i <= 2048; i++) {
    const t = i / 256;
    const j = Math.min(7, Math.floor(t));
    // Fine contours at equal field intervals, precomputed with the colour ramp.
    const contour = .32 * Math.sin(Math.PI * t) ** 6;
    for (let c = 0; c < 3; c++) {
      const base = stops[j][c] + (stops[j + 1][c] - stops[j][c]) * (t - j);
      rgba[i * 4 + c] = (1 - contour) * base + contour * stops[t < 4 ? 0 : 8][c];
    }
    rgba[i * 4 + 3] = 255;
  }
  return new Uint32Array(rgba.buffer);
}
const ink = palette();
let field, model, choice, image, pixels;
const traces = document.createElement("canvas");

function trace(ctx, y, colour, weight) {
  const { width, height } = canvas;
  ctx.beginPath();
  for (let x = 0; x < width; x++) ctx.lineTo(x, height * (.5 - .215 * y(x)));
  ctx.strokeStyle = colour;
  ctx.lineWidth = Math.max(1, weight * width / 700);
  ctx.stroke();
}

function prepareLine() {
  traces.width = canvas.width;
  traces.height = canvas.height;
  const ctx = traces.getContext("2d");
  const { cos, sin, envelope } = field;
  ctx.fillStyle = "#fbfbfa";
  ctx.fillRect(0, 0, traces.width, traces.height);
  trace(ctx, () => 0, "#bababa", 1);
  // One period of voltage traces behind the instantaneous waveform.
  for (let j = 0; j < 32; j++) {
    const c = Math.cos(j * Math.PI / 16);
    const s = Math.sin(j * Math.PI / 16);
    trace(ctx, (x) => c * cos[x] + s * sin[x], "#1c49d02e", 1);
  }
  for (const sign of [-1, 1]) trace(ctx, (x) => sign * envelope[x], "#e35c1c", 1.65);
}

function draw(phase) {
  const { cos, sin, edge } = field;
  if (field.envelope) {
    const c = Math.cos(phase);
    const s = Math.sin(phase);
    context.drawImage(traces, 0, 0);
    trace(context, (x) => c * cos[x] + s * sin[x], "#1438bf", 3.8);
    return;
  }
  const c = 725 * Math.cos(phase);
  const s = 725 * Math.sin(phase);
  for (let i = 0; i < pixels.length; i++) {
    const value = 1024 + c * cos[i] + s * sin[i];
    pixels[i] = ink[Math.min(2048, Math.max(0, value | 0))];
  }
  context.putImageData(image, 0, 0);
  if (edge) {
    context.fillStyle = "#17182280";
    for (const sign of [-1, 1]) {
      context.fillRect(0, Math.round(canvas.height / 2 + sign * edge), canvas.width, 1);
    }
  }
}

let phase = Math.PI / 4;
let frame = 0;
let last = 0;
let playing = !motion.matches;
let visible = false;
let dirty = true;

function recalculate() {
  field = model.calculate(canvas.width, canvas.height, model.value);
  if (field.envelope) prepareLine();
  description.textContent = choice.dataset.description + model.result(field);
  dirty = false;
}

function update(now) {
  frame = 0;
  if (dirty) {
    recalculate();
  } else if (playing && visible) {
    if (last && now - last < 1000 / 30 - 1) return requestDraw();
    if (last) phase += Math.min(100, now - last) * Math.PI / 2000;
  }
  last = now;
  draw(phase);
  if (playing && visible && !document.hidden) requestDraw();
}

function requestDraw() {
  if (!frame) frame = requestAnimationFrame(update);
}

function setPlayback(active) {
  playing = active;
  last = 0;
  button.classList.toggle("running", playing);
  button.setAttribute("aria-label", playing ? button.dataset.pause : button.dataset.play);
  requestDraw();
}

function setParameter() {
  model.value = slider.valueAsNumber;
  const value = model.format(model.value);
  slider.setAttribute("aria-valuetext", value);
  experiment.querySelector("output").value = value;
  dirty = true;
  requestDraw();
}

function selectModel() {
  choice = experiment.querySelector("input:checked");
  model = models[choice.value];
  experiment.querySelector('label[for="parameter"]').textContent = choice.dataset.label;
  experiment.querySelector(".launch").href = choice.dataset.url;
  canvas.setAttribute("aria-label", choice.nextElementSibling.textContent);
  slider.min = model.min;
  slider.max = model.max;
  slider.step = model.step;
  slider.value = model.value;
  setParameter();
}

function resize() {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  // Bound the work per frame even on very large or high-density screens.
  const scale = Math.min(devicePixelRatio, Math.sqrt(600000 / (w * h)));
  const width = Math.max(2, Math.round(w * scale));
  const height = Math.max(2, Math.round(h * scale));
  if (image && canvas.width === width && canvas.height === height) return;
  canvas.width = width;
  canvas.height = height;
  image = context.createImageData(canvas.width, canvas.height);
  pixels = new Uint32Array(image.data.buffer);
  // Changing the backing size clears the canvas. Repaint before this frame is shown.
  recalculate();
  draw(phase);
}

if (context) {
  canvas.hidden = experiment.hidden = false;
  experiment.querySelector('[role="radiogroup"]').addEventListener("change", selectModel);
  slider.addEventListener("input", setParameter);
  button.addEventListener("click", () => setPlayback(!playing));
  motion.addEventListener("change", () => setPlayback(!motion.matches));
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    last = 0;
    if (visible) requestDraw();
  }).observe(canvas);
  selectModel();
  resize();
  setPlayback(playing);
}
