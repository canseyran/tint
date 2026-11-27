"use strict"
// F-1.5, F-2: every notation parses to the right color and notation.
const test = require("node:test")
const assert = require("node:assert/strict")
const load = require("./load")
const P = load("Parser.js")
const C = load("ColorMath.js")

function rgbOf(text, options) {
  const parsed = P.parse(text, options)
  assert.ok(parsed, `parses: ${text}`)
  return C.toRgb255(parsed.color).concat([Math.round(parsed.color.alpha * 1000) / 1000])
}

test("hex in every length, with or without #", () => {
  assert.deepEqual(rgbOf("#3b82f6"), [59, 130, 246, 1])
  assert.deepEqual(rgbOf("#3B82F6"), [59, 130, 246, 1])
  assert.deepEqual(rgbOf("#fff"), [255, 255, 255, 1])
  assert.deepEqual(rgbOf("#0008"), [0, 0, 0, 0.533])
  assert.deepEqual(rgbOf("#3b82f680"), [59, 130, 246, 0.502])
  assert.deepEqual(rgbOf("3b82f6"), [59, 130, 246, 1])
  assert.equal(P.parse("#12345"), null)
  assert.equal(P.parse("123456"), null, "six decimal digits are a number")
  assert.equal(P.parse("#ggg"), null)
})

test("#RRGGBBAA vs Qt's #AARRGGBB (F-2.1)", () => {
  const css = P.parse("#801e1e2e")
  assert.equal(css.ambiguous, true)
  assert.deepEqual(rgbOf("#801e1e2e"), [128, 30, 30, 0.180])
  assert.deepEqual(rgbOf("#801e1e2e", { qtArgb: true }), [30, 30, 46, 0.502])
  assert.equal(P.parse("#801e1e2e", { qtArgb: true }).notation.argb, true)
  assert.equal(P.parse("#1e1e2e").ambiguous, false)
})

test("CSS rgb()/rgba(): commas, spaces, slash alpha, percentages", () => {
  assert.deepEqual(rgbOf("rgb(59 130 246)"), [59, 130, 246, 1])
  assert.deepEqual(rgbOf("rgb(59, 130, 246)"), [59, 130, 246, 1])
  assert.deepEqual(rgbOf("rgba(0,0,0,.4)"), [0, 0, 0, 0.4])
  assert.deepEqual(rgbOf("rgb(59 130 246 / 50%)"), [59, 130, 246, 0.5])
  assert.deepEqual(rgbOf("rgb(100% 50% 0%)"), [255, 128, 0, 1])
  assert.deepEqual(rgbOf("RGB(59 130 246)"), [59, 130, 246, 1])
  const notation = P.parse("rgba(0,0,0,.4)").notation
  assert.equal(notation.commas, true)
  assert.equal(notation.separator, ",")
  assert.equal(notation.leadingZero, false)
  assert.equal(notation.hasAlpha, true)
  assert.equal(P.parse("rgb(1, 2 3)"), null)
  assert.equal(P.parse("rgb(1, 2, 3 / 1)"), null)
  assert.equal(P.parse("rgb(1 2)"), null)
})

test("hsl, hwb, hue units", () => {
  assert.deepEqual(rgbOf("hsl(217 91% 60%)"), [60, 131, 246, 1])
  assert.deepEqual(rgbOf("hsla(217, 91%, 60%, 0.5)"), [60, 131, 246, 0.5])
  assert.deepEqual(rgbOf("hsl(0.5turn 100% 50%)"), [0, 255, 255, 1])
  assert.deepEqual(rgbOf("hsl(200grad 100% 50%)"), [0, 255, 255, 1])
  assert.deepEqual(rgbOf("hsl(3.14159265rad 100% 50%)"), [0, 255, 255, 1])
  assert.deepEqual(rgbOf("hwb(0 0% 0%)"), [255, 0, 0, 1])
  assert.equal(P.parse("hsl(0.5turn 50% 50%)").notation.hueUnit, "turn")
  assert.equal(P.parse("hsl(10% 50% 50%)"), null)
})

