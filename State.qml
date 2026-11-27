import QtQuick
import "Model.js" as Model
import "ColorMath.js" as ColorMath
import "Parser.js" as Parser
import "Format.js" as Format
import "Adjust.js" as Adjust
import "Store.js" as Store

// The one state object (as Overdue's Service is), owned by TintPanel and
// destroyed with it: the color being edited, the original it started from,
// the notation to hand it back in, undo/redo, recent colors and settings.
// UI components hold no data of their own and bind to this.
//
// Colors are ColorMath objects. `current` stays in whatever space the last
// edit used (an HSL slider leaves it in HSL). Grays have no hue, so the last
// hue is remembered twice: `hueMemory` for OKLCH and `rgbHueMemory` for the
// sRGB-shaped spaces (HSL, HWB and the picker's HSV). A gray can then be
// nudged back into color without losing its hue.
QtObject {
  id: root

  // ------------------------------------------------------------ settings

  property var settings: Model.settingsWith({})
  // F-2.1: how 8-digit "#" hex reads, for as long as the window is open.
  property bool qtArgb: false
  // Storage trouble, shown in the window (never thrown into the shell).
  property string problem: ""

  // ---------------------------------------------------------------- color

  // { text, color, notation }: what the edit started from (F-3.2).
  property var original: null
  property var current: ColorMath.make("srgb", [0.231, 0.51, 0.965], 1)
  property var notation: Format.notationFor("hex")
  property real hueMemory: 0
  property real rgbHueMemory: 0
  // The last 8-digit "#" hex read either way (F-2.1 toggle shown).
  property bool ambiguous: false
  // The text in the input line does not parse (the last valid color stays).
  property bool inputInvalid: false

  // ------------------------------------------------------ edits and lists

  property var stack: Model.emptyStack()
  property string mergeKey: ""
  property double mergeAt: 0
  property var history: []
  property string lastCopied: ""

  // F-4.6.
  property var mixWith: ColorMath.make("srgb", [1, 1, 1], 1)
  property real mixRatio: 0.5
  property string mixSpace: "oklab"

  signal copied(string text, string label)

  // -------------------------------------------------------------- derived

  readonly property var lch: Adjust.oklch(current, hueMemory).coords
  readonly property real alpha: ColorMath.clamp01(current.alpha)
  readonly property color qmlColor: ColorMath.qmlHex(current, true)
  readonly property color qmlOpaque: ColorMath.qmlHex(current, false)
  readonly property color originalColor: original ? ColorMath.qmlHex(original.color, true) : qmlColor
  readonly property bool changed: !!original && !ColorMath.equal(current, original.color, 1e-7)
  readonly property string gamut: ColorMath.gamutName(current)
  readonly property string clippedHex: ColorMath.qmlHex(current, false)
  readonly property string fallbackId: settings.defaultFormat
  // NF-7: exactly what Enter copies. Unchanged input is handed back as typed.
  readonly property string output: {
    if (original && !changed && original.notation === notation) return original.text.trim()
    return Format.format(current, notation, { fallback: fallbackId })
  }
  readonly property string notationLabel: describeNotation(notation)
  // The "Copy as" rows the settings show, in their order (F-3.3, F-9.6).
  // The name row only while the color has a CSS name: otherwise it would
  // repeat the fallback notation under the label "name".
  readonly property var formats: Model.settingValue("formats", settings.formats).filter(function(id) {
    return id !== "named" || Format.nameOf(current) !== ""
  }).map(function(id) {
    return { id: id, label: Format.notationLabel(id), text: Format.formatAs(current, id, { fallback: root.fallbackId }) }
  })

  // -------------------------------------------------------------- startup

  function guard(work, fallback) {
    try {
      return work()
    } catch (error) {
      root.problem = String(error && error.message ? error.message : error)
      console.warn("tint: storage: " + root.problem)
      return fallback
    }
  }

  // NF-3: only settings and recent colors are read when the window loads.
  function start() {
    var stored = guard(function() { return Store.allMeta() }, {})
    root.settings = Model.settingsWith(stored)
    root.qtArgb = root.settings.qtArgb
    root.history = guard(function() { return Store.history(root.settings.historyLength) }, [])
  }

  function setSetting(key, value) {
    if (!Model.isSetting(key)) return
    var next = {}
    for (var existing in root.settings) next[existing] = root.settings[existing]
    next[key] = Model.settingValue(key, value)
    root.settings = next
    if (key === "qtArgb") root.qtArgb = next.qtArgb
    guard(function() { Store.setMeta(key, next[key]) })
  }

  // ------------------------------------------------------------- loading

  function describeNotation(target) {
    if (!target) return ""
    switch (target.kind) {
    case "hex": return target.argb ? "qt #argb" : "hex"
    case "int": return target.argb ? "0xargb" : "0xrgb"
    case "hypr": return "hyprland"
    case "qtrgba": return "Qt.rgba"
    case "floats": return target.name !== "" ? target.name : "floats"
    case "bytes": return "0-255"
    case "named": return "name"
    case "color": return target.space
    }
    return target.kind
  }

  function snapshot() {
    return { current: root.current, notation: root.notation, original: root.original,
             hueMemory: root.hueMemory, rgbHueMemory: root.rgbHueMemory }
  }

  function restore(state) {
    root.current = state.current
    root.notation = state.notation
    root.original = state.original
    root.hueMemory = state.hueMemory
    root.rgbHueMemory = state.rgbHueMemory
  }

  // Records the state before an edit. Edits with the same `key` in quick
  // succession (a slider drag, held keys) undo as one.
  function remember(key) {
    var now = Date.now()
    if (key && key === root.mergeKey && now - root.mergeAt < 1200) {
      root.mergeAt = now
      return
    }
    root.stack = Model.record(root.stack, snapshot())
    root.mergeKey = key || ""
    root.mergeAt = now
  }

  function keepHue(color) {
    var polar = ColorMath.convert(color, "oklch").coords
    if (!ColorMath.isMissing(polar[2]) && polar[1] > 0.0005) root.hueMemory = polar[2]
    var hsl = ColorMath.convert(ColorMath.toGamut(color, "srgb"), "hsl").coords
    if (!ColorMath.isMissing(hsl[0]) && hsl[1] > 0.05) root.rgbHueMemory = hsl[0]
  }

  // A new color to start from (clipboard, payload, history, typing):
  // the old one goes to recent colors if it was edited and never copied
  // (F-1.1a).
  function load(text, recordKey) {
    var parsed = Parser.parse(text, { qtArgb: root.qtArgb })
    if (!parsed) return false
    if (root.original && root.changed) addHistory(root.output)
    if (recordKey !== "") remember(recordKey || "load")
    root.ambiguous = parsed.ambiguous
    root.original = { text: String(text), color: parsed.color, notation: parsed.notation }
    root.notation = parsed.notation
    root.current = parsed.color
    root.inputInvalid = false
    keepHue(parsed.color)
    return true
  }

  // A swatch color for a stored text (recent colors).
  function previewColor(text) {
    var parsed = Parser.parse(text, { qtArgb: root.qtArgb })
    return parsed ? ColorMath.qmlHex(parsed.color, true) : "transparent"
  }

  function qmlColorOf(color) { return ColorMath.qmlHex(color, true) }

  // F-1.2: the input line, live. Invalid text keeps the last valid color.
  function type(text) {
    if (String(text).trim() === "") { root.inputInvalid = false; return }
    if (text === root.output) { root.inputInvalid = false; return }
    root.inputInvalid = !load(text, "input")
  }

  // F-2.1: read the 8-digit hex the other way.
  function toggleArgb() {
    root.qtArgb = !root.qtArgb
    if (root.original && root.ambiguous) {
      var text = root.original.text
      root.original = null
      load(text, "argb")
    }
  }

  // ------------------------------------------------------------ channels

  // A group's channels in display units (Model.GROUPS); the picker is
  // "hsv". The sRGB-shaped groups read the gamut-mapped color.
  function channels(group) {
    if (group === "oklch") return [root.lch[0] * 100, root.lch[1], root.lch[2]]
    var space = group === "rgb" ? "srgb" : group
    var color = ColorMath.convert(ColorMath.toGamut(root.current, "srgb"), space)
    var values = color.coords.map(ColorMath.num)
    if (group === "rgb") return values.map(function(value) { return value * 255 })
    if (ColorMath.isMissing(color.coords[0])) values[0] = root.rgbHueMemory
    return values
  }

  // Channel `index` of a group (3 is alpha), in display units.
  function value(group, index) {
    return index === 3 ? root.alpha * 100 : channels(group)[index]
  }

  function setChannel(group, index, next, key) {
    if (index === 3) { setAlpha(next / 100, key || "alpha"); return }
    var values = channels(group)
    values[index] = next
    var color
    if (group === "oklch") {
      color = ColorMath.make("oklch", [Math.max(0, Math.min(1, values[0] / 100)), Math.max(0, Math.min(Adjust.MAX_CHROMA, values[1])), ((values[2] % 360) + 360) % 360], root.current.alpha)
      if (index === 2) root.hueMemory = color.coords[2]
    } else if (group === "rgb") {
      color = ColorMath.make("srgb", values.map(function(channel) { return Math.max(0, Math.min(255, channel)) / 255 }), root.current.alpha)
    } else {
      color = ColorMath.make(group, [((values[0] % 360) + 360) % 360, Math.max(0, Math.min(100, values[1])), Math.max(0, Math.min(100, values[2]))], root.current.alpha)
      root.rgbHueMemory = color.coords[0]
    }
    remember(key || group + "-" + index)
    root.current = color
    if (group !== "oklch") keepHue(color)
    else if (color.coords[1] > 0.0005) root.hueMemory = color.coords[2]
  }

  function setAlpha(next, key) {
    var color = ColorMath.clone(root.current)
    color.alpha = ColorMath.clamp01(next)
    remember(key || "alpha")
    root.current = color
  }

  // F-4.3: one key press on a slider, `direction` +1 or -1.
  function stepChannel(group, index, direction, big, fine) {
    var spec = index === 3 ? Model.ALPHA : Model.GROUPS[group][index]
    var amount = Model.controlStep(spec.step, big, fine) * direction
    setChannel(group, index, Model.moveValue(spec, value(group, index), amount), "key-" + group + index)
  }

  // F-4.2: the picker's square, saturation across and brightness up.
  function setSquare(saturation, brightness, key) {
    var hsv = channels("hsv")
    remember(key || "square")
    var color = ColorMath.make("hsv", [hsv[0], Math.max(0, Math.min(100, saturation)), Math.max(0, Math.min(100, brightness))], root.current.alpha)
    root.current = color
    root.rgbHueMemory = hsv[0]
    keepHue(color)
  }

  function stepSquare(across, up, big, fine) {
    var hsv = channels("hsv")
    var amount = Model.controlStep("percent", big, fine)
    setSquare(hsv[1] + across * amount, hsv[2] + up * amount, "key-square")
  }

  // F-4.4 quick actions, by the lightness and chroma steps of the settings.
  function quick(action) {
    var lightness = Model.quickStep(root.settings, "lightness")
    var chroma = Model.quickStep(root.settings, "chroma")
    var polar = ColorMath.make("oklch", root.lch, root.current.alpha)
    var color = null
    switch (action) {
    case "lighter": color = Adjust.lighter(polar, lightness); break
    case "darker": color = Adjust.lighter(polar, -lightness); break
    case "saturate": color = Adjust.saturate(polar, chroma); break
    case "desaturate": color = Adjust.saturate(polar, -chroma); break
    case "invert": color = Adjust.invert(root.current); break
    case "complement": color = Adjust.rotate(polar, 180); break
    case "reset": if (root.original) color = root.original.color; break
    }
    if (!color) return
    remember("quick-" + action)
    root.current = color
    keepHue(color)
  }

  function undo() {
    var step = Model.undo(root.stack, snapshot())
    if (!step) return false
    root.stack = step.stack
    root.mergeKey = ""
    restore(step.state)
    return true
  }

  function redo() {
    var step = Model.redo(root.stack, snapshot())
    if (!step) return false
    root.stack = step.stack
    root.mergeKey = ""
    restore(step.state)
    return true
  }

  // ------------------------------------------------------------------ mix

  // F-4.6.
  readonly property var mixResult: ColorMath.mix(current, mixWith, mixRatio, mixSpace)

  function applyMix() {
    remember("mix")
    root.current = root.mixResult
    keepHue(root.current)
  }

  function setMixWith(text) {
    var parsed = Parser.parse(text, { qtArgb: root.qtArgb })
    if (!parsed) return false
    root.mixWith = parsed.color
    return true
  }

  function stepMixRatio(direction, big, fine) {
    var amount = Model.controlStep("ratio", big, fine) / 100 * direction
    root.mixRatio = Math.max(0, Math.min(1, Math.round((root.mixRatio + amount) * 1000) / 1000))
  }

  // A color as text in the current notation (no surrounding text).
  function swatchText(color) {
    return Format.format(color, root.notation, { bare: true, fallback: root.fallbackId })
  }

  // -------------------------------------------------------------- output

  function addHistory(text) {
    if (!text) return
    root.history = Model.pushHistory(root.history, text, root.settings.historyLength)
    guard(function() { Store.pushHistory(text, root.settings.historyLength, Date.now()) })
  }

  // F-5.1: the text to copy; the edit becomes the new original.
  function commit() {
    var text = root.output
    root.original = { text: text, color: root.current, notation: root.notation }
    root.lastCopied = text
    addHistory(text)
    root.copied(text, text)
    return text
  }

  // F-5.2: the color in another notation (the edit stays as it is).
  function copyAs(id) {
    var text = Format.formatAs(root.current, id, { fallback: root.fallbackId })
    root.lastCopied = text
    addHistory(text)
    root.copied(text, text)
    return text
  }

  function clearHistory() {
    root.history = []
    guard(function() { Store.clearHistory() })
  }
}
