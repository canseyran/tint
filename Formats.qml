import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// F-3.3 / F-5.2: "Copy as", the color in every notation under the swatch.
// Click a row to copy it, or press c to move the keyboard here: j/k (or
// Up/Down) pick a row, Enter or Space copies it, c or Esc go back to the
// controls. The notation the input came in is marked: Enter elsewhere
// copies that one.
Item {
  id: root

  property QtObject state: null
  property QtObject ui: null
  property Item panel: null
  readonly property bool editing: false

  readonly property var rows: state ? state.formats : []
  readonly property bool focused: !!panel && panel.formatsFocused
  readonly property int cursor: panel ? panel.formatCursor : 0

  function t(key) { return ui ? ui.t(key) : key }

  function activate(index) {
    if (index >= 0 && index < rows.length) state.copyAs(rows[index].id)
  }

  onCursorChanged: list.positionViewAtIndex(cursor, ListView.Contain)

  // The heading, with the key that moves the keyboard here.
  RowLayout {
    id: heading
    anchors.left: parent.left
    anchors.right: parent.right
    spacing: Style.space(8)

    Text {
      textFormat: Text.PlainText
      Layout.fillWidth: true
      text: root.t("formats.title")
      color: root.focused ? root.ui.accent : root.ui.dim
      font.family: root.ui.fontFamily
      font.pixelSize: Style.font.caption
      font.bold: true
      font.capitalization: Font.SmallCaps
    }

    Rectangle {
      width: keyText.implicitWidth + Style.space(8)
      height: keyText.implicitHeight + Style.space(2)
      radius: Math.min(Style.cornerRadius, height / 2)
      color: root.focused ? root.ui.alpha(root.ui.accent, 0.2) : root.ui.alpha(root.ui.foreground, 0.08)

      Text {
        id: keyText
        anchors.centerIn: parent
        textFormat: Text.PlainText
        text: "c"
        color: root.focused ? root.ui.accent : root.ui.dim
        font.family: root.ui.fontFamily
        font.pixelSize: Style.font.caption
      }

      MouseArea {
        id: keyMouse
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: if (root.panel) root.panel.toggleFormats()
      }

      PanelToolTip {
        visible: root.ui.pointerActive && keyMouse.containsMouse
        text: root.ui.withKey(root.t("formats.focus"), "c")
      }
    }
  }

  Rectangle {
    anchors.fill: list
    anchors.margins: -Style.space(4)
    color: "transparent"
    radius: Style.cornerRadius
    border.width: root.focused ? 2 : 0
    border.color: root.ui.accent
  }

  ListView {
    id: list
    anchors.top: heading.bottom
    anchors.topMargin: Style.space(8)
    anchors.left: parent.left
    anchors.right: parent.right
    anchors.bottom: parent.bottom
    clip: true
    boundsBehavior: Flickable.StopAtBounds
    spacing: Style.space(2)
    model: root.rows

    delegate: Item {
      id: row
      required property var modelData
      required property int index
      readonly property bool current: root.focused && root.cursor === index
      readonly property bool hot: rowMouse.containsMouse
      readonly property bool inputNotation: !!root.state && root.state.notationLabel === modelData.label
      width: list.width
      height: Math.max(Style.space(26), valueText.implicitHeight + Style.space(8))

      Rectangle {
        anchors.fill: parent
        radius: Style.cornerRadius
        color: row.current || row.hot ? root.ui.alpha(root.ui.accent, row.hot ? 0.16 : 0.12) : "transparent"
        border.width: row.current ? 1 : 0
        border.color: root.ui.alpha(root.ui.accent, 0.7)
      }

      RowLayout {
        anchors.fill: parent
        anchors.leftMargin: Style.space(8)
        anchors.rightMargin: Style.space(8)
        spacing: Style.space(8)

        Text {
          textFormat: Text.PlainText
          Layout.preferredWidth: Style.space(62)
          text: row.modelData.label
          color: row.inputNotation ? root.ui.accent : root.ui.dim
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.caption
          font.bold: row.inputNotation
          elide: Text.ElideRight
        }

        Text {
          id: valueText
          textFormat: Text.PlainText
          Layout.fillWidth: true
          text: row.modelData.text
          color: root.ui.foreground
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.bodySmall
          wrapMode: Text.WrapAtWordBoundaryOrAnywhere
        }

        Text {
          textFormat: Text.PlainText
          visible: row.hot || row.current
          text: String.fromCodePoint(0xF018F) // content-copy
          color: root.ui.accent
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.bodySmall
        }
      }

      MouseArea {
        id: rowMouse
        anchors.fill: parent
        hoverEnabled: true
        cursorShape: Qt.PointingHandCursor
        onClicked: {
          if (root.panel) root.panel.formatCursor = row.index
          root.activate(row.index)
        }
      }

      PanelToolTip {
        visible: root.ui.pointerActive && rowMouse.containsMouse
        text: root.t("formats.copy")
      }
    }
  }
}
