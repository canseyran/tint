.pragma library

// Tint's settings table and the small pure helpers State.qml and
// TintPanel.qml lean on: the controls of each view and their steps (F-4.3),
// the sections and their letters, history (F-8.1), undo/redo (F-4.5) and
// summon payloads (F-1.4). No QML: tested in Node.

var PLUGIN_ID = "canseyran.tint"

// F-9.6. Every opinionated default is a setting. Types: bool, int (with
// min/max), enum (with options). The settings view, the store and
// tests/manifest.test.js all read this table.
var SETTINGS = {
  // The tabs on the right, in order; a view left out is hidden. Stored as
  // "picker,oklch,…".
  // HWB is off by default.
  views: { type: "list", value: ["picker", "oklch", "rgb", "hsl", "mix"], options: ["picker", "oklch", "rgb", "hsl", "hwb", "mix"] },
  startView: { type: "enum", value: "picker", options: ["picker", "oklch", "rgb", "hsl", "hwb", "mix"] },
  // The "Copy as" rows, in order; a notation left out is hidden. The
  // default is every CSS notation, most used first; Qt, Hyprland, shader
  // and tuple notations are off until switched on. Ids are Format.js's
  // NOTATIONS ids.
  formats: { type: "list", value: ["hex", "rgb", "hsl", "oklch", "p3", "named", "hwb", "oklab", "lch", "lab"],
    options: ["hex", "rgb", "hsl", "oklch", "p3", "named", "hwb", "oklab", "lch", "lab", "qthex", "qtrgba", "hypr", "int", "vec", "floats", "bytes"] },
  defaultFormat: { type: "enum", value: "hex", options: ["hex", "rgb", "hsl", "oklch", "p3", "hwb", "oklab", "lch", "lab"] },
  qtArgb: { type: "bool", value: false },
  followClipboard: { type: "bool", value: true },
  historyLength: { type: "int", value: 50, min: 5, max: 500 },
  // The action bar's Lighter/Darker (OKLCH lightness, %) and More/Less
  // saturated (OKLCH chroma, thousandths).
  lightnessStep: { type: "int", value: 5, min: 1, max: 20 },
  chromaStep: { type: "int", value: 20, min: 1, max: 100 },
  notifyOnCopy: { type: "bool", value: false }
}

// A key press moves a control by one unit; Shift by ten, Alt by a tenth
// (the convention of Figma, Photoshop and browser number fields) (F-4.3).
var BIG_STEP = 10
var FINE_STEP = 10

function isSetting(key) { return Object.prototype.hasOwnProperty.call(SETTINGS, key) }

// One setting's value, coerced and range checked; the default when invalid.
function settingValue(key, raw) {
  var spec = SETTINGS[key]
  if (!spec) return undefined
  if (raw === undefined || raw === null || raw === "") return spec.value
  if (spec.type === "bool") {
    if (raw === true || raw === "true" || raw === 1 || raw === "1") return true
    if (raw === false || raw === "false" || raw === 0 || raw === "0") return false
    return spec.value
  }
  if (spec.type === "int") {
    var value = Math.round(Number(raw))
    if (!isFinite(value)) return spec.value
    return Math.max(spec.min, Math.min(spec.max, value))
  }
  if (spec.type === "enum") return spec.options.indexOf(String(raw)) !== -1 ? String(raw) : spec.value
  if (spec.type === "list") {
    var items = Array.isArray(raw) ? raw : String(raw).split(",")
    var out = []
    for (var i = 0; i < items.length; i++) {
      var item = String(items[i]).trim()
      if (spec.options.indexOf(item) !== -1 && out.indexOf(item) === -1) out.push(item)
    }
    return out.length > 0 ? out : spec.value.slice()
  }
  return spec.value
}

// Every setting, from stored values (strings) or anything partial.
function settingsWith(values) {
  var out = {}
  for (var key in SETTINGS) out[key] = settingValue(key, values ? values[key] : undefined)
  return out
}

// ----------------------------------------------------------------- controls

