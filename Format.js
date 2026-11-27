.pragma library
.import "ColorMath.js" as ColorMath
.import "Names.js" as Names
.import "Parser.js" as Parser

// Color + notation descriptor -> text (F-2.2, F-2.3, NF-7).
//
// format(color, notation) writes the color the way the notation came in:
// same family, function name, commas or spaces, hex case and length, which
// channels were percentages, hue unit, `none` components, and at least the
// precision the input had (never less than the defaults below, so a small
// nudge still shows). Trailing zeros are trimmed. The text around the color
// in the original input (a CSS declaration, a Tailwind class) is kept unless
// `bare` is set.
//
// Notations bound to sRGB (hex, rgb, hsl, hwb, Qt, Hyprland, integers,
// tuples, names) are gamut mapped first (CSS Color 4), so what is shown is
// what gets copied; lab/lch/oklab/oklch/color() keep wide-gamut values.
//
// NOTATIONS lists every notation the window shows (F-3.3) with a fresh
// descriptor for each, so any color can be written in any of them.

// Default decimals per component: [c0, c1, c2] for numbers, percentages,
// and alpha (number, percentage). F-2.3: oklch L 2 decimals as a
// percentage, C 3, H 1; hex is always exact 8-bit.
var DECIMALS = {
  rgb:    { number: [0, 0, 0], percent: [1, 1, 1] },
  hsl:    { number: [1, 1, 1], percent: [1, 1, 1] },
  hwb:    { number: [1, 1, 1], percent: [1, 1, 1] },
  lab:    { number: [2, 2, 2], percent: [2, 2, 2] },
  lch:    { number: [2, 2, 1], percent: [2, 2, 1] },
  oklab:  { number: [4, 3, 3], percent: [2, 2, 2] },
  oklch:  { number: [4, 3, 1], percent: [2, 2, 1] },
  color:  { number: [4, 4, 4], percent: [2, 2, 2] },
  qtrgba: { number: [3, 3, 3], percent: [3, 3, 3] },
  floats: { number: [3, 3, 3], percent: [3, 3, 3] },
  bytes:  { number: [0, 0, 0], percent: [0, 0, 0] }
}
var ALPHA_DECIMALS = { number: 3, percent: 1 }

var SRGB_BOUND = { hex: true, rgb: true, hsl: true, hwb: true, named: true, qtrgba: true, hypr: true, int: true, floats: true, bytes: true }

var SPACE_OF = { rgb: "srgb", hsl: "hsl", hwb: "hwb", lab: "lab", lch: "lch", oklab: "oklab", oklch: "oklch" }

// The notations of the F-3.3 list, in order. `id` doubles as the settings
// value for the default output format (F-9.6).
var NOTATIONS = [
  { id: "hex", label: "hex" },
  { id: "rgb", label: "rgb" },
  { id: "hsl", label: "hsl" },
  { id: "hwb", label: "hwb" },
  { id: "oklch", label: "oklch" },
  { id: "oklab", label: "oklab" },
  { id: "lch", label: "lch" },
  { id: "lab", label: "lab" },
  { id: "p3", label: "display-p3" },
  { id: "qthex", label: "qt #argb" },
  { id: "qtrgba", label: "Qt.rgba" },
  { id: "hypr", label: "hyprland" },
  { id: "int", label: "0xargb" },
  { id: "vec", label: "vec4" },
  { id: "floats", label: "floats" },
  { id: "bytes", label: "0-255" },
  { id: "named", label: "name" }
]

// The label of one of the NOTATIONS ids (the id itself when unknown).
function notationLabel(id) {
  for (var i = 0; i < NOTATIONS.length; i++) if (NOTATIONS[i].id === id) return NOTATIONS[i].label
  return id
}

// A fresh descriptor for one of the NOTATIONS ids.
function notationFor(id) {
  var notation
  switch (id) {
  case "hex": notation = Parser.blankNotation("hex"); notation.prefix = "#"; return notation
  case "qthex": notation = Parser.blankNotation("hex"); notation.prefix = "#"; notation.argb = true; notation.hasAlpha = true; return notation
  case "int": notation = Parser.blankNotation("int"); notation.prefix = "0x"; notation.argb = true; notation.hasAlpha = true; return notation
  case "p3": notation = Parser.blankNotation("color"); notation.name = "color"; notation.space = "display-p3"; return notation
  case "qtrgba": notation = Parser.blankNotation("qtrgba"); notation.name = "Qt.rgba"; notation.hasAlpha = true; return notation
  case "hypr": notation = Parser.blankNotation("hypr"); notation.name = "rgba"; notation.hasAlpha = true; return notation
  case "vec": notation = Parser.blankNotation("floats"); notation.name = "vec4"; notation.hasAlpha = true; return notation
  case "floats": notation = Parser.blankNotation("floats"); notation.parens = true; return notation
  case "bytes": notation = Parser.blankNotation("bytes"); return notation
  case "named": return Parser.blankNotation("named")
  }
  notation = Parser.blankNotation(id)
  notation.name = id
  return notation
}

