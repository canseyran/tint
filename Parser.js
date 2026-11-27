.pragma library
.import "ColorMath.js" as ColorMath
.import "Names.js" as Names

// Text -> color + notation descriptor (F-1.2, F-1.5, F-2).
//
// parse(text, options) returns { color, notation, ambiguous } or null.
//
// `color` is a ColorMath color in the notation's own space (an HSL input
// stays HSL, so editing its hue and formatting it back loses nothing).
// `notation` records everything Format.js needs to hand the color back the
// way it came in (F-2.2): the family (`kind`), the function name as typed,
// commas or spaces, hex case, short hex, which channels were percentages,
// how many decimals each had, `none` components, hue units, and the text
// around the color (`before`, `after`) when the clipboard held a CSS
// declaration or a Tailwind class (F-1.5).
//
// `ambiguous` is true for 8-digit "#" hex, which reads as CSS #RRGGBBAA
// unless options.qtArgb asks for Qt's #AARRGGBB (F-2.1).
//
// Notation kinds:
//   hex    #rgb #rgba #rrggbb #rrggbbaa, bare rrggbb       (argb: Qt order)
//   rgb hsl hwb lab lch oklab oklch                      CSS functions
//   color  color(srgb | srgb-linear | display-p3 | xyz… …)
//   named  CSS named colors and transparent
//   qtrgba Qt.rgba(r, g, b, a)
//   hypr   Hyprland rgba(rrggbbaa) / rgb(rrggbb)
//   int    0xRRGGBB / 0xAARRGGBB
//   floats (0.23, 0.51, 0.96) and vec3/vec4(...)          0..1 per channel
//   bytes  59, 130, 246                                   0..255 per channel

var NUMBER = "[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?"
var NUMBER_RE = new RegExp("^(" + NUMBER + ")(%|deg|grad|rad|turn)?$", "i")

var FUNCTIONS = ["rgb", "rgba", "hsl", "hsla", "hwb", "lab", "lch", "oklab", "oklch", "color"]
var COLOR_SPACES = ["srgb", "srgb-linear", "display-p3", "xyz", "xyz-d65", "xyz-d50"]

// What 100% means for each component of each CSS function (CSS Color 4).
var PERCENT_SCALE = {
  rgb: [1, 1, 1], hsl: [1, 100, 100], hwb: [1, 100, 100],
  lab: [100, 125, 125], lch: [100, 150, 1], oklab: [1, 0.4, 0.4], oklch: [1, 0.4, 1], color: [1, 1, 1]
}

var HUE_UNITS = { deg: 1, grad: 360 / 400, rad: 180 / Math.PI, turn: 360 }

function decimalsOf(token) {
  var match = /\.(\d+)/.exec(token)
  if (!match || /e/i.test(token)) return 0
  return match[1].length
}

// One numeric token: { value, unit, decimals, none, leadingDot } or null.
function readNumber(token) {
  if (/^none$/i.test(token)) return { value: NaN, unit: "", decimals: 0, none: true, leadingDot: false }
  var match = NUMBER_RE.exec(token)
  if (!match) return null
  return {
    value: parseFloat(match[1]), unit: (match[2] || "").toLowerCase(), decimals: decimalsOf(match[1]),
    none: false, leadingDot: /^[+-]?\./.test(match[1])
  }
}

function blankNotation(kind) {
  return {
    kind: kind, name: "", commas: false, separator: ", ", upper: false, prefix: "", short: false,
    argb: false, hasAlpha: false, alphaPercent: false, leadingZero: true,
    percent: [false, false, false], decimals: [-1, -1, -1, -1], none: [false, false, false, false],
    hueUnit: "", space: "", parens: false, before: "", after: ""
  }
}

// ------------------------------------------------------------------- hex

function hexDigitsCase(digits) {
  return /[A-F]/.test(digits) && !/[a-f]/.test(digits)
}

