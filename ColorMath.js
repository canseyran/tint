.pragma library

// Tint's color math (NF-1), per CSS Color Level 4: sRGB, sRGB-linear,
// Display P3, XYZ (D65 and D50), CIE Lab/LCH, OKLab/OKLCH, HSL and HWB, plus
// the CSS Color 4 gamut mapping (binary search on OKLCH chroma with a deltaE
// OK just-noticeable difference). Not named Color.js: that collides with
// Commons.Color in QML.
//
// A color is a plain object { space, coords: [c0, c1, c2], alpha }. Coords
// are in the space's CSS reference ranges (sRGB/P3 0..1, Lab L 0..100,
// OKLab L 0..1, hue in degrees, HSL/HWB S/L/W/B 0..100). A component that is
// `none` (CSS "missing") is NaN: it reads as 0 in conversions, and a hue
// that carries no meaning (chroma 0) comes out of a conversion as NaN too.
//
// Every space converts through XYZ D65. "hsv" (the picker's hue,
// saturation and brightness, F-4.2) is not a CSS space but converts like HSL.
// No QML, no globals: tested in Node.

var SPACES = ["srgb", "srgb-linear", "display-p3", "xyz-d65", "xyz-d50", "lab", "lch", "oklab", "oklch", "hsl", "hwb", "hsv"]

// Polar spaces: index of the hue component.
var HUE_INDEX = { "lch": 2, "oklch": 2, "hsl": 0, "hwb": 0, "hsv": 0 }

// Below this chroma a hue carries no meaning (it is noise from the math).
var ACHROMATIC = { "lch": 0.0015, "oklch": 0.000004 }

function make(space, coords, alpha) {
  return { space: space, coords: [coords[0], coords[1], coords[2]], alpha: alpha === undefined ? 1 : alpha }
}

function clone(color) { return make(color.space, color.coords, color.alpha) }

// A missing (`none`, NaN) component reads as 0.
function num(value) { return value !== value ? 0 : value }

function isMissing(value) { return value !== value }

// ------------------------------------------------------------- matrices

function multiply(matrix, vector) {
  return [
    matrix[0][0] * vector[0] + matrix[0][1] * vector[1] + matrix[0][2] * vector[2],
    matrix[1][0] * vector[0] + matrix[1][1] * vector[1] + matrix[1][2] * vector[2],
    matrix[2][0] * vector[0] + matrix[2][1] * vector[1] + matrix[2][2] * vector[2]
  ]
}

// CSS Color 4, section 18 (sample code), rational forms.
var SRGB_TO_XYZ = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270]
]
var XYZ_TO_SRGB = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667]
]
var P3_TO_XYZ = [
  [608311 / 1250200, 189793 / 714400, 198249 / 1000160],
  [35783 / 156275, 247089 / 357200, 198249 / 2500400],
  [0 / 1, 32229 / 714400, 5220557 / 5000800]
]
var XYZ_TO_P3 = [
  [446124 / 178915, -333277 / 357830, -72051 / 178915],
  [-14852 / 17905, 63121 / 35810, 423 / 17905],
  [11844 / 330415, -50337 / 660830, 316169 / 330415]
]
// Bradford chromatic adaptation.
var D65_TO_D50 = [
  [1.0479297925449969, 0.022946870601609652, -0.05019226628920524],
  [0.02962780877005599, 0.9904344267538799, -0.017073799063418826],
  [-0.009243040646204504, 0.015055191490298152, 0.7518742814281371]
]
var D50_TO_D65 = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124]
]
// OKLab (Ottosson, with the CSS Color 4 recomputed XYZ <-> LMS matrices).
var XYZ_TO_LMS = [
  [0.8190224379967030, 0.3619062600528904, -0.1288737815209879],
  [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
  [0.0481771893596242, 0.2642395317527308, 0.6335478284694309]
]
var LMS_TO_XYZ = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.1122868032803170, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816]
]
var LMS_TO_OKLAB = [
  [0.2104542683093140, 0.7936177747023054, -0.0040720430116193],
  [1.9779985324311684, -2.4285922420485799, 0.4505937096174110],
  [0.0259040424655478, 0.7827717124575296, -0.8086757549230774]
]
var OKLAB_TO_LMS = [
  [1.0000000000000000, 0.3963377773761749, 0.2158037573099136],
  [1.0000000000000000, -0.1055613458156586, -0.0638541728258133],
  [1.0000000000000000, -0.0894841775298119, -1.2914855480194092]
]


