import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// The action bar (F-4.4): each quick action with its key, under the header.
//
// Holds no data: everything binds to `state` (State.qml).
Item {
  id: root

  property QtObject state: null
  property QtObject ui: null
  property Item panel: null
  readonly property bool editing: false

  function t(key) { return ui ? ui.t(key) : key }

  implicitHeight: bar.implicitHeight

  // The action bar (F-4.4): the actions aligned right, without a title to
  // save room. They keep one line while they fit, and wrap (in reading
  // order) only when the window is too narrow.
  RowLayout {
    id: bar
    anchors.left: parent.left
    anchors.right: parent.right
    spacing: Style.space(12)

    Item { Layout.fillWidth: true }

    Flow {
      id: actions
      // The width of all actions on one line.
      readonly property real naturalWidth: {
        var total = 0
        var count = 0
        for (var i = 0; i < children.length; i++) {
          if (children[i].implicitWidth > 0) { total += children[i].implicitWidth; count++ }
        }
        return total + Math.max(0, count - 1) * spacing
      }
      Layout.preferredWidth: Math.min(naturalWidth, root.width)
      spacing: Style.space(4)

      Repeater {
        model: [
          { id: "lighter", key: "+" }, { id: "darker", key: "-" },
          { id: "saturate", key: "*" }, { id: "desaturate", key: "_" },
          { id: "complement", key: "x" }, { id: "invert", key: "n" },
          { id: "reset", key: "⌫" }
        ]

        Chip {
          required property var modelData
          label: root.t("quick." + modelData.id)
          keyName: modelData.key
          tooltip: root.ui.withKey(root.t("quick." + modelData.id + ".tooltip"), modelData.key)
          onClicked: root.state.quick(modelData.id)
        }
      }
    }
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
