"use strict"
// NF-1: conversions per CSS Color 4, checked against reference vectors
// (culori / color.js / the CSS Color 4 spec) to 1e-4, round trips through
// every space, and the CSS Color 4 gamut mapping.
const test = require("node:test")
const assert = require("node:assert/strict")
const C = require("./load")("ColorMath.js")

function close(actual, expected, tolerance, label) {
  for (let i = 0; i < expected.length; i++) {
    if (Number.isNaN(expected[i])) { assert.ok(Number.isNaN(actual[i]), `${label} [${i}] should be none`); continue }
    assert.ok(Math.abs(actual[i] - expected[i]) <= tolerance,
      `${label} [${i}]: ${actual[i]} vs ${expected[i]}`)
  }
}

const srgb = (r, g, b, a) => C.make("srgb", [r, g, b], a)
const red = srgb(1, 0, 0)

// Reference values: color.js / culori for sRGB red, white, and #3b82f6.
const REFERENCE = [
  [red, "oklab", [0.6279553606145516, 0.22486306106597398, 0.1258462985307351]],
  [red, "oklch", [0.6279553606145516, 0.25768330773615683, 29.2338851923426]],
  [red, "lab", [54.29054294696968, 80.80492033462421, 69.89098825896275]],
  [red, "lch", [54.29054294696968, 106.83719593091515, 40.85766878213079]],
  [red, "display-p3", [0.9174875573251656, 0.2002867310805811, 0.1385598212974373]],
  [red, "srgb-linear", [1, 0, 0]],
  [red, "xyz-d65", [0.41239079926595934, 0.21263900587151027, 0.01933081871559182]],
  [red, "xyz-d50", [0.4360747, 0.2225045, 0.0139322]],
  [red, "hsl", [0, 100, 50]],
  [red, "hwb", [0, 0, 0]],
  [srgb(1, 1, 1), "oklab", [1, 0, 0]],
  [srgb(1, 1, 1), "lab", [100, 0, 0]],
  [srgb(1, 1, 1), "xyz-d65", [0.9504559270516716, 1, 1.0890577507598784]],
  [srgb(59 / 255, 130 / 255, 246 / 255), "oklch", [0.6230830, 0.1880147, 259.8145]],
  [srgb(59 / 255, 130 / 255, 246 / 255), "hsl", [217.2192513, 91.2195122, 59.8039216]],
  [C.make("display-p3", [1, 0, 0]), "oklch", [0.6485740, 0.2994852, 28.9581327]],
  [C.make("display-p3", [1, 0, 0]), "srgb", [1.0930908, -0.2267502, -0.1500850]]
]

test("conversions match reference vectors to 1e-4", () => {
  for (const [color, space, expected] of REFERENCE)
    close(C.convert(color, space).coords, expected, 1e-4, `${color.space}(${color.coords}) -> ${space}`)
})

test("OKLab matches Ottosson's XYZ test vectors (published to 3 decimals)", () => {
  const vectors = [
    [[0.95, 1, 1.089], [1, 0, 0]],
    [[1, 0, 0], [0.45, 1.236, -0.019]],
    [[0, 1, 0], [0.922, -0.671, 0.263]],
    [[0, 0, 1], [0.153, -1.415, -0.449]]
  ]
  for (const [xyz, lab] of vectors) close(C.convert(C.make("xyz-d65", xyz), "oklab").coords, lab, 1.5e-3, `xyz ${xyz}`)
})

test("every space round-trips through every other", () => {
  const samples = [srgb(0.2, 0.5, 0.9), srgb(0.9, 0.1, 0.3, 0.5), srgb(0.01, 0.99, 0.5), srgb(0.5, 0.5, 0.5)]
  for (const sample of samples)
    for (const via of C.SPACES)
      for (const to of C.SPACES) {
        const back = C.convert(C.convert(C.convert(sample, via), to), "srgb")
        close(back.coords, sample.coords, 1e-9, `${sample.coords} via ${via} -> ${to}`)
        assert.equal(back.alpha, sample.alpha)
      }
})

test("grays have no hue (none), and none reads as 0", () => {
  assert.ok(Number.isNaN(C.convert(srgb(0.5, 0.5, 0.5), "oklch").coords[2]))
  assert.ok(Number.isNaN(C.convert(srgb(0.5, 0.5, 0.5), "hsl").coords[0]))
  assert.ok(Number.isNaN(C.convert(srgb(1, 1, 1), "lch").coords[2]))
  close(C.convert(C.make("oklch", [0.7, NaN, 120]), "oklab").coords, [0.7, 0, 0], 1e-12, "none chroma")
  close(C.convert(C.make("hsl", [NaN, 0, 50]), "srgb").coords, [0.5, 0.5, 0.5], 1e-12, "none hue")
  const filled = C.withHue(C.convert(srgb(0.5, 0.5, 0.5), "oklch"), 200)
  assert.equal(filled.coords[2], 200)
})