// ----------------------------------------------------------------- numbers

// `value` rounded to `decimals`, trailing zeros trimmed, no "-0".
function number(value, decimals, leadingZero) {
  var factor = Math.pow(10, decimals)
  var rounded = Math.round(value * factor) / factor
  if (rounded === 0) rounded = 0
  var text = rounded.toFixed(decimals)
  if (text.indexOf(".") !== -1) text = text.replace(/0+$/, "").replace(/\.$/, "")
  if (text === "-0") text = "0"
  if (leadingZero === false) text = text.replace(/^(-?)0\./, "$1.")
  return text
}

function decimalsFor(notation, index, percent) {
  var table = DECIMALS[notation.kind]
  var fallback = table ? (percent ? table.percent : table.number)[index] : 3
  return Math.max(fallback, notation.decimals[index] >= 0 ? notation.decimals[index] : 0)
}

function alphaDecimals(notation) {
  var fallback = notation.alphaPercent ? ALPHA_DECIMALS.percent : ALPHA_DECIMALS.number
  return Math.max(fallback, notation.decimals[3] >= 0 ? notation.decimals[3] : 0)
}

// The alpha as it will be written, or "" when the notation leaves it out.
function alphaText(alpha, notation) {
  if (ColorMath.isMissing(alpha) && notation.none[3]) return "none"
  alpha = ColorMath.clamp01(alpha)
  var decimals = alphaDecimals(notation)
  var shown = notation.alphaPercent ? number(alpha * 100, decimals) + "%" : number(alpha, decimals, notation.leadingZero)
  var isOpaque = notation.alphaPercent ? shown === "100%" : shown === "1"
  if (!notation.hasAlpha && isOpaque) return ""
  return shown
}

// Keeps the case pattern of `typed` (e.g. "RGB") on `wanted` ("rgba").
function sameCase(typed, wanted) {
  if (typed && typed === typed.toUpperCase() && typed !== typed.toLowerCase()) return wanted.toUpperCase()
  return wanted
}

function hexDigits(values, upper) {
  var text = values.map(ColorMath.hexByte).join("")
  return upper ? text.toUpperCase() : text
}

// ----------------------------------------------------------------- writers

function writeHex(color, notation) {
  var rgb = ColorMath.toRgb255(color)
  var alpha = Math.round(ColorMath.clamp01(color.alpha) * 255)
  var withAlpha = notation.hasAlpha || alpha < 255
  var bytes = withAlpha ? (notation.argb ? [alpha].concat(rgb) : rgb.concat([alpha])) : rgb
  var digits = hexDigits(bytes, notation.upper)
  // Short form only for CSS order, when every byte has two equal digits.
  var canShorten = notation.short && !notation.argb && /^(?:([0-9a-f])\1)+$/i.test(digits)
  if (canShorten) digits = digits.replace(/(.)\1/g, "$1")
  return (notation.kind === "int" ? (notation.prefix || "0x") : notation.prefix) + digits
}

function writeHyprland(color, notation) {
  var rgb = ColorMath.toRgb255(color)
  var alpha = Math.round(ColorMath.clamp01(color.alpha) * 255)
  var withAlpha = notation.hasAlpha || alpha < 255
  var name = sameCase(notation.name, withAlpha ? "rgba" : "rgb")
  return name + "(" + hexDigits(withAlpha ? rgb.concat([alpha]) : rgb, notation.upper) + ")"
}

// The CSS name of an opaque color, or "" when it has none.
function nameOf(color) {
  if (Math.round(ColorMath.clamp01(color.alpha) * 255) !== 255) return ""
  return Names.BY_HEX[hexDigits(ColorMath.toRgb255(color), false)] || ""
}

function writeNamed(color, notation, fallbackId) {
  var rgb = ColorMath.toRgb255(color)
  if (ColorMath.clamp01(color.alpha) === 0 && notation.name.toLowerCase() === "transparent" && rgb.join() === "0,0,0") return notation.name
  var name = nameOf(color)
  // The same color under the name as typed (RebeccaPurple, grey).
  if (name && Names.NAMED[notation.name.toLowerCase()] === Names.NAMED[name]) return notation.name
  if (name) return sameCase(notation.name, name)
  return writeColor(color, notationFor(fallbackId || "hex"))
}

// GLSL and float tuples keep a decimal point ("1.0", not "1"): a bare 1 is
// an int in GLSL and in many languages' tuples.
function floatText(value, decimals, notation) {
  var text = number(value, decimals, notation.leadingZero)
  if (notation.kind === "floats" && text.indexOf(".") === -1) text += ".0"
  return text + (notation.suffix || "")
}

