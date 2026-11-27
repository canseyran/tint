import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// The input line (F-1.2), in the header between the title and the buttons,
// with the ARGB toggle when 8-digit hex is ambiguous (F-2.1).
//
// Holds no data: everything binds to `state` (State.qml).
ColumnLayout {
  id: root

  property QtObject state: null
  property QtObject ui: null
  property Item panel: null

  // True while the line has the keyboard, so the window's keys stand down.
  readonly property bool editing: input.activeFocus

  function t(key) { return ui ? ui.t(key) : key }

  // `/` selects the line to replace it; `#` starts a new hex value.
  function focusInput(prefix) {
    input.forceActiveFocus()
    if (prefix) {
      input.text = prefix
      input.cursorPosition = input.text.length
    } else {
      input.selectAll()
    }
  }

  function leaveInput() {
    if (root.state) root.state.inputInvalid = false
    input.text = Qt.binding(function() { return root.state ? root.state.output : "" })
    if (root.panel) root.panel.focusKeys()
  }

  spacing: Style.space(4)

  RowLayout {
    Layout.fillWidth: true
    spacing: Style.space(8)

    TextField {
      id: input
      Layout.fillWidth: true
      foreground: root.state && root.state.inputInvalid && activeFocus ? root.ui.urgent : root.ui.foreground
      font.family: root.ui.fontFamily
      font.pixelSize: Style.font.body
      placeholderText: "oklch(62% 0.19 259)"
      text: root.state ? root.state.output : ""
      onTextEdited: if (root.state) root.state.type(text)

      // Enter, Esc, Tab, Up and Down hand the keyboard back to the window.
      Keys.priority: Keys.BeforeItem
      Keys.onPressed: function(event) {
        if (event.key === Qt.Key_Escape || event.key === Qt.Key_Return || event.key === Qt.Key_Enter
            || event.key === Qt.Key_Tab || event.key === Qt.Key_Up || event.key === Qt.Key_Down) {
          root.leaveInput()
          event.accepted = true
        }
      }
      onActiveFocusChanged: if (!activeFocus) text = Qt.binding(function() { return root.state ? root.state.output : "" })
    }

    // F-2.1: read 8-digit hex the other way, shown only when it matters.
    Chip {
      visible: !!root.state && root.state.ambiguous
      label: root.state && root.state.qtArgb ? root.t("argb.qt") : root.t("argb.css")
      keyName: "a"
      active: !!root.state && root.state.qtArgb
      tooltip: root.ui.withKey(root.t("argb.tooltip"), "a")
      onClicked: root.state.toggleArgb()
    }
  }

  Text {
    textFormat: Text.PlainText
    Layout.fillWidth: true
    visible: !!root.state && root.state.inputInvalid && input.activeFocus
    text: root.t("input.invalid")
    color: root.ui.urgent
    font.family: root.ui.fontFamily
    font.pixelSize: Style.font.caption
    wrapMode: Text.WordWrap
  }

  // A small labelled button with its key in a keycap (Overdue's ActionLink).
  component Chip: Rectangle {
    id: chip
    signal clicked()
    property string label: ""
    property string keyName: ""
    property string tooltip: ""
    property bool active: false
    readonly property bool hot: chipMouse.containsMouse
    implicitWidth: chipRow.implicitWidth + Style.space(14)
    implicitHeight: chipRow.implicitHeight + Style.space(8)
    radius: Style.cornerRadius
    color: active ? root.ui.alpha(root.ui.accent, hot ? 0.3 : 0.16) : root.ui.alpha(root.ui.foreground, hot ? 0.1 : 0.05)

    Row {
      id: chipRow
      anchors.centerIn: parent
      spacing: Style.space(6)

      Text {
        anchors.verticalCenter: parent.verticalCenter
        textFormat: Text.PlainText
        text: chip.label
        color: chip.active || chip.hot ? root.ui.accent : root.ui.foreground
        font.family: root.ui.fontFamily
        font.pixelSize: Style.font.caption
      }

      Rectangle {
        anchors.verticalCenter: parent.verticalCenter
        visible: chip.keyName !== ""
        width: keyText.implicitWidth + Style.space(8)
        height: keyText.implicitHeight + Style.space(2)
        radius: Math.min(Style.cornerRadius, height / 2)
        color: root.ui.alpha(root.ui.foreground, 0.08)

        Text {
          id: keyText
          anchors.centerIn: parent
          textFormat: Text.PlainText
          text: chip.keyName
          color: root.ui.dim
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.caption
        }
      }
    }

    MouseArea {
      id: chipMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: Qt.PointingHandCursor
      onClicked: { chip.clicked(); if (root.panel) root.panel.focusKeys() }
    }

    PanelToolTip {
      visible: root.ui.pointerActive && chipMouse.containsMouse && chip.tooltip !== ""
      text: chip.tooltip
    }
  }
}
