"use strict"
// The manifest, the settings table (Model.SETTINGS) and the i18n catalog
// must agree, and every literal catalog key the QML asks for must exist.
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("fs")
const path = require("path")
const M = require("./load")("Model.js")
const F = require("./load")("Format.js")

const root = path.join(__dirname, "..")
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"))
const catalog = JSON.parse(fs.readFileSync(path.join(root, "i18n", "en.json"), "utf8"))
const qml = fs.readdirSync(root).filter(f => f.endsWith(".qml")).map(f => fs.readFileSync(path.join(root, f), "utf8")).join("\n")

test("the manifest id is the plugin id the code falls back to", () => {
  assert.equal(manifest.id, M.PLUGIN_ID)
})

test("Tint is a panel only: no service, no bar widget, no keepLoaded (F-9.1, F-9.4)", () => {
  assert.deepEqual(manifest.kinds, ["panel"])
  assert.deepEqual(Object.keys(manifest.entryPoints), ["panel"])
  assert.ok(fs.existsSync(path.join(root, manifest.entryPoints.panel)))
  assert.equal(manifest.keepLoaded, undefined)
  assert.equal(manifest.schemaVersion, 1)
  assert.match(manifest.description, /^Paste a color, see it, nudge it, copy it back\./)
})

// The marketplace (plugins.omarchy.org) rejects community manifests whose
// fields exceed these lengths; `omarchy plugin validate` does not check them.
test("manifest fields fit the marketplace's limits", () => {
  const limits = { id: 128, name: 120, version: 64, author: 120, description: 500, license: 120 }
  for (const [field, limit] of Object.entries(limits))
    assert.ok(manifest[field].trim().length <= limit, `${field}: ${manifest[field].length} > ${limit}`)
  assert.equal(manifest.id, manifest.id.toLowerCase())
})

test("every setting has a title and a description, every option a label", () => {
  for (const key of Object.keys(M.SETTINGS)) {
    assert.equal(typeof catalog["settings." + key], "string", "settings." + key)
    assert.equal(typeof catalog["settings." + key + ".desc"], "string", "settings." + key + ".desc")
    assert.ok(qml.includes(`key: "${key}"`), `${key} has a row in SettingsView.qml`)
  }
  for (const option of M.SETTINGS.defaultFormat.options) assert.equal(typeof catalog["option." + option], "string", "option." + option)
  for (const view of M.SETTINGS.startView.options.concat(M.SETTINGS.views.options)) assert.equal(typeof catalog["view." + view], "string", "view." + view)
  // The default output format names notations Format.js knows.
  const ids = F.NOTATIONS.map(entry => entry.id)
  for (const option of M.SETTINGS.defaultFormat.options) assert.ok(ids.includes(option), option)
  // Every notation can be shown in "Copy as", and only those.
  assert.deepEqual([...M.SETTINGS.formats.options].sort(), [...ids].sort())
})

test("every literal catalog key the QML asks for exists", () => {
  const keys = new Set()
  for (const match of qml.matchAll(/\b(?:t|withKey)\("([A-Za-z]+\.[A-Za-z.-]*[A-Za-z])"/g)) keys.add(match[1])
  assert.ok(keys.size > 25)
  for (const key of keys) assert.ok(key in catalog, key)
})

test("every key the help screen names exists", () => {
  const help = fs.readFileSync(path.join(root, "Help.qml"), "utf8")
  const keys = [...help.matchAll(/"(help\.[A-Za-z]+)"/g)].map(match => match[1])
  assert.ok(keys.length > 20)
  for (const key of keys) assert.equal(typeof catalog[key], "string", key)
})

test("the views, groups, quick actions and gamut names the QML builds keys for exist", () => {
  const families = {
    view: ["picker", "oklch", "hsl", "rgb", "hwb", "mix"],
    quick: ["lighter", "darker", "saturate", "desaturate", "complement", "invert", "reset"],
    gamut: ["srgb", "display-p3", "wide", "outside.display-p3", "outside.wide"],
    channel: ["L", "C", "H", "A", "S", "R", "G", "B", "W", "V"]
  }
  for (const id of families.quick) assert.equal(typeof catalog["quick." + id + ".tooltip"], "string", id + " tooltip")
  for (const [family, names] of Object.entries(families))
    for (const name of names) assert.equal(typeof catalog[family + "." + name], "string", family + "." + name)
})
