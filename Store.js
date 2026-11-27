.pragma library
.import QtQuick.LocalStorage 2.0 as Sql

// SQLite storage for Tint through Qt's LocalStorage: settings and recent
// colors (F-8.3), versioned the way Overdue's Store.js is. Qt picks the file:
// <offlineStoragePath>/Databases/<md5 of DB_NAME>.sqlite.
//
// Only State.qml calls into this file, and it catches every call: storage
// trouble is reported in the window, never thrown into the shell.
//
// Text columns are nullable: LocalStorage binds some empty strings as NULL.

var DB_NAME = "canseyran.tint"
var SCHEMA_VERSION = 1

var _db = null

var MIGRATIONS = [
  // 0 -> 1
  function(tx) {
    tx.executeSql("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)")
    tx.executeSql(
      "CREATE TABLE IF NOT EXISTS history (" +
      " id INTEGER PRIMARY KEY AUTOINCREMENT," +
      " value TEXT," +
      " used_at INTEGER NOT NULL)")
  }
]

function db() {
  if (_db) return _db
  _db = Sql.LocalStorage.openDatabaseSync(DB_NAME, "", "Tint colors", 1024 * 1024)
  migrate(_db)
  return _db
}

function migrate(database) {
  database.transaction(function(tx) {
    tx.executeSql("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)")
    var rs = tx.executeSql("SELECT value FROM meta WHERE key = 'schema_version'")
    var version = rs.rows.length > 0 ? parseInt(rs.rows.item(0).value, 10) || 0 : 0
    for (var from = version; from < SCHEMA_VERSION && from < MIGRATIONS.length; from++) MIGRATIONS[from](tx)
    tx.executeSql("INSERT OR REPLACE INTO meta (key, value) VALUES ('schema_version', ?)", [String(SCHEMA_VERSION)])
  })
}

// ---------------------------------------------------------------- settings

// Every stored meta value except the schema version: { key: "value" }.
function allMeta() {
  var out = {}
  db().readTransaction(function(tx) {
    var rs = tx.executeSql("SELECT key, value FROM meta WHERE key <> 'schema_version'")
    for (var i = 0; i < rs.rows.length; i++) out[rs.rows.item(i).key] = rs.rows.item(i).value
  })
  return out
}

function setMeta(key, value) {
  db().transaction(function(tx) {
    tx.executeSql("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)", [String(key), String(value)])
  })
}

// ----------------------------------------------------------------- history

// The `limit` most recent colors, newest first, as text.
function history(limit) {
  var out = []
  db().readTransaction(function(tx) {
    var rs = tx.executeSql("SELECT value FROM history ORDER BY used_at DESC, id DESC LIMIT ?", [Number(limit)])
    for (var i = 0; i < rs.rows.length; i++) out.push(String(rs.rows.item(i).value || ""))
  })
  return out.filter(function(value) { return value !== "" })
}

// F-8.1: moves `value` to the front (deduped) and keeps `limit` entries.
function pushHistory(value, limit, now) {
  db().transaction(function(tx) {
    tx.executeSql("DELETE FROM history WHERE value = ?", [String(value)])
    tx.executeSql("INSERT INTO history (value, used_at) VALUES (?, ?)", [String(value), Number(now)])
    tx.executeSql("DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY used_at DESC, id DESC LIMIT ?)", [Number(limit)])
  })
}

function clearHistory() {
  db().transaction(function(tx) { tx.executeSql("DELETE FROM history") })
}
