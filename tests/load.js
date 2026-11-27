// Loads a QML JavaScript library (".pragma library" + plain functions) into
// Node or Bun. The pragma line is not JavaScript, so it is blanked out, and
// each `.import "Other.js" as Other` line becomes a `var Other = load(...)`
// on the same line (the line count stays the same, so stack traces still
// point at the right line). The file then runs with a CommonJS `module` it
// fills in itself.
"use strict"
const fs = require("fs")
const path = require("path")

const cache = {}

module.exports = function load(name) {
  if (cache[name]) return cache[name]
  const file = path.join(__dirname, "..", name)
  const src = fs.readFileSync(file, "utf8")
    .replace(/^\.pragma library\s*$/m, "")
    .replace(/^\.import\s+"([^"]+\.js)"\s+as\s+(\w+)\s*$/gm, (line, dep, alias) => `var ${alias} = __load(${JSON.stringify(dep)})`)
  const mod = { exports: {} }
  new Function("module", "exports", "__load", src + "\n//# sourceURL=" + file)(mod, mod.exports, load)
  cache[name] = mod.exports
  return mod.exports
}