var D50_WHITE = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585]

// ---------------------------------------------------- transfer functions

// The sRGB (and Display P3) transfer curve, extended to negative values.
function srgbToLinear(channel) {
  var magnitude = Math.abs(channel)
  if (magnitude <= 0.04045) return channel / 12.92
  return (channel < 0 ? -1 : 1) * Math.pow((magnitude + 0.055) / 1.055, 2.4)
}

function linearToSrgb(channel) {
  var magnitude = Math.abs(channel)
  if (magnitude <= 0.0031308) return 12.92 * channel
  return (channel < 0 ? -1 : 1) * (1.055 * Math.pow(magnitude, 1 / 2.4) - 0.055)
}

// ----------------------------------------------------- polar <-> rectangular

function toPolar(lightness, axisA, axisB, space) {
  var chroma = Math.sqrt(axisA * axisA + axisB * axisB)
  var hue = Math.atan2(axisB, axisA) * 180 / Math.PI
  if (hue < 0) hue += 360
  if (chroma < ACHROMATIC[space]) hue = NaN
  return [lightness, chroma, hue]
}

function fromPolar(lightness, chroma, hue) {
  var radians = num(hue) * Math.PI / 180
  return [lightness, chroma * Math.cos(radians), chroma * Math.sin(radians)]
}

// ------------------------------------------------------------- HSL / HWB

function hslToSrgb(hue, saturation, lightness) {
  hue = ((num(hue) % 360) + 360) % 360
  saturation = num(saturation) / 100
  lightness = num(lightness) / 100
  function channel(offset) {
    var sector = (offset + hue / 30) % 12
    var amount = saturation * Math.min(lightness, 1 - lightness)
    return lightness - amount * Math.max(-1, Math.min(sector - 3, 9 - sector, 1))
  }
  return [channel(0), channel(8), channel(4)]
}

function srgbToHsl(red, green, blue) {
  var max = Math.max(red, green, blue)
  var min = Math.min(red, green, blue)
  var hue = NaN
  var saturation = 0
  var lightness = (min + max) / 2
  var delta = max - min
  if (delta !== 0) {
    saturation = (lightness === 0 || lightness === 1) ? 0 : (max - lightness) / Math.min(lightness, 1 - lightness)
    if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0)
    else if (max === green) hue = (blue - red) / delta + 2
    else hue = (red - green) / delta + 4
    hue = hue * 60
  }
  // Out-of-gamut colors can give a negative saturation (CSS Color 4).
  if (saturation < 0) { hue = (num(hue) + 180) % 360; saturation = -saturation }
  if (hue >= 360) hue -= 360
  if (saturation < 1e-9) hue = NaN
  return [hue, saturation * 100, lightness * 100]
}

function hwbToSrgb(hue, whiteness, blackness) {
  whiteness = num(whiteness) / 100
  blackness = num(blackness) / 100
  if (whiteness + blackness >= 1) {
    var gray = whiteness / (whiteness + blackness)
    return [gray, gray, gray]
  }
  var rgb = hslToSrgb(hue, 100, 50)
  for (var i = 0; i < 3; i++) rgb[i] = rgb[i] * (1 - whiteness - blackness) + whiteness
  return rgb
}

function srgbToHwb(red, green, blue) {
  var hsl = srgbToHsl(red, green, blue)
  var whiteness = Math.min(red, green, blue)
  var blackness = 1 - Math.max(red, green, blue)
  return [whiteness + blackness >= 1 - 1e-9 ? NaN : hsl[0], whiteness * 100, blackness * 100]
}

function hsvToSrgb(hue, saturation, value) {
  hue = ((num(hue) % 360) + 360) % 360
  saturation = num(saturation) / 100
  value = num(value) / 100
  function channel(offset) {
    var sector = (offset + hue / 60) % 6
    return value - value * saturation * Math.max(0, Math.min(sector, 4 - sector, 1))
  }
  return [channel(5), channel(3), channel(1)]
}

function srgbToHsv(red, green, blue) {
  var max = Math.max(red, green, blue)
  var min = Math.min(red, green, blue)
  var hsl = srgbToHsl(red, green, blue)
  var saturation = max <= 0 ? 0 : (max - min) / max
  return [saturation < 1e-9 ? NaN : hsl[0], saturation * 100, max * 100]
}

// ------------------------------------------------------------- Lab (D50)

var LAB_E = 216 / 24389
var LAB_K = 24389 / 27

