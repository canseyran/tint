.pragma library
.import "ColorMath.js" as ColorMath

// The quick actions of the action bar (F-4.4). Everything works in OKLCH,
// so "lighter" keeps the hue and "more saturated" keeps the lightness.

// --------------------------------------------------------------- adjusting

// The color in OKLCH with a hue for grays (sliders and nudges need one).
function oklch(color, fallbackHue) {
  return ColorMath.withHue(ColorMath.convert(color, "oklch"), fallbackHue)
}

function clampLightness(value) { return Math.max(0, Math.min(1, value)) }

// OKLCH chroma is open-ended; 0.4 covers every display gamut.
var MAX_CHROMA = 0.4

// F-4.4 quick actions. Each takes and returns a color; `amount` is the step.
function lighter(color, amount) {
  var out = oklch(color)
  out.coords[0] = clampLightness(out.coords[0] + amount)
  return out
}

function saturate(color, amount) {
  var out = oklch(color)
  out.coords[1] = Math.max(0, Math.min(MAX_CHROMA, out.coords[1] + amount))
  return out
}

function rotate(color, degrees) {
  var out = oklch(color)
  out.coords[2] = ((out.coords[2] + degrees) % 360 + 360) % 360
  return out
}

function invert(color) {
  var rgb = ColorMath.toGamut(color, "srgb").coords
  return ColorMath.make("srgb", [1 - rgb[0], 1 - rgb[1], 1 - rgb[2]], color.alpha)
}

function complementary(color) { return rotate(color, 180) }

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    oklch: oklch, lighter: lighter, saturate: saturate, rotate: rotate, invert: invert,
    complementary: complementary, MAX_CHROMA: MAX_CHROMA
  }
}
