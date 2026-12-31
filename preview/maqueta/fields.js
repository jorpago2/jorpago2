// Each sample stores the coefficients of cos(ωt) and sin(ωt).
// Only recompute the spatial field when the geometry or the parameter changes.
const tau = 2 * Math.PI;

export function interference(width, height, separation) {
  const scale = Math.min(width / 10, height / 7.3);
  const half = separation * scale / 2;
  const angle = Math.PI / 9;
  const dx = half * Math.cos(angle);
  const dy = half * Math.sin(angle);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const cos = new Float32Array(width * height);
  const sin = new Float32Array(width * height);

  // The sources share a radial profile. Sample it at subpixel resolution.
  const samples = 32;
  const length = Math.ceil(samples * Math.hypot(width, height)) + 1;
  const real = new Float32Array(length);
  const imag = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const r = i / (samples * scale);
    const amplitude = 1 / Math.sqrt(Math.max(.18, r));
    real[i] = amplitude * Math.cos(tau * r);
    imag[i] = amplitude * Math.sin(tau * r);
  }
  for (let y = 0; y < height; y++) {
    const y1 = (y - cy - dy) ** 2;
    const y2 = (y - cy + dy) ** 2;
    for (let x = 0; x < width; x++) {
      const a = Math.round(samples * Math.sqrt((x - cx + dx) ** 2 + y1));
      const b = Math.round(samples * Math.sqrt((x - cx - dx) ** 2 + y2));
      const i = y * width + x;
      cos[i] = real[a] + real[b];
      sin[i] = imag[a] + imag[b];
    }
  }
  return { cos, sin };
}

export function slabMode(order) {
  // Symmetric dielectric slab. Lengths are in micrometres.
  const a = 1.3;
  const k = tau / 1.55;
  const core = 2;
  const cladding = 1.45;
  const v = k * a * Math.sqrt(core ** 2 - cladding ** 2);
  const offset = order * Math.PI / 2;
  if (!Number.isInteger(order) || order < 0 || offset >= v) throw new RangeError("Unguided TE mode");

  // Continuity of E and its derivative gives u = mπ/2 + acos(u/V).
  let lo = offset;
  let hi = v;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (mid < offset + Math.acos(mid / v)) lo = mid;
    else hi = mid;
  }
  const u = (lo + hi) / 2;
  const decay = Math.sqrt(v ** 2 - u ** 2);
  const beta = Math.sqrt((k * core) ** 2 - (u / a) ** 2);
  const profile = (y) => {
    const s = y / a;
    if (Math.abs(s) <= 1) return Math.cos(u * s - offset);
    const edge = Math.cos(Math.sign(s) * u - offset);
    return edge * Math.exp(-decay * (Math.abs(s) - 1));
  };
  return { beta, effectiveIndex: beta / k, profile, halfWidth: a };
}

export function waveguide(width, height, order) {
  const { beta, effectiveIndex, profile, halfWidth } = slabMode(order);
  const scale = height / (3.4 * halfWidth);
  const cos = new Float32Array(width * height);
  const sin = new Float32Array(width * height);
  const real = Float32Array.from({ length: width }, (_, x) => Math.cos(beta * x / scale));
  const imag = Float32Array.from({ length: width }, (_, x) => Math.sin(beta * x / scale));
  for (let y = 0; y < height; y++) {
    const amplitude = profile((y - (height - 1) / 2) / scale);
    for (let x = 0; x < width; x++) {
      cos[y * width + x] = real[x] * amplitude;
      sin[y * width + x] = imag[x] * amplitude;
    }
  }
  return { cos, sin, effectiveIndex, edge: halfWidth * scale };
}

export function transmissionLine(width, load) {
  const reflection = (load - 50) / (load + 50);
  const cos = new Float32Array(width);
  const sin = new Float32Array(width);
  const envelope = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    // Voltage on a 2.5 wavelength line. The load is at z = 0 on the right.
    const phase = tau * 2.5 * (x / (width - 1) - 1);
    cos[x] = (1 + reflection) * Math.cos(phase);
    sin[x] = (1 - reflection) * Math.sin(phase);
    envelope[x] = Math.hypot(cos[x], sin[x]);
  }
  return { cos, sin, envelope, reflection };
}