// The channels of each slider group (F-4.1), in display units: OKLCH L and
// every percentage 0..100, chroma 0..0.4, hue degrees, RGB 0..255. `step`
// names the setting that sizes a key press (see controlStep).
var GROUPS = {
  oklch: [
    { label: "L", min: 0, max: 100, decimals: 2, suffix: "%", step: "lightness" },
    { label: "C", min: 0, max: 0.4, decimals: 3, suffix: "", step: "chroma" },
    { label: "H", min: 0, max: 360, decimals: 1, suffix: "°", step: "hue" }],
  hsl: [
    { label: "H", min: 0, max: 360, decimals: 1, suffix: "°", step: "hue" },
    { label: "S", min: 0, max: 100, decimals: 1, suffix: "%", step: "percent" },
    { label: "L", min: 0, max: 100, decimals: 1, suffix: "%", step: "percent" }],
  rgb: [
    { label: "R", min: 0, max: 255, decimals: 0, suffix: "", step: "byte" },
    { label: "G", min: 0, max: 255, decimals: 0, suffix: "", step: "byte" },
    { label: "B", min: 0, max: 255, decimals: 0, suffix: "", step: "byte" }],
  hwb: [
    { label: "H", min: 0, max: 360, decimals: 1, suffix: "°", step: "hue" },
    { label: "W", min: 0, max: 100, decimals: 1, suffix: "%", step: "percent" },
    { label: "B", min: 0, max: 100, decimals: 1, suffix: "%", step: "percent" }],
  // The picker (F-4.2): hue, saturation and brightness, as Photoshop's.
  hsv: [
    { label: "H", min: 0, max: 360, decimals: 1, suffix: "°", step: "hue" },
    { label: "S", min: 0, max: 100, decimals: 1, suffix: "%", step: "percent" },
    { label: "V", min: 0, max: 100, decimals: 1, suffix: "%", step: "percent" }]
}

// Alpha, the last slider of every group (0..100 %).
var ALPHA = { label: "A", min: 0, max: 100, decimals: 0, suffix: "%", step: "alpha" }

// One key press on a control, in the control's display units: one unit
// (1 %, 1°, 1 of 255, 0.01 chroma), ten with Shift (big), a tenth with Alt
// (fine).
var UNITS = { lightness: 1, percent: 1, chroma: 0.01, hue: 1, byte: 1, alpha: 1, ratio: 1 }

function controlStep(kind, big, fine) {
  var base = UNITS[kind] || 1
  if (big) return base * BIG_STEP
  if (fine) return base / FINE_STEP
  return base
}

// The action bar's step (F-4.4): OKLCH lightness 0..1 or chroma.
function quickStep(settings, kind) {
  return kind === "chroma" ? settings.chromaStep / 1000 : settings.lightnessStep / 100
}

// A value moved by `amount` within a spec's range; hues wrap around.
function moveValue(spec, value, amount) {
  var next = value + amount
  if (spec.step === "hue") return ((next % 360) + 360) % 360
  return Math.max(spec.min, Math.min(spec.max, next))
}

// ------------------------------------------------------------------ views

// The sections of the window, each reached with its letter (shown on its
// tab): the views on the right, and "Copy as" under the swatch. Inside a
// section Tab / Shift+Tab move between its controls:
//   picker   0 saturation/brightness square, 1 hue, 2 alpha,
//            3 saturation, 4 brightness
//   oklch hsl rgb hwb   0-2 channels, 3 alpha
//   mix      0 second color, 1 blend space, 2 ratio
//   formats  the list (j/k pick a row)
var VIEWS = [
  { id: "picker", key: "p", stops: 5 },
  { id: "oklch", key: "o", stops: 4 },
  { id: "hsl", key: "s", stops: 4 },
  { id: "rgb", key: "r", stops: 4 },
  { id: "hwb", key: "w", stops: 4 },
  { id: "mix", key: "m", stops: 3 }
]
var FORMATS_KEY = "c"

function viewIndex(id) {
  for (var i = 0; i < VIEWS.length; i++) if (VIEWS[i].id === id) return i
  return -1
}

// The section a letter opens: a view id, "formats", or "".
function sectionForKey(text) {
  if (text === FORMATS_KEY) return "formats"
  for (var i = 0; i < VIEWS.length; i++) if (VIEWS[i].key === text) return VIEWS[i].id
  return ""
}

