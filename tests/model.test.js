"use strict"
// Settings coercion, history (F-8.1), undo/redo (F-4.5), steps (F-4.3),
// theme colors (F-7.3), payloads (F-1.4).
const test = require("node:test")
const assert = require("node:assert/strict")
const M = require("./load")("Model.js")

test("settings fall back to defaults and stay in range", () => {
  const settings = M.settingsWith({ historyLength: "9999", qtArgb: "true", defaultFormat: "bogus", chromaStep: "x", startView: "nope" })
  assert.equal(settings.historyLength, 500)
  assert.equal(settings.qtArgb, true)
  assert.equal(settings.defaultFormat, "hex")
  assert.equal(settings.chromaStep, 20)
  assert.equal(settings.followClipboard, true)
  assert.equal(settings.startView, "picker")
  assert.deepEqual(Object.keys(M.settingsWith(null)).sort(), Object.keys(M.SETTINGS).sort())
  assert.equal(M.settingValue("nope", 1), undefined)
})

test("a key press is one unit, ten with Shift, a tenth with Alt", () => {
  assert.equal(M.controlStep("lightness"), 1)
  assert.equal(M.controlStep("lightness", true), 10)
  assert.equal(M.controlStep("hue", false, true), 0.1)
  assert.equal(M.controlStep("chroma"), 0.01)
  assert.equal(M.controlStep("byte", true), 10)
  const settings = M.settingsWith({})
  assert.equal(M.quickStep(settings, "lightness"), 0.05)
  assert.equal(M.quickStep(settings, "chroma"), 0.02)
})

test("values stay in range; hues wrap", () => {
  const hue = M.GROUPS.oklch[2]
  assert.equal(M.moveValue(hue, 359, 3), 2)
  assert.equal(M.moveValue(hue, 1, -3), 358)
  assert.equal(M.moveValue(M.GROUPS.rgb[0], 253, 5), 255)
  assert.equal(M.moveValue(M.ALPHA, 2, -5), 0)
  for (const group of Object.values(M.GROUPS)) assert.equal(group.length, 3)
})

test("every section has its own letter; Tab cycles a section's controls", () => {
  const keys = M.VIEWS.map(view => view.key).concat([M.FORMATS_KEY])
  assert.equal(new Set(keys).size, keys.length)
  for (const view of M.VIEWS) assert.equal(M.sectionForKey(view.key), view.id)
  assert.equal(M.sectionForKey("c"), "formats")
  assert.equal(M.sectionForKey("q"), "")
  // No section letter is one of the movement keys or the action bar's.
  for (const key of keys) assert.ok(!"hjklenxgia/,?[]+-*_".includes(key), key)
  assert.equal(M.nextControl("picker", 4, 1), 0)
  assert.equal(M.nextControl("picker", 0, -1), 4)
  assert.equal(M.nextControl("oklch", 1, 1), 2)
  for (const id of M.SETTINGS.startView.options) assert.ok(M.viewIndex(id) >= 0, id)
})

test("formats: web notations first, niche ones off by default", () => {
  assert.deepEqual(M.SETTINGS.formats.value, ["hex", "rgb", "hsl", "oklch", "p3", "named", "hwb", "oklab", "lch", "lab"])
  assert.deepEqual(M.settingValue("formats", "vec,hex,bogus"), ["vec", "hex"])
  assert.deepEqual(M.settingValue("formats", ""), M.SETTINGS.formats.value)
})

test("views: shown, ordered, toggled and moved; never none", () => {
  assert.deepEqual(M.SETTINGS.views.value, ["picker", "oklch", "rgb", "hsl", "mix"])
  assert.deepEqual(M.settingValue("views", "rgb, picker ,bogus,rgb"), ["rgb", "picker"])
  assert.deepEqual(M.settingValue("views", ""), M.SETTINGS.views.value)
  assert.deepEqual(M.settingValue("views", "bogus"), M.SETTINGS.views.value)
  assert.deepEqual(M.toggleShown(["picker", "oklch"], "oklch"), ["picker"])
  assert.deepEqual(M.toggleShown(["picker"], "picker"), ["picker"])
  assert.deepEqual(M.toggleShown(["picker"], "mix"), ["picker", "mix"])
  assert.deepEqual(M.moveShown(["picker", "oklch", "hsl"], "hsl", -1), ["picker", "hsl", "oklch"])
  assert.deepEqual(M.moveShown(["picker", "oklch"], "picker", -1), ["picker", "oklch"])
  assert.equal(M.openingView(M.settingsWith({ views: "oklch,rgb", startView: "picker" })), "oklch")
  assert.equal(M.openingView(M.settingsWith({ startView: "hsl" })), "hsl")
  // Stored as text, read back the same.
  assert.deepEqual(M.settingValue("views", String(["hwb", "mix"])), ["hwb", "mix"])
})

test("history: newest first, deduped, cut to length", () => {
  let list = []
  for (const value of ["#111", "#222", "#111", " #333 ", ""]) list = M.pushHistory(list, value, 3)
  assert.deepEqual(list, ["#333", "#111", "#222"])
  assert.deepEqual(M.pushHistory(list, "#444", 2), ["#444", "#333"])
})

test("undo and redo", () => {
  let stack = M.emptyStack()
  stack = M.record(stack, "a")
  stack = M.record(stack, "b")
  let step = M.undo(stack, "c")
  assert.equal(step.state, "b")
  step = M.undo(step.stack, "b")
  assert.equal(step.state, "a")
  assert.equal(M.undo(step.stack, "a"), null)
  const again = M.redo(step.stack, "a")
  assert.equal(again.state, "b")
  // A new edit drops what could be redone.
  assert.deepEqual(M.record(again.stack, "x").future, [])
  let long = M.emptyStack()
  for (let i = 0; i < M.UNDO_LIMIT + 10; i++) long = M.record(long, i)
  assert.equal(long.past.length, M.UNDO_LIMIT)
})

test("summon payloads", () => {
  assert.deepEqual(M.readPayload('{"color":"#ff8800"}'), { color: "#ff8800" })
  assert.deepEqual(M.readPayload('{"pick":true}'), { color: "" })
  assert.deepEqual(M.readPayload("not json"), { color: "" })
  assert.deepEqual(M.readPayload(""), { color: "" })
  assert.equal(M.safeText("a\nb\u0007"), "a b ")
})