function xyzD50ToLab(xyz) {
  var scaled = []
  for (var i = 0; i < 3; i++) {
    var ratio = xyz[i] / D50_WHITE[i]
    scaled.push(ratio > LAB_E ? Math.cbrt(ratio) : (LAB_K * ratio + 16) / 116)
  }
  return [116 * scaled[1] - 16, 500 * (scaled[0] - scaled[1]), 200 * (scaled[1] - scaled[2])]
}

function labToXyzD50(lab) {
  var fy = (lab[0] + 16) / 116
  var fx = lab[1] / 500 + fy
  var fz = fy - lab[2] / 200
  var ratioX = Math.pow(fx, 3) > LAB_E ? Math.pow(fx, 3) : (116 * fx - 16) / LAB_K
  var ratioY = lab[0] > LAB_K * LAB_E ? Math.pow(fy, 3) : lab[0] / LAB_K
  var ratioZ = Math.pow(fz, 3) > LAB_E ? Math.pow(fz, 3) : (116 * fz - 16) / LAB_K
  return [ratioX * D50_WHITE[0], ratioY * D50_WHITE[1], ratioZ * D50_WHITE[2]]
}

// ---------------------------------------------------------------- OKLab

function xyzToOklab(xyz) {
  var lms = multiply(XYZ_TO_LMS, xyz)
  return multiply(LMS_TO_OKLAB, [Math.cbrt(lms[0]), Math.cbrt(lms[1]), Math.cbrt(lms[2])])
}

function oklabToXyz(oklab) {
  var lms = multiply(OKLAB_TO_LMS, oklab)
  return multiply(LMS_TO_XYZ, [lms[0] * lms[0] * lms[0], lms[1] * lms[1] * lms[1], lms[2] * lms[2] * lms[2]])
}

// ----------------------------------------------------------- conversion hub

function toXyz(space, coords) {
  var values = [num(coords[0]), num(coords[1]), num(coords[2])]
  switch (space) {
  case "xyz-d65": return values
  case "xyz-d50": return multiply(D50_TO_D65, values)
  case "srgb-linear": return multiply(SRGB_TO_XYZ, values)
  case "srgb": return multiply(SRGB_TO_XYZ, values.map(srgbToLinear))
  case "display-p3": return multiply(P3_TO_XYZ, values.map(srgbToLinear))
  case "hsl": return toXyz("srgb", hslToSrgb(values[0], values[1], values[2]))
  case "hwb": return toXyz("srgb", hwbToSrgb(values[0], values[1], values[2]))
  case "hsv": return toXyz("srgb", hsvToSrgb(values[0], values[1], values[2]))
  case "lab": return multiply(D50_TO_D65, labToXyzD50(values))
  case "lch": return multiply(D50_TO_D65, labToXyzD50(fromPolar(values[0], values[1], values[2])))
  case "oklab": return oklabToXyz(values)
  case "oklch": return oklabToXyz(fromPolar(values[0], values[1], values[2]))
  }
  throw new Error("unknown color space " + space)
}

function fromXyz(space, xyz) {
  var rgb, lab
  switch (space) {
  case "xyz-d65": return xyz
  case "xyz-d50": return multiply(D65_TO_D50, xyz)
  case "srgb-linear": return multiply(XYZ_TO_SRGB, xyz)
  case "srgb": return multiply(XYZ_TO_SRGB, xyz).map(linearToSrgb)
  case "display-p3": return multiply(XYZ_TO_P3, xyz).map(linearToSrgb)
  case "hsl": rgb = fromXyz("srgb", xyz); return srgbToHsl(rgb[0], rgb[1], rgb[2])
  case "hwb": rgb = fromXyz("srgb", xyz); return srgbToHwb(rgb[0], rgb[1], rgb[2])
  case "hsv": rgb = fromXyz("srgb", xyz); return srgbToHsv(rgb[0], rgb[1], rgb[2])
  case "lab": return xyzD50ToLab(multiply(D65_TO_D50, xyz))
  case "lch": lab = xyzD50ToLab(multiply(D65_TO_D50, xyz)); return toPolar(lab[0], lab[1], lab[2], "lch")
  case "oklab": return xyzToOklab(xyz)
  case "oklch": lab = xyzToOklab(xyz); return toPolar(lab[0], lab[1], lab[2], "oklch")
  }
  throw new Error("unknown color space " + space)
}