// The control `delta` (+1 Tab, -1 Shift+Tab) away within a view, wrapping.
function nextControl(id, index, delta) {
  var at = viewIndex(id)
  var stops = at === -1 ? 1 : VIEWS[at].stops
  return ((index + delta) % stops + stops) % stops
}

// The views a settings value shows, in order, and the view to open on
// (the start view if it is shown, else the first one).
function shownViews(settings) {
  return settingValue("views", settings.views)
}

function openingView(settings) {
  var shown = shownViews(settings)
  return shown.indexOf(settings.startView) !== -1 ? settings.startView : shown[0]
}

// A list setting (views, formats) with `id` turned on (added at the end)
// or off. The last shown item cannot be turned off.
function toggleShown(views, id) {
  var at = views.indexOf(id)
  if (at === -1) return views.concat([id])
  if (views.length === 1) return views.slice()
  return views.slice(0, at).concat(views.slice(at + 1))
}

// A list setting with a shown item moved `delta` places (-1 earlier).
function moveShown(views, id, delta) {
  var at = views.indexOf(id)
  var to = at + delta
  if (at === -1 || to < 0 || to >= views.length) return views.slice()
  var out = views.slice()
  out.splice(at, 1)
  out.splice(to, 0, id)
  return out
}

// ------------------------------------------------------------------ history

// F-8.1: the text goes first, any older copy of it is dropped, and the list
// is cut to `limit`. Entries are strings (the color as it was copied).
function pushHistory(list, text, limit) {
  var value = String(text || "").trim()
  if (value === "") return list.slice(0, limit)
  var out = [value]
  for (var i = 0; i < list.length && out.length < limit; i++)
    if (list[i] !== value) out.push(list[i])
  return out
}

// --------------------------------------------------------------- undo/redo

// F-4.5. An edit stack is { past: [], future: [] } of snapshots (anything:
// State keeps the color, its notation and the original). Functions return a
// new stack.
var UNDO_LIMIT = 200

function emptyStack() { return { past: [], future: [] } }

// Records `previous` (the state before an edit); a new edit clears redo.
function record(stack, previous) {
  var past = stack.past.concat([previous])
  if (past.length > UNDO_LIMIT) past = past.slice(past.length - UNDO_LIMIT)
  return { past: past, future: [] }
}

// { stack, state } with the state to go back to, or null.
function undo(stack, current) {
  if (stack.past.length === 0) return null
  return {
    state: stack.past[stack.past.length - 1],
    stack: { past: stack.past.slice(0, -1), future: [current].concat(stack.future) }
  }
}

function redo(stack, current) {
  if (stack.future.length === 0) return null
  return {
    state: stack.future[0],
    stack: { past: stack.past.concat([current]), future: stack.future.slice(1) }
  }
}

// ------------------------------------------------------------------- misc

// Text safe to pass as one argument to a notification (no control
// characters, bounded length).
function safeText(text) {
  return String(text || "").replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 200)
}

// The summon payload (F-1.4): { color }.
function readPayload(json) {
  var out = { color: "" }
  if (!json) return out
  try {
    var data = JSON.parse(String(json))
    if (data && typeof data === "object") {
      if (typeof data.color === "string") out.color = data.color
    }
  } catch (error) {
    // A payload that is not JSON is ignored, as the shell's own panels do.
  }
  return out
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    PLUGIN_ID: PLUGIN_ID, SETTINGS: SETTINGS, BIG_STEP: BIG_STEP, FINE_STEP: FINE_STEP,
    isSetting: isSetting, settingValue: settingValue, settingsWith: settingsWith,
    GROUPS: GROUPS, ALPHA: ALPHA, UNITS: UNITS, controlStep: controlStep, quickStep: quickStep, moveValue: moveValue,
    VIEWS: VIEWS, FORMATS_KEY: FORMATS_KEY, shownViews: shownViews, openingView: openingView, toggleShown: toggleShown, moveShown: moveShown, viewIndex: viewIndex, sectionForKey: sectionForKey, nextControl: nextControl,
    pushHistory: pushHistory, emptyStack: emptyStack, record: record, undo: undo, redo: redo, UNDO_LIMIT: UNDO_LIMIT,
    safeText: safeText, readPayload: readPayload
  }
}
