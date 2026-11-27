"use strict"
// F-4.4: the action bar's quick actions keep what they should.
const test = require("node:test")
const assert = require("node:assert/strict")
const load = require("./load")
const A = load("Adjust.js")
const C = load("ColorMath.js")

const blue = C.fromRgb255(59, 130, 246)
const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label || ""} ${actual} vs ${expected}`)

test("lighter and darker keep hue and chroma", () => {
  const base = C.convert(blue, "oklch").coords
  const lighter = A.lighter(blue, 0.1)
  near(lighter.coords[0], base[0] + 0.1, 1e-12)
  near(lighter.coords[1], base[1], 1e-12)
  near(lighter.coords[2], base[2], 1e-12)
  near(A.lighter(blue, 2).coords[0], 1, 0, "clamped at white")
  near(A.lighter(blue, -2).coords[0], 0, 0, "clamped at black")
})

test("saturation stays within 0 and the chroma limit", () => {
  near(A.saturate(blue, -1).coords[1], 0, 0)
  near(A.saturate(blue, 1).coords[1], A.MAX_CHROMA, 0)
})

test("complement and invert", () => {
  const base = C.convert(blue, "oklch").coords
  near(A.complementary(blue).coords[2], (base[2] + 180) % 360, 1e-9)
  near(A.rotate(blue, 200).coords[2], (base[2] + 200) % 360, 1e-9)
  assert.deepEqual(C.toRgb255(A.invert(blue)), [196, 125, 9])
  // Grays get a hue to rotate from.
  assert.equal(A.rotate(C.make("srgb", [0.5, 0.5, 0.5]), 30).coords[2], 30)
  // Alpha survives every action.
  const translucent = C.make("srgb", [0.2, 0.5, 0.9], 0.4)
  for (const color of [A.lighter(translucent, 0.1), A.saturate(translucent, 0.1), A.invert(translucent), A.complementary(translucent)])
    assert.equal(color.alpha, 0.4)
})