test("lab, lch, oklab, oklch with numbers, percentages and none", () => {
  assert.deepEqual(rgbOf("lab(54.29 80.8 69.89)"), [255, 0, 0, 1])
  assert.deepEqual(rgbOf("lch(54.29% 106.84 40.86)"), [255, 0, 0, 1])
  assert.deepEqual(rgbOf("oklab(0.628 0.2249 0.1258)"), [255, 0, 0, 1])
  assert.deepEqual(rgbOf("oklch(62.8% 0.2577 29.23)"), [255, 0, 0, 1])
  assert.deepEqual(rgbOf("oklch(0.6231 0.188 259.81)"), [59, 130, 246, 1])
  const none = P.parse("oklch(70% none 259)")
  assert.ok(Number.isNaN(none.color.coords[1]))
  assert.deepEqual(none.notation.none, [false, true, false, false])
  assert.equal(P.parse("oklch(62% 0.19 259)").color.space, "oklch")
  assert.equal(P.parse("oklch(62% 0.19 259)").notation.percent[0], true)
  // 100% chroma in oklch is 0.4, in lab a/b 125.
  assert.equal(P.parse("oklch(50% 50% 0)").color.coords[1], 0.2)
  assert.equal(P.parse("lab(50 100% 0)").color.coords[1], 125)
})

test("color(): srgb, srgb-linear, display-p3", () => {
  assert.deepEqual(rgbOf("color(srgb 1 0.5 0)"), [255, 128, 0, 1])
  assert.deepEqual(rgbOf("color(srgb 0.5 0.5 0.5 / 0.5)"), [128, 128, 128, 0.5])
  assert.equal(P.parse("color(display-p3 1 0 0)").color.space, "display-p3")
  assert.equal(P.parse("color(srgb-linear 0.2 0.2 0.2)").color.space, "srgb-linear")
  assert.equal(P.parse("color(rec2020 1 0 0)"), null)
})

test("named colors and transparent", () => {
  assert.deepEqual(rgbOf("rebeccapurple"), [102, 51, 153, 1])
  assert.deepEqual(rgbOf("RebeccaPurple"), [102, 51, 153, 1])
  assert.deepEqual(rgbOf("transparent"), [0, 0, 0, 0])
  assert.equal(P.parse("notacolor"), null)
  assert.equal(Object.keys(load("Names.js").NAMED).length, 148)
})

test("Qt, Hyprland and code notations", () => {
  assert.deepEqual(rgbOf("Qt.rgba(0.23, 0.51, 0.96, 1)"), [59, 130, 245, 1])
  assert.deepEqual(rgbOf("rgba(1e1e2eff)"), [30, 30, 46, 1])
  assert.deepEqual(rgbOf("rgb(1e1e2e)"), [30, 30, 46, 1])
  assert.equal(P.parse("rgba(1e1e2eff)").notation.kind, "hypr")
  assert.deepEqual(rgbOf("0xff1e1e2e"), [30, 30, 46, 1])
  assert.deepEqual(rgbOf("0x801e1e2e"), [30, 30, 46, 0.502])
  assert.deepEqual(rgbOf("0x1e1e2e"), [30, 30, 46, 1])
  assert.deepEqual(rgbOf("(0.23, 0.51, 0.96)"), [59, 130, 245, 1])
  assert.deepEqual(rgbOf("vec3(0.23, 0.51, 0.96)"), [59, 130, 245, 1])
  assert.deepEqual(rgbOf("vec4(0.2, 0.5, 0.9, 0.5)"), [51, 128, 230, 0.5])
  assert.deepEqual(rgbOf("59, 130, 246"), [59, 130, 246, 1])
  assert.deepEqual(rgbOf("(59, 130, 246, 128)"), [59, 130, 246, 0.502])
  assert.deepEqual(rgbOf("59, 130, 246, 0.5"), [59, 130, 246, 0.5])
  assert.equal(P.parse("59, 130, 246").notation.kind, "bytes")
  assert.equal(P.parse("(0.23, 0.51, 0.96)").notation.kind, "floats")
  assert.equal(P.parse("vec3(0.2, 0.5)"), null)
  assert.equal(P.parse("300, 0, 0"), null)
})

test("lenient input: declarations, Tailwind, quotes, whitespace (F-1.5)", () => {
  const cases = [
    ["color: #fff;", "color: ", ";"],
    ["--accent: oklch(62% 0.19 259);", "--accent: ", ";"],
    ["bg-[#1e1e2e]", "bg-[", "]"],
    ["hover:text-[rgb(1 2 3)]", "hover:text-[", "]"],
    ["  \"#ABCDEF\"  ", "\"", "\""],
    ["'#abc',", "'", "',"],
    ["color: red !important;", "color: ", " !important;"],
    ["accent = \"#78824b\"", "accent = \"", "\""],
    ["59, 130, 246;", "", ";"]
  ]
  for (const [text, before, after] of cases) {
    const parsed = P.parse(text)
    assert.ok(parsed, text)
    assert.equal(parsed.notation.before, before, text)
    assert.equal(parsed.notation.after, after, text)
  }
  for (const text of ["pay rent #fff", "the color is red", "bg-[#fff", "", "   ", null, "#fff\n#000\n#123"])
    assert.equal(P.parse(text), null, String(text))
})
