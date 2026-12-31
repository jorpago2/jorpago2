import assert from "node:assert/strict";
import test from "node:test";
import { interference, slabMode, transmissionLine, waveguide } from "../../preview/scripts/fields.js";

test("identical sources interfere symmetrically and reinforce at the midpoint", () => {
  const { cos, sin } = interference(101, 81, 2);
  const centre = 40 * 101 + 50;
  assert.ok(Math.abs(cos[centre] - 2) < .001);
  assert.ok(Math.abs(sin[centre]) < .02);
  for (let i = 0; i < centre; i++) {
    assert.equal(cos[i], cos[2 * centre - i]);
    assert.equal(sin[i], sin[2 * centre - i]);
  }
});

test("guided TE modes satisfy index bounds, symmetry and interface continuity", () => {
  let previous = 2;
  for (let order = 0; order <= 4; order++) {
    const { effectiveIndex, profile, halfWidth: a } = slabMode(order);
    assert.ok(1.45 < effectiveIndex && effectiveIndex < previous);
    previous = effectiveIndex;
    assert.ok(Math.abs(profile(.7) - (-1) ** order * profile(-.7)) < 1e-10);
    const h = 1e-6;
    const left = (profile(a) - profile(a - h)) / h;
    const right = (profile(a + h) - profile(a)) / h;
    assert.ok(Math.abs(left - right) < .0001);
    const field = waveguide(91, 71, order);
    assert.equal(field.effectiveIndex, effectiveIndex);
    assert.ok(Math.abs(field.cos[35 * 91] - profile(0)) < 1e-6);
  }
  assert.throws(() => slabMode(5), RangeError);
});

test("a matched 50 ohm line has a flat envelope and a short has zero load voltage", () => {
  const matched = transmissionLine(101, 50);
  assert.equal(matched.reflection, 0);
  assert.ok(matched.envelope.every((v) => Math.abs(v - 1) < 1e-6));
  const short = transmissionLine(101, 0);
  assert.equal(short.reflection, -1);
  assert.equal(short.envelope[100], 0);
  assert.equal(short.envelope[90], 2);
  const load = transmissionLine(101, 150);
  assert.equal(load.reflection, .5);
  assert.equal(load.envelope[100], 1.5);
  assert.equal(load.envelope[90], .5);
});