function parseHex(text, options) {
  var match = /^(#|0x)?([0-9a-f]{3,8})$/i.exec(text)
  if (!match) return null
  var prefix = match[1] || ""
  var digits = match[2]
  var count = digits.length
  var isInt = /^0x$/i.test(prefix)
  if (isInt ? (count !== 6 && count !== 8) : (count === 5 || count === 7)) return null
  // A bare value must be six hex digits that are not all decimal digits
  // ("123456" is more likely a number), unless it has a letter.
  if (prefix === "" && (count !== 6 || !/[a-f]/i.test(digits))) return null
  var notation = blankNotation(isInt ? "int" : "hex")
  notation.prefix = prefix
  notation.upper = hexDigitsCase(digits)
  if (count === 3 || count === 4) {
    notation.short = true
    digits = digits.replace(/./g, function(digit) { return digit + digit })
  }
  var argb = digits.length === 8 && (isInt || !!(options && options.qtArgb))
  notation.argb = argb || (isInt && digits.length === 6)
  notation.hasAlpha = digits.length === 8
  var bytes = []
  for (var i = 0; i < digits.length; i += 2) bytes.push(parseInt(digits.substr(i, 2), 16))
  var alpha = 1
  if (bytes.length === 4) {
    if (argb) alpha = bytes.shift() / 255
    else alpha = bytes.pop() / 255
  }
  return {
    color: ColorMath.fromRgb255(bytes[0], bytes[1], bytes[2], alpha),
    notation: notation,
    ambiguous: !isInt && digits.length === 8 && prefix === "#"
  }
}

// ------------------------------------------------------------ functions

// Splits a function's arguments: commas (legacy) or spaces with "/ alpha".
function splitArguments(inner) {
  inner = inner.trim()
  if (inner === "") return null
  if (inner.indexOf(",") !== -1) {
    if (inner.indexOf("/") !== -1) return null
    var parts = inner.split(",").map(function(part) { return part.trim() })
    for (var i = 0; i < parts.length; i++) if (parts[i] === "" || /\s/.test(parts[i])) return null
    var separator = /,\s/.test(inner) ? ", " : ","
    return { values: parts, commas: true, separator: separator, alpha: null }
  }
  var slash = inner.split("/")
  if (slash.length > 2) return null
  var values = slash[0].trim().split(/\s+/)
  var alpha = slash.length === 2 ? slash[1].trim() : null
  if (alpha !== null && (alpha === "" || /\s/.test(alpha))) return null
  return { values: values, commas: false, separator: " ", alpha: alpha }
}

function readAlpha(token, notation) {
  var number = readNumber(token)
  if (!number || (number.unit !== "" && number.unit !== "%")) return null
  notation.hasAlpha = true
  notation.alphaPercent = number.unit === "%"
  notation.decimals[3] = number.decimals
  notation.none[3] = number.none
  if (number.leadingDot) notation.leadingZero = false
  if (number.none) return NaN
  return ColorMath.clamp01(number.unit === "%" ? number.value / 100 : number.value)
}

function parseFunction(text) {
  var match = /^([a-z][a-z-]*)\s*\(([^()]*)\)$/i.exec(text)
  if (!match) return null
  var name = match[1]
  var lower = name.toLowerCase()
  if (FUNCTIONS.indexOf(lower) === -1) return null
  var family = lower === "rgba" ? "rgb" : lower === "hsla" ? "hsl" : lower
  var args = splitArguments(match[2])
  if (!args) return null
  var notation = blankNotation(family)
  notation.name = name
  notation.commas = args.commas
  notation.separator = args.separator
  var values = args.values.slice()
  var space = ""
  if (family === "color") {
    if (args.commas) return null
    space = String(values.shift() || "").toLowerCase()
    if (COLOR_SPACES.indexOf(space) === -1) return null
    notation.space = values.length ? args.values[0] : space
  }
  var alphaToken = args.alpha
  if (args.commas) {
    // Legacy syntax: only rgb()/hsl() (and their -a forms) take commas.
    if (family !== "rgb" && family !== "hsl") return null
    if (values.length === 4) alphaToken = values.pop()
  }
  if (values.length !== 3) return null

  var scale = PERCENT_SCALE[family]
  var hueIndex = family === "hsl" || family === "hwb" ? 0 : family === "lch" || family === "oklch" ? 2 : -1
  var coords = []
  for (var i = 0; i < 3; i++) {
    var number = readNumber(values[i])
    if (!number) return null
    if (number.none && args.commas) return null
    notation.none[i] = number.none
    notation.decimals[i] = number.decimals
    if (number.leadingDot) notation.leadingZero = false
    var value = number.value
    if (i === hueIndex) {
      if (number.unit === "%") return null
      if (number.unit !== "") {
        notation.hueUnit = number.unit
        value = value * HUE_UNITS[number.unit]
      }
    } else if (number.unit === "%") {
      notation.percent[i] = true
      value = value / 100 * scale[i]
    } else if (number.unit !== "") {
      return null
    } else if (family === "rgb") {
      value = value / 255
    }
    coords.push(value)
  }
  var alpha = 1
  if (alphaToken !== null && alphaToken !== undefined) {
    alpha = readAlpha(alphaToken, notation)
    if (alpha === null) return null
  }
  var colorSpace = family === "rgb" ? "srgb" : family === "color" ? (space === "xyz" ? "xyz-d65" : space) : family
  return { color: ColorMath.make(colorSpace, coords, alpha), notation: notation, ambiguous: false }
}

// Hyprland: rgba(rrggbbaa) and rgb(rrggbb).
function parseHyprland(text) {
  var match = /^(rgba?)\(\s*([0-9a-f]{6}|[0-9a-f]{8})\s*\)$/i.exec(text)
  if (!match) return null
  var withAlpha = match[1].toLowerCase() === "rgba"
  if (withAlpha !== (match[2].length === 8)) return null
  var digits = match[2]
  var notation = blankNotation("hypr")
  notation.name = match[1]
  notation.upper = hexDigitsCase(digits)
  notation.hasAlpha = withAlpha
  var bytes = []
  for (var i = 0; i < digits.length; i += 2) bytes.push(parseInt(digits.substr(i, 2), 16))
  return { color: ColorMath.fromRgb255(bytes[0], bytes[1], bytes[2], withAlpha ? bytes[3] / 255 : 1), notation: notation, ambiguous: false }
}

// Qt.rgba(r, g, b, a), vec3/vec4(...), and bare tuples.
function parseTuple(text) {
  var name = ""
  var inner = text
  var parens = false
  var call = /^(Qt\.rgba|vec[34])\s*\(([^()]*)\)$/i.exec(text)
  if (call) {
    name = call[1]
    inner = call[2]
  } else if (/^\(([^()]*)\)$/.test(text)) {
    inner = text.slice(1, -1)
    parens = true
  }
  if (inner.indexOf(",") === -1) return null
  var tokens = inner.split(",").map(function(part) { return part.trim() })
  if (tokens.length < 3 || tokens.length > 4) return null
  var numbers = []
  for (var i = 0; i < tokens.length; i++) {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)f?$/i.test(tokens[i])) return null
    numbers.push({ value: parseFloat(tokens[i]), decimals: decimalsOf(tokens[i]), dot: tokens[i].indexOf(".") !== -1, suffix: /f$/i.test(tokens[i]) })
  }
  var lowerName = name.toLowerCase()
  if (lowerName === "vec3" && numbers.length !== 3) return null
  if (lowerName === "vec4" && numbers.length !== 4) return null
  var rgb = numbers.slice(0, 3)
  var floats = name !== "" || (rgb.some(function(entry) { return entry.dot }) && rgb.every(function(entry) { return entry.value >= 0 && entry.value <= 1 }))
  if (!floats && !rgb.every(function(entry) { return !entry.dot && entry.value >= 0 && entry.value <= 255 })) return null

  var kind = lowerName === "qt.rgba" ? "qtrgba" : floats ? "floats" : "bytes"
  var notation = blankNotation(kind)
  notation.name = name
  notation.parens = parens
  notation.separator = /,\s/.test(inner) ? ", " : ","
  notation.suffix = numbers.some(function(entry) { return entry.suffix }) ? "f" : ""
  for (var index = 0; index < numbers.length; index++) {
    notation.decimals[index] = numbers[index].decimals
    if (/^[+-]?\./.test(tokens[index])) notation.leadingZero = false
  }
  var scale = floats ? 1 : 255
  var alpha = 1
  if (numbers.length === 4) {
    notation.hasAlpha = true
    var last = numbers[3]
    // A byte tuple's alpha is 0..1 when it has a decimal point, else 0..255.
    notation.alphaPercent = false
    notation.byteAlpha = !floats && !last.dot && last.value > 1
    alpha = ColorMath.clamp01(notation.byteAlpha ? last.value / 255 : last.value)
  }
  return { color: ColorMath.make("srgb", [rgb[0].value / scale, rgb[1].value / scale, rgb[2].value / scale], alpha), notation: notation, ambiguous: false }
}