test("HSL and HWB keep their hue on the way to sRGB and back", () => {
  close(C.convert(C.convert(C.make("hsl", [217, 91, 60]), "srgb"), "hsl").coords, [217, 91, 60], 1e-9, "hsl")
  close(C.convert(C.convert(C.make("hwb", [100, 20, 30]), "srgb"), "hwb").coords, [100, 20, 30], 1e-9, "hwb")
  close(C.convert(C.make("hwb", [0, 60, 60]), "srgb").coords, [0.5, 0.5, 0.5], 1e-12, "hwb w+b > 100")
})

test("gamut checks: sRGB, Display P3, wider", () => {
  assert.equal(C.gamutName(red), "srgb")
  assert.equal(C.gamutName(C.make("display-p3", [1, 0, 0])), "display-p3")
  assert.equal(C.gamutName(C.make("oklch", [0.7, 0.4, 150])), "wide")
  assert.ok(C.inGamut(C.make("oklch", [0.62796, 0.25768, 29.2339]), "srgb"))
})

test("gamut mapping (CSS Color 4) lands in gamut, near the original", () => {
  const cases = [C.make("display-p3", [1, 0, 0]), C.make("oklch", [0.7, 0.4, 150]), C.make("oklch", [0.5, 0.35, 280]), C.make("lab", [60, 120, -90])]
  for (const color of cases) {
    const mapped = C.toGamut(color, "srgb")
    assert.equal(mapped.space, "srgb")
    for (const value of mapped.coords) assert.ok(value >= 0 && value <= 1, `${value} in 0..1`)
    const before = C.convert(color, "oklch").coords
    const after = C.convert(mapped, "oklch").coords
    assert.ok(Math.abs(before[0] - after[0]) < 0.05, "lightness kept")
    assert.ok(Math.abs(((after[2] - before[2] + 540) % 360) - 180) < 8, "hue kept")
    assert.ok(after[1] <= before[1] + 1e-9, "chroma reduced")
  }
  // In gamut: unchanged. Past white or black: white or black.
  close(C.toGamut(srgb(0.2, 0.4, 0.6), "srgb").coords, [0.2, 0.4, 0.6], 1e-9, "in gamut")
  close(C.toGamut(C.make("oklch", [1.2, 0.2, 40]), "srgb").coords, [1, 1, 1], 0, "over white")
  close(C.toGamut(C.make("oklch", [-0.1, 0.2, 40]), "srgb").coords, [0, 0, 0], 0, "under black")
  // Into Display P3 too.
  const p3 = C.toGamut(C.make("oklch", [0.7, 0.4, 150]), "display-p3")
  assert.ok(C.inGamut(p3, "display-p3"))
})

test("8-bit helpers and the hex QML paints with", () => {
  assert.deepEqual(C.toRgb255(srgb(59 / 255, 130 / 255, 246 / 255)), [59, 130, 246])
  assert.equal(C.qmlHex(srgb(59 / 255, 130 / 255, 246 / 255)), "#3b82f6")
  assert.equal(C.qmlHex(srgb(1, 0, 0, 0.5), true), "#80ff0000")
})

test("equality, compositing and mixing", () => {
  assert.ok(C.equal(red, C.convert(red, "oklch")))
  assert.ok(!C.equal(red, srgb(1, 0, 0, 0.5)))
  close(C.over(srgb(1, 1, 1, 0.5), srgb(0, 0, 0)).coords, [0.5, 0.5, 0.5], 1e-12, "over")
  // Halfway between black and white in OKLab is L 0.5, not sRGB 50%.
  close(C.convert(C.mix(srgb(0, 0, 0), srgb(1, 1, 1), 0.5), "oklab").coords, [0.5, 0, 0], 1e-6, "oklab mix")
  close(C.mix(srgb(0, 0, 0), srgb(1, 1, 1), 0.5, "srgb").coords, [0.5, 0.5, 0.5], 1e-12, "srgb mix")
  // Hue takes the short way: 350 and 10 meet at 0, not 180.
  const hue = C.mix(C.make("oklch", [0.6, 0.1, 350]), C.make("oklch", [0.6, 0.1, 10]), 0.5, "oklch").coords[2]
  assert.ok(hue < 1e-9 || hue > 360 - 1e-9, String(hue))
  // Premultiplied alpha: a transparent color does not darken the mix.
  close(C.mix(srgb(1, 0, 0, 1), srgb(0, 0, 1, 0), 0.5, "srgb").coords, [1, 0, 0], 1e-12, "premultiplied")
})
