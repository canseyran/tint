import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Io
import Quickshell.Hyprland
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model

// Tint's panel entry point (F-9.1): an ordinary app window (Quickshell's
// FloatingWindow, which Hyprland tiles or floats like any other), built the
// way Omarchy's own dev-gallery panel is. The manifest has no keepLoaded, so the
// shell's Loader creates this file on summon and destroys it on close, with
// every process below (NF-8): nothing of Tint runs while it is closed.
//
//   omarchy-shell shell summon canseyran.tint '{}'                 open
//   omarchy-shell shell summon canseyran.tint '{"color":"#f80"}'   open on a color
//
// Layout: the title, the color line and the buttons on top, the action bar
// under them; the swatch and the
// formats on the left; one row of views on the right (picker, OKLCH, HSL,
// RGB, HWB, mix); recent colors in a bar on the far right.
//
// Keys (F-4.3, F-5; every key is shown where it acts, ? lists them all):
//   p o s r w m       the sections: Picker, OKLCH, HSL, RGB, HWB, Mix
//   c                 "Copy as": j/k pick a row, Enter copies it
//   Tab / Shift+Tab   next / previous control of the section
//   h j k l, arrows   adjust (the picker's square: both axes; a slider:
//                     right and up increase)   Shift ten units, Alt a tenth
//   0-9 or e          type the control's value
//   + - * _ x n g ⌫   the action bar          [ ]  alpha     Space  apply the mix
//   Enter copy   Esc back   / edit the line
//   Ctrl+V paste   Ctrl+Z / Ctrl+Shift+Z undo / redo   PgUp / PgDn recent colors
//   , settings   ? keys   Ctrl+W / Ctrl+Q close (like any window)
//
// This file owns the window, the processes, the keys and which control has
// the keyboard; the color, recent colors and settings live in State.qml. The
// parts are loaded by URL (Quickshell does not resolve an installed
// plugin's sibling files as types).
Item {
  id: root

  // ---- host injections (never readonly: the shell assigns them) ----------
  property var shell: null
  property var manifest: null
  property string omarchyPath: Quickshell.env("OMARCHY_PATH")

  readonly property string pluginId: (manifest && manifest.id) || Model.PLUGIN_ID
  property bool opened: false
  property bool closingFromHost: false

  // ---- keyboard focus ------------------------------------------------------
  // The control h/j/k/l act on: a view of Model.VIEWS and a stop in it.
  property string focusView: "picker"
  property int focusIndex: 0
  readonly property string shownView: focusView
  // The keyboard is on "Copy as" (f) instead of a control.
  property bool formatsFocused: false
  property int formatCursor: 0
  property bool settingsOpen: false
  property bool helpOpen: false
  // Position in the recent colors while stepping with PgUp/PgDn (-1: none).
  property int historyIndex: -1
  // The clipboard as it was when a payload color opened Tint (F-1.1a).
  property string watchSkip: ""
  // The short line at the bottom: what was copied, what went wrong.
  property string status: ""
  property bool statusWarn: false

  readonly property QtObject state: stateHolder.item
  property QtObject stateHolder: QtObject { property QtObject item: null }

  // ---- theme ---------------------------------------------------------------
  readonly property QtObject ui: QtObject {
    // Tooltips only after the pointer really moves inside the window: not
    // when the cursor merely sits where a window switch left it, and not
    // while the keyboard is in use.
    property bool pointerActive: false
    readonly property color foreground: Commons.Color.foreground
    readonly property color background: Commons.Color.background
    readonly property color accent: Commons.Color.accent
    readonly property color urgent: Commons.Color.urgent
    readonly property color dim: Qt.darker(Commons.Color.foreground, 1.55)
    readonly property string fontFamily: Style.font.family
    function t(key) { return strings.t(key) }
    // "Copy (Enter)": a control's name with its key, for tooltips (NF-6).
    function withKey(label, key) { return strings.t("hint.withKey").arg(label).arg(key) }
    function alpha(base, opacity) { return Qt.rgba(base.r, base.g, base.b, opacity) }
  }

  readonly property QtObject strings: Commons.Translations { directory: Qt.resolvedUrl("i18n") }

  function t(key) { return strings.t(key) }

  // ------------------------------------------------------------- lifecycle

  function ensureState() {
    if (stateHolder.item) return stateHolder.item
    var component = Qt.createComponent(Qt.resolvedUrl("State.qml"))
    if (component.status !== Component.Ready) {
      console.warn("tint: State.qml: " + component.errorString())
      return null
    }
    var created = component.createObject(root)
    created.copied.connect(root.writeClipboard)
    created.start()
    stateHolder.item = created
    return created
  }

  // The parts are loaded by URL with their properties set from the start.
  // Settings load the first time they open (NF-3).
  function partProperties() { return { state: root.state, ui: root.ui, panel: root } }

  function loadParts() {
    if (!root.state || inputLoader.item) return
    inputLoader.setSource(Qt.resolvedUrl("InputBar.qml"), partProperties())
    actionLoader.setSource(Qt.resolvedUrl("ActionBar.qml"), partProperties())
    previewLoader.setSource(Qt.resolvedUrl("Preview.qml"), partProperties())
    formatsLoader.setSource(Qt.resolvedUrl("Formats.qml"), partProperties())
    controlsLoader.setSource(Qt.resolvedUrl("Controls.qml"), partProperties())
  }

  onSettingsOpenChanged: if (root.settingsOpen && !settingsLoader.item)
    settingsLoader.setSource(Qt.resolvedUrl("SettingsView.qml"), { state: root.state, ui: root.ui })
  onHelpOpenChanged: if (root.helpOpen && !helpLoader.item)
    helpLoader.setSource(Qt.resolvedUrl("Help.qml"), { state: root.state, ui: root.ui })

  // F-1.1, F-1.4, F-9.2. The shell hands every summon's payload here.
  function open(payloadJson) {
    var payload = Model.readPayload(payloadJson)
    var alreadyOpen = root.opened && window.visible
    var current = ensureState()
    if (!current) return
    root.closingFromHost = false
    root.opened = true
    if (payload.color !== "" && !current.load(payload.color)) flash(t("status.notAColor"), true)
    if (!alreadyOpen) {
      loadParts()
      root.settingsOpen = false
      root.helpOpen = false
      focusControl(Model.openingView(current.settings), 0)
      window.visible = true
      // No payload color: the clipboard, else the last color used. With
      // one, only note the clipboard so following it starts from there.
      if (payload.color === "") clipboardOnOpen.running = true
      else clipboardBaseline.running = true
    } else {
      focusWindow()
    }
    focusKeys()
  }

  // Host-initiated close (`shell hide`): the shell already knows.
  function close() {
    root.closingFromHost = true
    root.opened = false
    window.visible = false
    root.closingFromHost = false
  }

  // User-initiated close (Esc, the window's close key): tell the shell so it
  // unloads the panel (F-9.1).
  function requestClose() {
    if (root.shell && typeof root.shell.hide === "function") root.shell.hide(root.pluginId)
    else close()
  }

  // Takes the keyboard from any field. The sink is a plain item inside the
  // FocusScope: focusing the scope itself would hand focus back to the
  // field that had it.
  function focusKeys() {
    Qt.callLater(function() { keySink.forceActiveFocus() })
  }

  function flash(text, warn, duration) {
    root.status = text
    root.statusWarn = !!warn
    statusTimer.interval = duration || 3500
    statusTimer.restart()
  }

  // ------------------------------------------------------------ clipboard

  // F-5.1, F-5.4: wl-copy keeps serving the text after Tint closes; that is
  // how Wayland clipboards work, and it ends at the next copy.
  function writeClipboard(text, label) {
    Quickshell.execDetached(["wl-copy", "--", text])
    var shown = label !== "" ? label : t("status.copiedBlock")
    flash(t("status.copied").arg(shown.length > 60 ? shown.slice(0, 57) + "..." : shown), false)
    if (root.state && root.state.settings.notifyOnCopy)
      Quickshell.execDetached([root.omarchyPath + "/bin/omarchy-notification-send", "--app-name", "Tint", "-u", "low",
        "--transient", "-g", String.fromCodePoint(0xF0301), Model.safeText(t("notify.copied")), Model.safeText(shown)])
  }

  function copy() {
    if (root.state) root.state.commit()
  }

  function pasteFromClipboard() {
    pasteRead.running = true
  }

  // F-1.1: the clipboard on open (text only; an image or nothing is fine).
  Process {
    id: clipboardOnOpen
    command: ["wl-paste", "--no-newline", "--type", "text"]
    stdout: StdioCollector {
      onStreamFinished: {
        var current = root.state
        if (!current) return
        if (!current.load(text, "")) {
          // Not a color: the last color used, else the default.
          if (current.history.length > 0) current.load(current.history[0], "")
          else if (!current.original) current.load("#3b82f6", "")
        }
        current.stack = Model.emptyStack()
        // F-1.1a: start following after the first read.
        if (current.settings.followClipboard) clipboardWatch.running = true
      }
    }
  }

  // F-1.1a with a payload color: the clipboard is not loaded, but following
  // starts all the same. wl-paste --watch reports the clipboard it finds at
  // start; that report is skipped (watchSkip) so it does not replace the
  // payload color.
  Process {
    id: clipboardBaseline
    command: ["wl-paste", "--no-newline", "--type", "text"]
    stdout: StdioCollector {
      onStreamFinished: {
        root.watchSkip = String(text)
        if (root.state && root.state.settings.followClipboard) clipboardWatch.running = true
      }
    }
  }

  // Ctrl+V outside the input line.
  Process {
    id: pasteRead
    command: ["wl-paste", "--no-newline", "--type", "text"]
    stdout: StdioCollector {
      onStreamFinished: {
        if (root.state && !root.state.load(text)) root.flash(root.t("status.notAColor"), true)
      }
    }
  }

  // F-1.1a: a line per clipboard change, only while the window is open
  // (NF-8: this Process, and with it wl-paste, dies with the window).
  Process {
    id: clipboardWatch
    running: false
    command: ["wl-paste", "--type", "text", "--watch", "echo", "changed"]
    stdout: SplitParser {
      onRead: function(line) { if (!followRead.running) followRead.running = true }
    }
  }

  Process {
    id: followRead
    command: ["wl-paste", "--no-newline", "--type", "text"]
    stdout: StdioCollector {
      onStreamFinished: {
        var current = root.state
        if (!current || !current.settings.followClipboard) return
        var value = String(text)
        var skip = root.watchSkip
        root.watchSkip = ""
        if (skip !== "" && value === skip) return
        // Tint's own copies, and what is already loaded, are not news.
        if (value.trim() === "" || value === current.lastCopied || value === current.output) return
        if (current.original && value === current.original.text) return
        current.load(value)
      }
    }
  }

  Connections {
    target: root.state
    // Fewer "Copy as" rows (a setting, or the name row going away): keep the
    // cursor on one.
    function onFormatsChanged() {
      if (root.state) root.formatCursor = Math.max(0, Math.min(root.state.formats.length - 1, root.formatCursor))
    }
    function onSettingsChanged() {
      if (!root.state) return
      // The current view was switched off: go to the first one shown.
      var shown = Model.shownViews(root.state.settings)
      if (shown.indexOf(root.focusView) === -1) {
        root.focusView = Model.openingView(root.state.settings)
        root.focusIndex = 0
      }
      // Fewer "Copy as" rows: keep the cursor on one.
      var follow = root.state.settings.followClipboard
      if (clipboardWatch.running !== follow && root.opened) clipboardWatch.running = follow
    }
  }

  // F-9.2: bring the open window forward (to its workspace, if elsewhere).
  function focusWindow() {
    Hyprland.dispatch('hl.dsp.focus({ window = hl.get_window("title:^Tint$") })')
  }

  Timer {
    id: statusTimer
    interval: 3500
    onTriggered: root.status = ""
  }

  // ---------------------------------------------------------------- focus

  // Puts the keyboard on a control of a view (Tab, a click, a tab).
  function focusControl(view, index) {
    if (Model.viewIndex(view) === -1) return
    // A view switched off in the settings (F-9.6) cannot be opened.
    if (root.state && Model.shownViews(root.state.settings).indexOf(view) === -1) return
    root.focusView = view
    root.focusIndex = index
    root.formatsFocused = false
    root.settingsOpen = false
    root.helpOpen = false
  }

  // c: the keyboard to "Copy as"; c again (or Esc) goes back.
  function toggleFormats() {
    root.formatsFocused = !root.formatsFocused
    root.settingsOpen = false
    root.helpOpen = false
    focusKeys()
  }

  // A section's letter: open it, or (pressed again) stay on it; c toggles.
  function openSection(section) {
    if (section === "formats") { toggleFormats(); return }
    if (section === root.focusView && !root.formatsFocused) return
    focusControl(section, 0)
  }

  // Tab / Shift+Tab: the next / previous control of the section.
  function nextControl(delta) {
    if (root.formatsFocused) { moveRow(delta); return }
    root.focusIndex = Model.nextControl(root.focusView, root.focusIndex, delta)
  }

  function moveRow(delta) {
    root.formatCursor = Math.max(0, Math.min(root.state.formats.length - 1, root.formatCursor + delta))
  }

  // h/j/k/l and the arrows: adjust the focused control. `across` is -1 (h)
  // or +1 (l), `up` +1 (k) or -1 (j). On the picker's square they are its
  // two axes; on a slider right and up both increase it.
  function adjust(across, up, big, fine) {
    var current = root.state
    var view = root.focusView
    var index = root.focusIndex
    if (root.formatsFocused) { if (up !== 0) moveRow(-up); return }
    if (view === "picker" && index === 0) { current.stepSquare(across, up, big, fine); return }
    var direction = across !== 0 ? across : up
    // The picker after its square: 1 hue, 2 alpha, 3 saturation, 4 brightness.
    if (view === "picker") current.stepChannel("hsv", [0, 0, 3, 1, 2][index], direction, big, fine)
    else if (view === "mix") {
      if (index === 1) current.mixSpace = current.mixSpace === "oklab" ? "srgb" : "oklab"
      else if (index === 2) current.stepMixRatio(direction, big, fine)
    } else {
      current.stepChannel(view, index, direction, big, fine)
    }
  }

  // ------------------------------------------------------------- actions

  // PgUp/PgDn: step through the recent colors (F-8.1).
  function stepHistory(direction) {
    var current = root.state
    if (!current || current.history.length === 0) return
    var next = Math.max(0, Math.min(current.history.length - 1, root.historyIndex + direction))
    if (next === root.historyIndex) return
    var list = current.history.slice()
    root.historyIndex = next
    current.load(list[next], "history")
    current.history = list
  }

  function toggleSettings() {
    root.settingsOpen = !root.settingsOpen
    root.helpOpen = false
    focusKeys()
  }

  function toggleHelp() {
    root.helpOpen = !root.helpOpen
    root.settingsOpen = false
    focusKeys()
  }

  readonly property bool editing: (inputLoader.item && inputLoader.item.editing === true)
    || (controlsLoader.item && controlsLoader.item.editing === true)
    || (settingsLoader.item && settingsLoader.item.editing === true)

  function handleKey(event) {
    var current = root.state
    if (!current) return false
    var shift = (event.modifiers & Qt.ShiftModifier) !== 0
    var ctrl = (event.modifiers & Qt.ControlModifier) !== 0
    var alt = (event.modifiers & Qt.AltModifier) !== 0
    var key = event.key
    var text = event.text

    // Esc steps back and never closes the window: it is an ordinary app,
    // closed like one (the window manager's key, Ctrl+W or Ctrl+Q).
    if (key === Qt.Key_Escape) {
      if (root.helpOpen) root.helpOpen = false
      else if (root.settingsOpen) root.settingsOpen = false
      else if (root.formatsFocused) root.formatsFocused = false
      return true
    }
    if (ctrl && (key === Qt.Key_W || key === Qt.Key_Q)) { requestClose(); return true }
    if (text === "?") { toggleHelp(); return true }
    if (text === ",") { toggleSettings(); return true }
    if (ctrl && key === Qt.Key_Z) { if (shift ? current.redo() : current.undo()) root.historyIndex = -1; return true }
    if (ctrl && key === Qt.Key_Y) { if (current.redo()) root.historyIndex = -1; return true }
    if (ctrl && key === Qt.Key_V) { pasteFromClipboard(); return true }
    if (key === Qt.Key_Return || key === Qt.Key_Enter) {
      if (root.formatsFocused) current.copyAs(current.formats[root.formatCursor].id)
      else copy()
      return true
    }
    if (root.settingsOpen || root.helpOpen) return false

    if (key === Qt.Key_Tab || key === Qt.Key_Backtab) { nextControl(shift || key === Qt.Key_Backtab ? -1 : 1); return true }
    if (key === Qt.Key_PageUp || key === Qt.Key_PageDown) { stepHistory(key === Qt.Key_PageDown ? 1 : -1); return true }

    // Key codes, not text: with a modifier held the text is not the letter.
    // Shift: ten units; Alt: a tenth.
    if (key === Qt.Key_Left || key === Qt.Key_H) { adjust(-1, 0, shift, alt); return true }
    if (key === Qt.Key_Right || key === Qt.Key_L) { adjust(1, 0, shift, alt); return true }
    if (key === Qt.Key_Up || key === Qt.Key_K) { adjust(0, 1, shift, alt); return true }
    if (key === Qt.Key_Down || key === Qt.Key_J) { adjust(0, -1, shift, alt); return true }
    if (key === Qt.Key_Backspace) { current.quick("reset"); return true }
    if (ctrl || alt) return false

    var section = Model.sectionForKey(text)
    if (section !== "") { openSection(section); return true }
    if (text === "[" || text === "]") { current.stepChannel("oklch", 3, text === "]" ? 1 : -1, false, false); return true }
    if (text === "/" || text === "#") { if (inputLoader.item) inputLoader.item.focusInput(text === "#" ? "#" : ""); return true }
    if (text === "a" && current.ambiguous) { current.toggleArgb(); return true }
    // F-4.4: the action bar.
    var quick = { "+": "lighter", "=": "lighter", "-": "darker", "*": "saturate", "_": "desaturate",
                  "x": "complement", "n": "invert" }
    if (quick[text]) { current.quick(quick[text]); return true }
    if (key === Qt.Key_Space) {
      if (root.formatsFocused) current.copyAs(current.formats[root.formatCursor].id)
      else if (root.focusView === "mix") current.applyMix()
      return true
    }
    // Typing a number on a control edits its value; e edits any value.
    if (text === "e" || (text.length === 1 && /[0-9.]/.test(text))) {
      if (controlsLoader.item && !root.formatsFocused) controlsLoader.item.beginEdit(text === "e" ? "" : text)
      return true
    }
    return false
  }

  // ShellIpc: `omarchy-shell canseyran.tint ping` answers while it is open.
  ShellIpc {
    target: root.pluginId
    function ping(): string { return "ok" }
    function current(): string { return root.state ? root.state.output : "" }
  }

  // ---------------------------------------------------------------- window

  FloatingWindow {
    id: window
    title: "Tint"
    color: root.ui.background
    implicitWidth: 960
    implicitHeight: 640
    minimumSize: Qt.size(760, 520)
    visible: false

    onVisibleChanged: {
      if (!visible && !root.closingFromHost && root.opened) root.requestClose()
    }

    FocusScope {
      id: keyCatcher
      anchors.fill: parent
      focus: true

      // Leaving the window (the scope loses active focus with it): a window
      // switch lands the cursor anywhere, so wait for real movement again.
      onActiveFocusChanged: if (!activeFocus) root.ui.pointerActive = false

      Keys.priority: Keys.BeforeItem
      Keys.onPressed: function(event) {
        root.ui.pointerActive = false
        if (root.editing) return
        if (root.handleKey(event)) event.accepted = true
      }

      Item {
        id: keySink
        focus: true
      }

      // Watches the pointer without taking it from the controls.
      HoverHandler {
        id: pointerWatch
        property point last: Qt.point(-1, -1)
        onPointChanged: {
          var at = point.position
          if (last.x >= 0 && (Math.abs(at.x - last.x) > 3 || Math.abs(at.y - last.y) > 3)) root.ui.pointerActive = true
          last = at
        }
        onHoveredChanged: if (!hovered) last = Qt.point(-1, -1)
      }

      MouseArea {
        anchors.fill: parent
        onPressed: function(mouse) { keySink.forceActiveFocus(); mouse.accepted = false }
      }

      ColumnLayout {
        anchors.fill: parent
        anchors.margins: Style.spacing.panelPadding
        spacing: Style.space(14)

        // ------------------------------------------------------- header
        RowLayout {
          Layout.fillWidth: true
          spacing: Style.space(12)

          Text {
            textFormat: Text.PlainText
            text: String.fromCodePoint(0xF0301) // invert-colors: a drop
            color: root.ui.accent
            font.family: root.ui.fontFamily
            font.pixelSize: Style.font.display
          }

          ColumnLayout {
            Layout.fillWidth: root.settingsOpen || root.helpOpen
            Layout.preferredWidth: Style.space(150)
            spacing: 0

            Text {
              textFormat: Text.PlainText
              text: root.settingsOpen ? root.t("settings.title") : root.helpOpen ? root.t("help.title") : root.t("panel.title")
              color: root.ui.foreground
              font.family: root.ui.fontFamily
              font.pixelSize: Style.font.heading
              font.bold: true
            }

            Text {
              textFormat: Text.PlainText
              Layout.fillWidth: true
              text: {
                var current = root.state
                if (!current) return ""
                var parts = [current.notationLabel, root.t("gamut." + current.gamut)]
                if (current.changed) parts.push(root.t("panel.edited"))
                return parts.join(" · ")
              }
              color: root.ui.dim
              font.family: root.ui.fontFamily
              font.pixelSize: Style.font.caption
              font.capitalization: Font.SmallCaps
              elide: Text.ElideRight
            }
          }

          // The color line (F-1.2), between the title and the buttons.
          Loader {
            id: inputLoader
            Layout.fillWidth: true
            Layout.alignment: Qt.AlignVCenter
            visible: !root.settingsOpen && !root.helpOpen
          }

          HeaderButton {
            glyph: String.fromCodePoint(0xF054C) // undo
            tooltip: root.ui.withKey(root.t("action.undo"), "Ctrl+Z")
            enabled: !!root.state && root.state.stack.past.length > 0
            onClicked: { root.state.undo(); root.focusKeys() }
          }
          HeaderButton {
            glyph: String.fromCodePoint(0xF044E) // redo
            tooltip: root.ui.withKey(root.t("action.redo"), "Ctrl+Shift+Z")
            enabled: !!root.state && root.state.stack.future.length > 0
            onClicked: { root.state.redo(); root.focusKeys() }
          }
          HeaderButton {
            glyph: String.fromCodePoint(0xF018F) // content-copy
            tooltip: root.ui.withKey(root.t("action.copy"), root.t("key.enter"))
            onClicked: { root.copy(false); root.focusKeys() }
          }
          HeaderButton {
            glyph: String.fromCodePoint(root.helpOpen ? 0xF004D : 0xF02D7) // arrow-left / help-circle
            active: root.helpOpen
            tooltip: root.helpOpen ? root.ui.withKey(root.t("settings.back"), "Esc") : root.ui.withKey(root.t("help.title"), "?")
            onClicked: root.toggleHelp()
          }
          HeaderButton {
            glyph: String.fromCodePoint(root.settingsOpen ? 0xF004D : 0xF0493) // arrow-left / cog
            active: root.settingsOpen
            tooltip: root.settingsOpen ? root.ui.withKey(root.t("settings.back"), "Esc") : root.ui.withKey(root.t("settings.title"), ",")
            onClicked: root.toggleSettings()
          }
        }

        Text {
          textFormat: Text.PlainText
          Layout.fillWidth: true
          visible: text !== ""
          text: root.state ? root.state.problem : ""
          color: root.ui.urgent
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.caption
          wrapMode: Text.WordWrap
        }

        // ---------------------------------------------------- action bar
        Loader {
          id: actionLoader
          Layout.fillWidth: true
          visible: !root.settingsOpen && !root.helpOpen
        }

        // ---------------------------------------------------- main area
        RowLayout {
          id: mainArea
          Layout.fillWidth: true
          Layout.fillHeight: true
          visible: !root.settingsOpen && !root.helpOpen
          spacing: Style.space(20)

          // Left: the swatch, the formats under it.
          ColumnLayout {
            readonly property real columnWidth: Math.min(Style.space(460), window.width * 0.42)
            Layout.fillWidth: false
            Layout.preferredWidth: columnWidth
            Layout.maximumWidth: columnWidth
            Layout.fillHeight: true
            spacing: Style.space(12)

            Loader {
              id: previewLoader
              Layout.fillWidth: true
            }

            Loader {
              id: formatsLoader
              Layout.fillWidth: true
              Layout.fillHeight: true
            }
          }

          // Right: the views.
          Loader {
            id: controlsLoader
            Layout.fillWidth: true
            Layout.fillHeight: true
          }

          // Far right: recent colors (F-8.1).
          ColumnLayout {
            Layout.fillWidth: false
            Layout.fillHeight: true
            Layout.preferredWidth: Style.space(28)
            Layout.maximumWidth: Style.space(28)
            spacing: Style.space(6)

            Text {
              Layout.alignment: Qt.AlignHCenter
              textFormat: Text.PlainText
              text: String.fromCodePoint(0xF02DA) // history
              color: root.ui.dim
              font.family: root.ui.fontFamily
              font.pixelSize: Style.font.body

              MouseArea {
                id: historyIconMouse
                anchors.fill: parent
                hoverEnabled: true
              }

              PanelToolTip {
                visible: root.ui.pointerActive && historyIconMouse.containsMouse
                text: root.ui.withKey(root.t("panel.recent"), "PgUp / PgDn")
              }
            }

            ListView {
              Layout.preferredWidth: Style.space(28)
              Layout.fillHeight: true
              clip: true
              boundsBehavior: Flickable.StopAtBounds
              spacing: Style.space(4)
              model: root.state ? root.state.history : []

              delegate: RecentSwatch {
                required property string modelData
                required property int index
                width: ListView.view.width
                value: modelData
                selected: root.historyIndex === index
                onClicked: { root.historyIndex = index; root.state.load(modelData, "history"); root.focusKeys() }
              }
            }
          }
        }

        Loader {
          id: settingsLoader
          Layout.fillWidth: true
          Layout.fillHeight: true
          visible: root.settingsOpen
          onVisibleChanged: if (!visible) root.focusKeys()
        }

        Loader {
          id: helpLoader
          Layout.fillWidth: true
          Layout.fillHeight: true
          visible: root.helpOpen
        }
      }

      // What was copied, or what went wrong: a short toast at the bottom (F-5.4).
      Rectangle {
        anchors.horizontalCenter: parent.horizontalCenter
        anchors.bottom: parent.bottom
        anchors.bottomMargin: Style.spacing.panelPadding
        visible: root.status !== ""
        width: Math.min(parent.width - Style.spacing.panelPadding * 2, toastText.implicitWidth + Style.space(28))
        height: toastText.implicitHeight + Style.space(14)
        radius: Style.cornerRadius
        color: Commons.Color.tooltip.background
        border.width: 1
        border.color: root.statusWarn ? root.ui.urgent : root.ui.accent

        Text {
          id: toastText
          anchors.centerIn: parent
          width: Math.min(implicitWidth, parent.parent.width - Style.spacing.panelPadding * 2 - Style.space(28))
          textFormat: Text.PlainText
          text: root.status
          color: root.statusWarn ? root.ui.urgent : root.ui.foreground
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.bodySmall
          horizontalAlignment: Text.AlignHCenter
          wrapMode: Text.WordWrap
        }
      }
    }
  }

  // --------------------------------------------------------------- parts

  // The tinted square buttons of Overdue's hero.
  component HeaderButton: Rectangle {
    id: headerButton
    signal clicked()
    property string glyph: ""
    property string tooltip: ""
    property bool active: false
    readonly property bool hot: headerMouse.containsMouse && enabled
    implicitWidth: Style.space(34)
    implicitHeight: implicitWidth
    radius: Style.cornerRadius
    opacity: enabled ? 1 : 0.4
    color: root.ui.alpha(root.ui.accent, hot || active ? 0.3 : 0.12)
    border.width: hot ? Math.max(1, Style.hoverBorderWidth) : 0
    border.color: root.ui.accent

    Text {
      anchors.centerIn: parent
      textFormat: Text.PlainText
      text: headerButton.glyph
      color: root.ui.accent
      font.family: root.ui.fontFamily
      font.pixelSize: Style.font.heading
    }

    MouseArea {
      id: headerMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: headerButton.enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
      onClicked: if (headerButton.enabled) headerButton.clicked()
    }

    PanelToolTip {
      visible: root.ui.pointerActive && headerMouse.containsMouse
      text: headerButton.tooltip
    }
  }

  component RecentSwatch: Rectangle {
    id: swatch
    signal clicked()
    property string value: ""
    property bool selected: false
    implicitHeight: width
    radius: Math.min(Style.cornerRadius, width / 4)
    color: root.state ? root.state.previewColor(value) : "transparent"
    border.width: selected || swatchMouse.containsMouse ? 2 : 1
    border.color: selected ? root.ui.accent : root.ui.alpha(root.ui.foreground, swatchMouse.containsMouse ? 0.8 : 0.25)

    MouseArea {
      id: swatchMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      onClicked: swatch.clicked()
    }

    PanelToolTip {
      visible: root.ui.pointerActive && swatchMouse.containsMouse
      text: swatch.value
    }
  }
}
