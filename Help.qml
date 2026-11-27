import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui

// Every key, grouped (NF-6), opened with ? or the help button and closed
// with Esc or ? again.
Item {
  id: root

  property QtObject state: null
  property QtObject ui: null
  readonly property bool editing: false

  function t(key) { return ui ? ui.t(key) : key }

  // [section, [[keys, label key], ...]]
  readonly property var sections: [
    ["help.move", [
      ["p  o  s  r  w  m", "help.views"],
      ["c", "help.formats"],
      ["Tab  Shift+Tab", "help.controls"],
      ["/", "help.input"],
      ["Esc", "help.back"]]],
    ["help.adjust", [
      ["h  l  ←  →", "help.adjustAcross"],
      ["j  k  ↓  ↑", "help.adjustUp"],
      ["Shift", "help.big"],
      ["Alt", "help.fine"],
      ["0-9  e", "help.type"],
      ["[  ]", "help.alpha"],
      ["Space", "help.mix"]]],
    ["help.actions", [
      ["+  -", "help.quickLight"],
      ["*  _", "help.quickChroma"],
      ["x  n", "help.quickOther"],
      ["⌫", "help.reset"]]],
    ["help.copy", [
      ["Enter", "help.copyMain"],
      ["c  Enter", "help.copyAs"],
      ["Ctrl+V", "help.paste"],
      ["a", "help.argb"]]],
    ["help.window", [
      ["Ctrl+Z  Ctrl+Shift+Z", "help.undo"],
      ["PgUp  PgDn", "help.recent"],
      [",", "help.settings"],
      ["?", "help.help"],
      ["Ctrl+W  Ctrl+Q", "help.close"]]]
  ]

  Flickable {
    anchors.fill: parent
    contentHeight: grid.implicitHeight
    clip: true
    boundsBehavior: Flickable.StopAtBounds

    GridLayout {
      id: grid
      width: parent.width
      columns: width > Style.space(700) ? 2 : 1
      columnSpacing: Style.space(40)
      rowSpacing: Style.space(18)

      Repeater {
        model: root.sections

        ColumnLayout {
          id: section
          required property var modelData
          Layout.fillWidth: true
          Layout.alignment: Qt.AlignTop
          spacing: Style.space(6)

          PanelSectionHeader {
            text: root.t(section.modelData[0])
            foreground: root.ui.foreground
            fontFamily: root.ui.fontFamily
          }

          Repeater {
            model: section.modelData[1]

            RowLayout {
              id: line
              required property var modelData
              Layout.fillWidth: true
              spacing: Style.space(12)

              Row {
                Layout.preferredWidth: Style.space(160)
                spacing: Style.space(4)

                Repeater {
                  model: line.modelData[0].split("  ")

                  Rectangle {
                    required property string modelData
                    width: capText.implicitWidth + Style.space(10)
                    height: capText.implicitHeight + Style.space(4)
                    radius: Math.min(Style.cornerRadius, height / 2)
                    color: root.ui.alpha(root.ui.foreground, 0.08)

                    Text {
                      id: capText
                      anchors.centerIn: parent
                      textFormat: Text.PlainText
                      text: parent.modelData
                      color: root.ui.foreground
                      font.family: root.ui.fontFamily
                      font.pixelSize: Style.font.caption
                    }
                  }
                }
              }

              Text {
                textFormat: Text.PlainText
                Layout.fillWidth: true
                text: root.t(line.modelData[1])
                color: root.ui.dim
                font.family: root.ui.fontFamily
                font.pixelSize: Style.font.bodySmall
                wrapMode: Text.WordWrap
              }
            }
          }
        }
      }
    }
  }
}
