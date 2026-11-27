"use strict"
// F-2.2, F-2.3, NF-2, NF-7: every notation round-trips, edits keep the
// notation, and precision follows the input (never below the defaults).
const test = require("node:test")
const assert = require("node:assert/strict")
const load = require("./load")
const P = load("Parser.js")
const F = load("Format.js")
const C = load("ColorMath.js")

const ROUND_TRIP = [
  "#3b82f6", "#3B82F6", "#fff", "#fff8", "#3b82f680", "3b82f6",
  "rgb(59 130 246)", "rgb(59, 130, 246)", "rgba(0,0,0,.4)", "rgb(59 130 246 / 50%)", "rgb(100% 50% 0%)", "RGBA(1, 2, 3, 0.5)",
  "hsl(217 91% 60%)", "hsla(217, 91%, 60%, 0.5)", "hsl(0.5turn 50% 50%)", "hsl(217deg 91% 60%)", "hwb(217 23% 4%)",
  "lab(54.29% 80.8 69.89)", "lch(54.29 106.84 40.86)", "oklab(0.628 0.2249 0.1258)", "oklab(62.8% 0.2249 0.1258 / 0.5)",
  "oklch(62% 0.19 259)", "oklch(0.623 0.214 259.815)", "oklch(70% none 259)", "oklch(62% 0.19 259 / none)",
  "color(display-p3 1 0 0)", "color(srgb 0.5 0.5 0.5 / 0.5)", "color(srgb-linear 0.2 0.2 0.2)",
  "rebeccapurple", "RebeccaPurple", "transparent",
  "Qt.rgba(0.23, 0.51, 0.96, 1)", "rgba(1e1e2eff)", "rgb(1e1e2e)", "0xff1e1e2e", "0X1E1E2E", "0x1e1e2e",
  "(0.23, 0.51, 0.96)", "vec3(0.23, 0.51, 0.96)", "vec4(0.2,0.5,0.9,1.0)", "59, 130, 246", "(59, 130, 246, 128)",
  "color: #fff;", "--accent: oklch(62% 0.19 259);", "bg-[#1e1e2e]"
]

test("every notation formats back to exactly what came in", () => {
  for (const text of ROUND_TRIP) {
    const parsed = P.parse(text)
    assert.ok(parsed, text)
    assert.equal(F.format(parsed.color, parsed.notation), text.trim())
  }
  const qt = P.parse("#801e1e2e", { qtArgb: true })
  assert.equal(F.format(qt.color, qt.notation), "#801e1e2e")
})