// Converts a color to another space. Spaces that are reshapes of each other
// (HSL/HWB/HSV and sRGB, OKLCH and OKLab, LCH and Lab) skip XYZ, so an HSL hue
// survives a trip through sRGB exactly.
function convert(color, space) {
  if (color.space === space) return clone(color)
  if (SPACES.indexOf(space) === -1) throw new Error("unknown color space " + space)
  var coords = color.coords
  var from = color.space
  var out = null
  if (from === "hsl" && space === "srgb") out = hslToSrgb(coords[0], coords[1], coords[2])
  else if (from === "hwb" && space === "srgb") out = hwbToSrgb(coords[0], coords[1], coords[2])
  else if (from === "srgb" && space === "hsl") out = srgbToHsl(num(coords[0]), num(coords[1]), num(coords[2]))
  else if (from === "srgb" && space === "hwb") out = srgbToHwb(num(coords[0]), num(coords[1]), num(coords[2]))
  else if (from === "hsv" && space === "srgb") out = hsvToSrgb(coords[0], coords[1], coords[2])
  else if (from === "srgb" && space === "hsv") out = srgbToHsv(num(coords[0]), num(coords[1]), num(coords[2]))
  else if (from === "oklch" && space === "oklab") out = fromPolar(num(coords[0]), num(coords[1]), coords[2])
  else if (from === "oklab" && space === "oklch") out = toPolar(num(coords[0]), num(coords[1]), num(coords[2]), "oklch")
  else if (from === "lch" && space === "lab") out = fromPolar(num(coords[0]), num(coords[1]), coords[2])
  else if (from === "lab" && space === "lch") out = toPolar(num(coords[0]), num(coords[1]), num(coords[2]), "lch")
  else if (from === "hsl" || from === "hwb" || from === "hsv" || space === "hsl" || space === "hwb" || space === "hsv")
    return convert(convert(color, "srgb"), space)
  else out = fromXyz(space, toXyz(from, coords))
  return make(space, out, color.alpha)
}

// The hue component of a polar color, or NaN.
function hueOf(color) {
  var index = HUE_INDEX[color.space]
  return index === undefined ? NaN : color.coords[index]
}

// The same color with a missing hue replaced by `fallback`: sliders need a
// hue even for grays.
function withHue(color, fallback) {
  var out = clone(color)
  var index = HUE_INDEX[out.space]
  if (index !== undefined && isMissing(out.coords[index])) out.coords[index] = fallback || 0
  return out
}

// ------------------------------------------------------------------ gamut

function inGamut(color, gamut, epsilon) {
  var tolerance = epsilon === undefined ? 0.000075 : epsilon
  var rgb = convert(color, gamut || "srgb").coords
  for (var i = 0; i < 3; i++) if (!(rgb[i] >= -tolerance && rgb[i] <= 1 + tolerance)) return false
  return true
}

function clip(color, gamut) {
  var rgb = convert(color, gamut).coords
  return make(gamut, rgb.map(function(value) { return Math.max(0, Math.min(1, num(value))) }), color.alpha)
}

// deltaE OK: Euclidean distance in OKLab.
function deltaEOK(first, second) {
  var one = convert(first, "oklab").coords
  var two = convert(second, "oklab").coords
  var dl = num(one[0]) - num(two[0])
  var da = num(one[1]) - num(two[1])
  var db = num(one[2]) - num(two[2])
  return Math.sqrt(dl * dl + da * da + db * db)
}

// CSS Color 4 gamut mapping (section 13.2). Returns the color in the
// gamut's RGB space ("srgb" or "display-p3").
function toGamut(color, gamut) {
  gamut = gamut || "srgb"
  var JND = 0.02
  var EPSILON = 0.0001
  // In gamut: convert directly, so 8-bit values survive without OKLCH noise.
  if (inGamut(color, gamut)) return clip(color, gamut)
  var origin = convert(color, "oklch")
  var lightness = num(origin.coords[0])
  if (lightness >= 1) return make(gamut, [1, 1, 1], color.alpha)
  if (lightness <= 0) return make(gamut, [0, 0, 0], color.alpha)
  var current = clone(origin)
  var clipped = clip(current, gamut)
  if (deltaEOK(clipped, current) < JND) return clipped
  var min = 0
  var max = num(origin.coords[1])
  var minInGamut = true
  while (max - min > EPSILON) {
    var chroma = (min + max) / 2
    current.coords[1] = chroma
    if (minInGamut && inGamut(current, gamut)) { min = chroma; continue }
    clipped = clip(current, gamut)
    var error = deltaEOK(clipped, current)
    if (error < JND) {
      if (JND - error < EPSILON) return clipped
      minInGamut = false
      min = chroma
    } else {
      max = chroma
    }
  }
  return clipped
}