function writeTuple(color, notation) {
  var srgb = ColorMath.toGamut(color, "srgb").coords
  var bytes = notation.kind === "bytes"
  var values = []
  for (var i = 0; i < 3; i++)
    values.push(bytes ? String(Math.round(srgb[i] * 255)) : floatText(srgb[i], decimalsFor(notation, i, false), notation))
  var alpha = ColorMath.clamp01(color.alpha)
  var name = notation.name
  var lower = name.toLowerCase()
  var withAlpha = notation.hasAlpha || Math.round(alpha * 1000) < 1000 || lower === "qt.rgba"
  if (lower === "vec3" && withAlpha) name = sameCase(name, "vec4")
  if (lower === "vec4") withAlpha = true
  if (withAlpha) {
    var decimals = Math.max(3, notation.decimals[3] >= 0 ? notation.decimals[3] : 0)
    values.push(bytes && notation.byteAlpha ? String(Math.round(alpha * 255)) : bytes ? number(alpha, decimals, notation.leadingZero) : floatText(alpha, decimals, notation))
  }
  var body = values.join(notation.separator || ", ")
  if (name !== "") return name + "(" + body + ")"
  return notation.parens ? "(" + body + ")" : body
}

// CSS functions: rgb hsl hwb lab lch oklab oklch color().
function writeFunction(color, notation) {
  var family = notation.kind
  var space = family === "color" ? (notation.space.toLowerCase() === "xyz" ? "xyz-d65" : notation.space.toLowerCase()) : SPACE_OF[family]
  var source = SRGB_BOUND[family] && !ColorMath.inGamut(color, "srgb") ? ColorMath.toGamut(color, "srgb") : color
  var coords = ColorMath.convert(source, space).coords
  var scale = Parser.PERCENT_SCALE[family]
  var hueIndex = family === "hsl" || family === "hwb" ? 0 : family === "lch" || family === "oklch" ? 2 : -1
  var parts = []
  for (var i = 0; i < 3; i++) {
    var value = coords[i]
    if (ColorMath.isMissing(value)) {
      parts.push(notation.none[i] && !notation.commas ? "none" : "0")
      continue
    }
    if (i === hueIndex) {
      value = ((value % 360) + 360) % 360
      var unit = notation.hueUnit
      if (unit && unit !== "deg") value = value / Parser.HUE_UNITS[unit]
      parts.push(number(value, decimalsFor(notation, i, false) + (unit === "rad" || unit === "turn" ? 3 : 0), notation.leadingZero) + unit)
      continue
    }
    var percent = notation.percent[i] || (family === "oklch" || family === "oklab") && i === 0 && notation.decimals[0] < 0
    // HSL and HWB write saturation, lightness, whiteness and blackness as
    // percentages unless the input had plain numbers (CSS Color 4 allows both).
    if ((family === "hsl" || family === "hwb") && notation.decimals[i] < 0) percent = true
    if ((family === "hsl" || family === "hwb") && notation.commas) percent = true
    if (percent) parts.push(number(value / scale[i] * 100, decimalsFor(notation, i, true), notation.leadingZero) + "%")
    else if (family === "rgb") parts.push(number(value * 255, decimalsFor(notation, i, false), notation.leadingZero))
    else parts.push(number(value, decimalsFor(notation, i, false), notation.leadingZero))
  }
  var alpha = alphaText(color.alpha, notation)
  var name = notation.name || family
  if (notation.commas) {
    if (alpha !== "") {
      parts.push(alpha)
      if (name.toLowerCase() === "rgb" || name.toLowerCase() === "hsl") name = sameCase(name, name.toLowerCase() + "a")
    }
    return name + "(" + parts.join(notation.separator) + ")"
  }
  var body = family === "color" ? notation.space + " " + parts.join(" ") : parts.join(" ")
  return name + "(" + body + (alpha !== "" ? " / " + alpha : "") + ")"
}

function writeColor(color, notation, fallbackId) {
  switch (notation.kind) {
  case "hex":
  case "int": return writeHex(color, notation)
  case "hypr": return writeHyprland(color, notation)
  case "named": return writeNamed(color, notation, fallbackId)
  case "qtrgba":
  case "floats":
  case "bytes": return writeTuple(color, notation)
  }
  return writeFunction(color, notation)
}

// The color as text in `notation`. options: { bare: true } leaves out the
// text that surrounded the color in the input; { fallback: id } is the
// notation a named color falls back to when the edit has no name.
function format(color, notation, options) {
  var text = writeColor(color, notation, options && options.fallback)
  if (options && options.bare) return text
  return (notation.before || "") + text + (notation.after || "")
}

// The color in one of the NOTATIONS ids.
function formatAs(color, id, options) {
  return writeColor(color, notationFor(id), options && options.fallback)
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { format: format, formatAs: formatAs, nameOf: nameOf, notationFor: notationFor, notationLabel: notationLabel, number: number, NOTATIONS: NOTATIONS }
}