test("an edit keeps the notation, its syntax and its case", () => {
  const lighter = (text, options) => {
    const parsed = P.parse(text, options)
    const color = C.convert(parsed.color, "oklch")
    color.coords[0] += 0.05
    return F.format(color, parsed.notation)
  }
  assert.match(lighter("rgb(59 130 246)"), /^rgb\(\d+ \d+ \d+\)$/)
  assert.match(lighter("rgb(59, 130, 246)"), /^rgb\(\d+, \d+, \d+\)$/)
  assert.match(lighter("#3B82F6"), /^#[0-9A-F]{6}$/)
  assert.match(lighter("hsl(217 91% 60%)"), /^hsl\([\d.]+ [\d.]+% [\d.]+%\)$/)
  assert.match(lighter("oklch(62% 0.19 259)"), /^oklch\(67% 0\.19 259\)$/)
  assert.match(lighter("--accent: oklch(62% 0.19 259);"), /^--accent: oklch\(67% 0\.19 259\);$/)
  assert.match(lighter("0xff1e1e2e"), /^0xff[0-9a-f]{6}$/)
  assert.match(lighter("#801e1e2e", { qtArgb: true }), /^#80[0-9a-f]{6}$/)
  assert.match(lighter("vec4(0.2,0.5,0.9,1.0)"), /^vec4\([\d.]+,[\d.]+,[\d.]+,1\.0\)$/)
  assert.match(lighter("bg-[#1e1e2e]"), /^bg-\[#[0-9a-f]{6}\]$/)
})

test("alpha appears only when needed, in the notation's own way", () => {
  const withAlpha = (text, alpha) => {
    const parsed = P.parse(text)
    parsed.color.alpha = alpha
    return F.format(parsed.color, parsed.notation)
  }
  assert.equal(withAlpha("rgb(59 130 246)", 0.5), "rgb(59 130 246 / 0.5)")
  assert.equal(withAlpha("rgb(59, 130, 246)", 0.5), "rgba(59, 130, 246, 0.5)")
  assert.equal(withAlpha("rgba(0,0,0,.4)", 1), "rgba(0,0,0,1)")
  assert.equal(withAlpha("rgb(59 130 246 / 50%)", 0.25), "rgb(59 130 246 / 25%)")
  assert.equal(withAlpha("#3b82f6", 0.5), "#3b82f680")
  assert.equal(withAlpha("#fff", 0.6), "#fff9")
  assert.equal(withAlpha("0x1e1e2e", 0.5), "0x801e1e2e")
  assert.equal(withAlpha("rgb(1e1e2e)", 0.5), "rgba(1e1e2e80)")
  assert.equal(withAlpha("vec3(0.2, 0.5, 0.9)", 0.5), "vec4(0.2, 0.5, 0.9, 0.5)")
  assert.equal(withAlpha("hsl(217 91% 60%)", 0.5), "hsl(217 91% 60% / 0.5)")
  assert.equal(withAlpha("red", 0.5), "#ff000080")
})

test("short hex stays short only when it can", () => {
  const parsed = P.parse("#fff")
  assert.equal(F.format(C.make("srgb", [0, 0x33 / 255, 1]), parsed.notation), "#03f")
  assert.equal(F.format(C.make("srgb", [0.5, 0.5, 0.5]), parsed.notation), "#808080")
})

test("named colors keep their name when the edit has one, else fall back", () => {
  const parsed = P.parse("red")
  assert.equal(F.format(C.make("srgb", [0, 0, 1]), parsed.notation), "blue")
  assert.equal(F.format(C.make("srgb", [0.1, 0.2, 0.3]), parsed.notation), "#1a334d")
  assert.equal(F.format(C.make("srgb", [0.1, 0.2, 0.3]), parsed.notation, { fallback: "rgb" }), "rgb(26 51 77)")
})

test("sRGB notations are gamut mapped; wide-gamut ones keep the value", () => {
  const wide = C.make("oklch", [0.7, 0.35, 150])
  assert.match(F.formatAs(wide, "hex"), /^#[0-9a-f]{6}$/)
  assert.match(F.formatAs(wide, "rgb"), /^rgb\(\d+ \d+ \d+\)$/)
  for (const value of F.formatAs(wide, "rgb").match(/\d+/g)) assert.ok(Number(value) <= 255)
  assert.equal(F.formatAs(wide, "oklch"), "oklch(70% 0.35 150)")
  // NF-7: what is shown parses back to the same color.
  for (const notation of F.NOTATIONS) {
    const text = F.formatAs(C.make("srgb", [0.2, 0.5, 0.9], 0.5), notation.id)
    const back = P.parse(text, { qtArgb: notation.id === "qthex" })
    assert.ok(back, `${notation.id}: ${text}`)
    assert.ok(C.deltaEOK(back.color, C.make("srgb", [0.2, 0.5, 0.9])) < 0.003, `${notation.id}: ${text}`)
    if (notation.id !== "named") assert.ok(Math.abs(back.color.alpha - 0.5) < 0.003, `${notation.id} alpha: ${text}`)
  }
})

test("default precision (F-2.3) and the input's own precision", () => {
  const blue = C.make("srgb", [59 / 255, 130 / 255, 246 / 255])
  assert.equal(F.formatAs(blue, "oklch"), "oklch(62.31% 0.188 259.8)")
  assert.equal(F.formatAs(blue, "hex"), "#3b82f6")
  assert.equal(F.formatAs(blue, "rgb"), "rgb(59 130 246)")
  assert.equal(F.formatAs(blue, "qthex"), "#ff3b82f6")
  assert.equal(F.formatAs(blue, "int"), "0xff3b82f6")
  assert.equal(F.formatAs(blue, "hypr"), "rgba(3b82f6ff)")
  assert.equal(F.formatAs(blue, "vec"), "vec4(0.231, 0.51, 0.965, 1.0)")
  // More decimals in, more decimals out.
  const precise = P.parse("oklch(0.62308 0.18801 259.81453)")
  assert.equal(F.format(precise.color, precise.notation), "oklch(0.62308 0.18801 259.81453)")
  assert.equal(F.number(-0.00001, 2), "0")
  assert.equal(F.number(0.5, 2, false), ".5")
})

test("nameOf names opaque CSS colors only", () => {
  assert.equal(F.nameOf(P.parse("#ff0000").color), "red")
  assert.equal(F.nameOf(P.parse("rgb(102 51 153)").color), "rebeccapurple")
  assert.equal(F.nameOf(P.parse("#3b82f6").color), "")
  assert.equal(F.nameOf(P.parse("#ff000080").color), "")
})