// "srgb", "display-p3" or "wide" (outside both): what F-3.5 flags.
function gamutName(color) {
  if (inGamut(color, "srgb")) return "srgb"
  if (inGamut(color, "display-p3")) return "display-p3"
  return "wide"
}

// --------------------------------------------------------------- helpers

function clamp01(value) { return Math.max(0, Math.min(1, num(value))) }

// 8-bit sRGB channels of the gamut-mapped color.
function toRgb255(color) {
  var rgb = toGamut(color, "srgb").coords
  return [Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255)]
}

function fromRgb255(red, green, blue, alpha) {
  return make("srgb", [red / 255, green / 255, blue / 255], alpha === undefined ? 1 : alpha)
}

function hexByte(value) { return (value < 16 ? "0" : "") + value.toString(16) }

// "#rrggbb" (or "#aarrggbb" with `withAlpha`, the order QML's color type
// reads) of the gamut-mapped color: what the UI paints with.
function qmlHex(color, withAlpha) {
  var rgb = toRgb255(color)
  var out = "#"
  if (withAlpha) out += hexByte(Math.round(clamp01(color.alpha) * 255))
  return out + hexByte(rgb[0]) + hexByte(rgb[1]) + hexByte(rgb[2])
}

function equal(first, second, epsilon) {
  var tolerance = epsilon === undefined ? 1e-6 : epsilon
  if (Math.abs(num(first.alpha) - num(second.alpha)) > tolerance) return false
  var one = convert(first, "oklab").coords
  var two = convert(second, "oklab").coords
  for (var i = 0; i < 3; i++) if (Math.abs(num(one[i]) - num(two[i])) > tolerance) return false
  return true
}

// `top` composited over an opaque `bottom`, in sRGB (what a screen shows).
function over(top, bottom) {
  var alpha = clamp01(top.alpha)
  var upper = toGamut(top, "srgb").coords
  var lower = toGamut(bottom, "srgb").coords
  var out = []
  for (var i = 0; i < 3; i++) out.push(upper[i] * alpha + lower[i] * (1 - alpha))
  return make("srgb", out, 1)
}

// Interpolates two colors at `ratio` (0 = first, 1 = second) in "oklab"
// (default), "oklch", "srgb" or "srgb-linear", premultiplied by alpha the way
// CSS color-mix() does, taking the shorter way round the hue circle. The
// result is in that space.
function mix(first, second, ratio, space) {
  space = space || "oklab"
  var one = convert(first, space)
  var two = convert(second, space)
  var hueIndex = HUE_INDEX[space]
  if (hueIndex !== undefined) {
    var hueOne = one.coords[hueIndex]
    var hueTwo = two.coords[hueIndex]
    if (isMissing(hueOne)) one.coords[hueIndex] = num(hueTwo)
    if (isMissing(hueTwo)) two.coords[hueIndex] = num(hueOne)
    var difference = two.coords[hueIndex] - one.coords[hueIndex]
    if (difference > 180) one.coords[hueIndex] += 360
    else if (difference < -180) two.coords[hueIndex] += 360
  }
  var alphaOne = num(one.alpha)
  var alphaTwo = num(two.alpha)
  var alpha = alphaOne * (1 - ratio) + alphaTwo * ratio
  var out = []
  for (var i = 0; i < 3; i++) {
    if (i === hueIndex) {
      out.push(((one.coords[i] * (1 - ratio) + two.coords[i] * ratio) % 360 + 360) % 360)
      continue
    }
    var value = num(one.coords[i]) * alphaOne * (1 - ratio) + num(two.coords[i]) * alphaTwo * ratio
    out.push(alpha === 0 ? num(one.coords[i]) * (1 - ratio) + num(two.coords[i]) * ratio : value / alpha)
  }
  return make(space, out, alpha)
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    SPACES: SPACES, HUE_INDEX: HUE_INDEX,
    make: make, clone: clone, num: num, isMissing: isMissing, convert: convert, hueOf: hueOf, withHue: withHue,
    srgbToLinear: srgbToLinear, linearToSrgb: linearToSrgb,
    inGamut: inGamut, clip: clip, toGamut: toGamut, gamutName: gamutName, deltaEOK: deltaEOK,
    clamp01: clamp01, toRgb255: toRgb255, fromRgb255: fromRgb255, hexByte: hexByte, qmlHex: qmlHex,
    equal: equal, over: over, mix: mix
  }
}
