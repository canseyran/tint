import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "ColorMath.js" as ColorMath

// The swatch (F-3.1) over a checkerboard, with the original beside it until
// the edit is copied (F-3.2; click it to go back), and the gamut flag
// (F-3.5).
ColumnLayout {
  id: root

  property QtObject state: null
  property QtObject ui: null
  property Item panel: null
  readonly property bool editing: false

  function t(key) { return ui ? ui.t(key) : key }

  spacing: Style.space(6)

  Item {
    Layout.fillWidth: true
    Layout.preferredHeight: Style.space(260)

    Checkerboard { anchors.fill: parent }

    Row {
      anchors.fill: parent

      Rectangle {
        width: root.state && root.state.changed ? parent.width / 2 : 0
        height: parent.height
        visible: width > 0
        color: root.state ? root.state.originalColor : "transparent"

        Text {
          anchors.left: parent.left
          anchors.bottom: parent.bottom
          anchors.margins: Style.space(6)
          textFormat: Text.PlainText
          text: root.t("swatch.before")
          color: root.state && root.state.original && ColorMath.convert(root.state.original.color, "oklab").coords[0] > 0.6 ? "#000000" : "#ffffff"
          opacity: 0.75
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.caption
        }

        MouseArea {
          id: originalMouse
          anchors.fill: parent
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          onClicked: root.state.quick("reset")
        }

        PanelToolTip {
          visible: root.ui.pointerActive && originalMouse.containsMouse
          text: root.ui.withKey(root.t("quick.reset.tooltip"), "Backspace")
        }
      }

      Rectangle {
        width: root.state && root.state.changed ? parent.width / 2 : parent.width
        height: parent.height
        color: root.state ? root.state.qmlColor : "transparent"

        Text {
          anchors.left: parent.left
          anchors.bottom: parent.bottom
          anchors.margins: Style.space(6)
          visible: !!root.state && root.state.changed
          textFormat: Text.PlainText
          text: root.t("swatch.after")
          color: root.state && ColorMath.convert(root.state.current, "oklab").coords[0] > 0.6 ? "#000000" : "#ffffff"
          opacity: 0.75
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.caption
        }
      }
    }

    Rectangle {
      anchors.fill: parent
      color: "transparent"
      border.width: 1
      border.color: root.ui.alpha(root.ui.foreground, 0.25)
    }
  }

  // F-3.5: outside sRGB, with the clipped fallback.
  Text {
    textFormat: Text.PlainText
    Layout.fillWidth: true
    visible: !!root.state && root.state.gamut !== "srgb"
    text: root.state && root.state.gamut !== "srgb"
      ? String.fromCodePoint(0xF0026) + " " + root.t("gamut.outside." + root.state.gamut).arg(root.state.clippedHex) : ""
    color: root.ui.urgent
    font.family: root.ui.fontFamily
    font.pixelSize: Style.font.caption
    wrapMode: Text.WordWrap
  }

  // Shows through translucent colors (F-3.1).
  component Checkerboard: Canvas {
    onWidthChanged: requestPaint()
    onHeightChanged: requestPaint()
    onPaint: {
      var context = getContext("2d")
      var cell = 8
      context.fillStyle = "#bfbfbf"
      context.fillRect(0, 0, width, height)
      context.fillStyle = "#ffffff"
      for (var row = 0; row * cell < height; row++)
        for (var column = row % 2; column * cell < width; column += 2)
          context.fillRect(column * cell, row * cell, cell, cell)
    }
  }
}