function parseNamed(text) {
  var lower = text.toLowerCase()
  var notation = blankNotation("named")
  notation.name = text
  if (lower === "transparent") return { color: ColorMath.make("srgb", [0, 0, 0], 0), notation: notation, ambiguous: false }
  var hex = Names.NAMED[lower]
  if (!hex) return null
  var bytes = [0, 2, 4].map(function(at) { return parseInt(hex.substr(at, 2), 16) })
  return { color: ColorMath.fromRgb255(bytes[0], bytes[1], bytes[2], 1), notation: notation, ambiguous: false }
}

// A bare color, no surrounding text.
function parseBare(text, options) {
  return parseHex(text, options) || parseHyprland(text) || parseFunction(text) || parseTuple(text) || parseNamed(text)
}

// ------------------------------------------------------------- leniency

// Text allowed before a color (F-1.5): quotes, a CSS property or custom
// property with its colon, an assignment (`accent = `), a Tailwind utility
// opening its arbitrary value (`hover:bg-[`). After it: the matching `]`,
// quotes, `!important`, `;` or `,`.
var BEFORE_RE = /^\s*(?:["'`]\s*)?(?:(?:--)?[A-Za-z_][\w.-]*\s*[:=]\s*(?:["'`]\s*)?|(?:[\w-]+:)*[\w-]+-\[)?$/
var AFTER_RE = /^\]?\s*(?:!important\s*)?["'`]?\s*[;,]?\s*["'`]?\s*$/i

function candidates(text) {
  var out = []
  var patterns = [
    /(?:Qt\.rgba|vec[34]|[a-z][a-z-]*)\s*\([^()]*\)/gi,
    /\([^()]*\)/g,
    /(?:#|0x)[0-9a-f]{3,8}\b/gi,
    /\b[0-9a-f]{6}\b/gi,
    /\b[a-z]+\b/gi
  ]
  for (var which = 0; which < patterns.length; which++) {
    var match
    patterns[which].lastIndex = 0
    while ((match = patterns[which].exec(text)) !== null) out.push({ index: match.index, text: match[0] })
  }
  return out
}

function parse(input, options) {
  if (input === null || input === undefined) return null
  var text = String(input)
  if (text.length > 400 || text.indexOf("\n") !== text.lastIndexOf("\n")) return null
  var trimmed = text.trim()
  if (trimmed === "") return null
  var whole = parseBare(trimmed, options)
  if (whole) return whole
  // A bare tuple may carry a trailing ";" or ",".
  var tuple = /^(.*?)(\s*[;,]\s*)$/.exec(trimmed)
  var found = tuple ? parseTuple(tuple[1]) : null
  if (found) {
    found.notation.after = tuple[2]
    return found
  }
  var list = candidates(trimmed)
  for (var i = 0; i < list.length; i++) {
    var before = trimmed.slice(0, list[i].index)
    var after = trimmed.slice(list[i].index + list[i].text.length)
    if (!BEFORE_RE.test(before) || !AFTER_RE.test(after)) continue
    // A Tailwind "[" needs its "]", and the other way round.
    if (/\[$/.test(before) !== /^\]/.test(after)) continue
    found = parseBare(list[i].text, options)
    if (!found) continue
    found.notation.before = before
    found.notation.after = after
    return found
  }
  return null
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { parse: parse, parseBare: parseBare, blankNotation: blankNotation, HUE_UNITS: HUE_UNITS, PERCENT_SCALE: PERCENT_SCALE }
}
