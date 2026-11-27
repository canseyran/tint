import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "Model.js" as Model
import "Format.js" as Format

// Tint's settings (F-9.6), inside the window (open with the gear or ",").
// Built like Overdue's SettingsView: every row has a title and a short
// description on the left and the control in a fixed-width column on the
// right, so all controls line up. Values are stored in LocalStorage through
// State.setSetting.
Item {
  id: root

  property QtObject state: null
  property QtObject ui: null

  // True while a field has the keyboard (or a dropdown is open), so the
  // window's keys stand down.
  readonly property bool editing: {
    for (var i = 0; i < root.fields.length; i++) if (root.fields[i].editing) return true
    return false
  }
  property var fields: []

  readonly property var settings: state ? state.settings : Model.settingsWith({})
  readonly property real controlWidth: Style.spacing.numberFieldWidth

  function t(key) { return ui ? ui.t(key) : key }
  function change(key, value) { if (state && String(value) !== String(settings[key])) state.setSetting(key, value) }

  Flickable {
    anchors.fill: parent
    contentHeight: column.implicitHeight
    clip: true
    boundsBehavior: Flickable.StopAtBounds

    Column {
      id: column
      width: parent.width - Style.space(8)
      spacing: Style.space(10)

      Section { text: root.t("settings.input") }
      ToggleRow { key: "followClipboard" }
      ToggleRow { key: "qtArgb" }
      ChoiceRow { key: "startView"; choices: Model.shownViews(root.settings); labelPrefix: "view." }

      // The tabs: which are shown, and their order (F-9.6).
      Section { text: root.t("settings.views") }
      OrderRow { key: "views"; labelFor: function(id) { return root.t("view." + id) } }

      // The "Copy as" rows: which are shown, and their order.
      Section { text: root.t("settings.formats") }
      OrderRow { key: "formats"; labelFor: function(id) { return Format.notationLabel(id) } }

      Section { text: root.t("settings.steps") }
      NumberRow { key: "lightnessStep" }
      NumberRow { key: "chromaStep" }

      Section { text: root.t("settings.output") }
      DropdownRow { key: "defaultFormat"; choices: Model.SETTINGS.defaultFormat.options }
      ToggleRow { key: "notifyOnCopy" }
      NumberRow { key: "historyLength" }

      RowLayout {
        width: column.width
        spacing: Style.space(12)

        Caption { key: "clearHistory" }

        Control {
          Rectangle {
            id: clearButton
            anchors.right: parent.right
            readonly property bool hot: clearMouse.containsMouse || activeFocus
            width: clearText.implicitWidth + Style.space(16)
            height: clearText.implicitHeight + Style.space(10)
            radius: Style.cornerRadius
            color: root.ui.alpha(root.ui.urgent, hot ? 0.3 : 0.14)
            border.width: activeFocus ? 2 : 0
            border.color: root.ui.urgent
            activeFocusOnTab: true
            Keys.onPressed: function(event) {
              if (event.key === Qt.Key_Space || event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
                root.state.clearHistory()
                event.accepted = true
              }
            }

            Text {
              id: clearText
              anchors.centerIn: parent
              textFormat: Text.PlainText
              text: root.t("settings.clearHistory.action")
              color: root.ui.urgent
              font.family: root.ui.fontFamily
              font.pixelSize: Style.font.caption
            }

            MouseArea {
              id: clearMouse
              anchors.fill: parent
              hoverEnabled: true
              cursorShape: Qt.PointingHandCursor
              onClicked: root.state.clearHistory()
            }
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------- parts

  component Section: Item {
    property alias text: header.text
    width: column.width
    implicitHeight: header.implicitHeight + Style.space(6)

    PanelSectionHeader {
      id: header
      anchors.left: parent.left
      anchors.bottom: parent.bottom
      foreground: root.ui.foreground
      fontFamily: root.ui.fontFamily
    }
  }

  component Caption: ColumnLayout {
    property string key: ""

    Layout.fillWidth: true
    Layout.alignment: Qt.AlignTop
    spacing: Style.space(2)

    Text {
      textFormat: Text.PlainText
      Layout.fillWidth: true
      text: root.t("settings." + parent.key)
      color: root.ui.foreground
      font.family: root.ui.fontFamily
      font.pixelSize: Style.font.bodySmall
      wrapMode: Text.WordWrap
    }

    Text {
      textFormat: Text.PlainText
      Layout.fillWidth: true
      text: root.t("settings." + parent.key + ".desc")
      color: root.ui.dim
      font.family: root.ui.fontFamily
      font.pixelSize: Style.font.caption
      wrapMode: Text.WordWrap
    }
  }

  component Control: Item {
    default property alias content: holder.data
    Layout.preferredWidth: root.controlWidth
    Layout.alignment: Qt.AlignTop
    implicitHeight: holder.childrenRect.height

    Item {
      id: holder
      anchors.fill: parent
    }
  }

  // A list setting (views, "Copy as" formats): every option shown or not,
  // and (when shown) moved up or down. Shown ones come first in their
  // order, hidden ones after.
  component OrderRow: Column {
    id: orderRow
    property string key: ""
    property var labelFor: function(id) { return id }
    readonly property var shown: Model.settingValue(key, root.settings[key])
    readonly property var rows: shown.concat(Model.SETTINGS[key].options.filter(function(id) { return shown.indexOf(id) === -1 }))

    width: column.width
    spacing: Style.space(6)

    Text {
      width: parent.width
      textFormat: Text.PlainText
      text: root.t("settings." + orderRow.key + ".desc")
      color: root.ui.dim
      font.family: root.ui.fontFamily
      font.pixelSize: Style.font.caption
      wrapMode: Text.WordWrap
    }

    Repeater {
      model: orderRow.rows

      RowLayout {
        id: viewLine
        required property string modelData
        readonly property int position: orderRow.shown.indexOf(modelData)
        readonly property bool isShown: position !== -1
        width: orderRow.width
        spacing: Style.space(12)

        ToggleSwitch {
          activeFocusOnTab: true
          cursorRing: activeFocus
          hasCursor: activeFocus
          checked: viewLine.isShown
          foreground: root.ui.foreground
          onToggled: root.change(orderRow.key, Model.toggleShown(orderRow.shown, viewLine.modelData))
          Keys.onPressed: function(event) {
            if (event.key === Qt.Key_Space || event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
              toggled()
              event.accepted = true
            }
          }
        }

        Text {
          Layout.fillWidth: true
          textFormat: Text.PlainText
          text: orderRow.labelFor(viewLine.modelData)
          color: viewLine.isShown ? root.ui.foreground : root.ui.dim
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.bodySmall
        }

        MoveButton {
          glyph: String.fromCodePoint(0xF005D) // arrow-up
          tooltip: root.t("settings.order.up")
          enabled: viewLine.isShown && viewLine.position > 0
          onActivated: root.change(orderRow.key, Model.moveShown(orderRow.shown, viewLine.modelData, -1))
        }

        MoveButton {
          glyph: String.fromCodePoint(0xF0045) // arrow-down
          tooltip: root.t("settings.order.down")
          enabled: viewLine.isShown && viewLine.position < orderRow.shown.length - 1
          onActivated: root.change(orderRow.key, Model.moveShown(orderRow.shown, viewLine.modelData, 1))
        }
      }
    }
  }

  // A small square button that is also a Tab stop (Space or Enter).
  component MoveButton: Rectangle {
    id: moveButton
    signal activated()
    property string glyph: ""
    property string tooltip: ""
    readonly property bool hot: moveMouse.containsMouse || activeFocus
    implicitWidth: Style.space(28)
    implicitHeight: implicitWidth
    radius: Style.cornerRadius
    opacity: enabled ? 1 : 0.3
    activeFocusOnTab: enabled
    color: root.ui.alpha(root.ui.foreground, hot ? 0.12 : 0.05)
    border.width: activeFocus ? 2 : 0
    border.color: root.ui.accent

    Text {
      anchors.centerIn: parent
      textFormat: Text.PlainText
      text: moveButton.glyph
      color: moveButton.hot ? root.ui.accent : root.ui.foreground
      font.family: root.ui.fontFamily
      font.pixelSize: Style.font.bodySmall
    }

    Keys.onPressed: function(event) {
      if (event.key === Qt.Key_Space || event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
        if (moveButton.enabled) moveButton.activated()
        event.accepted = true
      }
    }

    MouseArea {
      id: moveMouse
      anchors.fill: parent
      hoverEnabled: true
      cursorShape: moveButton.enabled ? Qt.PointingHandCursor : Qt.ArrowCursor
      onClicked: if (moveButton.enabled) moveButton.activated()
    }

    PanelToolTip {
      visible: root.ui.pointerActive && moveMouse.containsMouse
      text: moveButton.tooltip
    }
  }

  component NumberRow: RowLayout {
    id: numberRow
    property string key: ""
    readonly property bool editing: number.field.activeFocus

    width: column.width
    spacing: Style.space(12)
    Component.onCompleted: root.fields = root.fields.concat([numberRow])

    Caption { key: numberRow.key }

    Control {
      NumberField {
        id: number
        anchors.right: parent.right
        fieldWidth: root.controlWidth
        foreground: root.ui.foreground
        fontFamily: root.ui.fontFamily
        from: Model.SETTINGS[numberRow.key].min
        to: Model.SETTINGS[numberRow.key].max
        value: Number(root.settings[numberRow.key]) || 0
        onModified: function(value) { root.change(numberRow.key, value) }
      }
    }
  }

  component ToggleRow: RowLayout {
    id: toggleRow
    property string key: ""

    width: column.width
    spacing: Style.space(12)

    Caption { key: toggleRow.key }

    Control {
      // A Tab stop: Space or Enter flips it.
      ToggleSwitch {
        anchors.right: parent.right
        activeFocusOnTab: true
        cursorRing: activeFocus
        hasCursor: activeFocus
        checked: root.settings[toggleRow.key] === true
        foreground: root.ui.foreground
        onToggled: root.change(toggleRow.key, root.settings[toggleRow.key] !== true)
        Keys.onPressed: function(event) {
          if (event.key === Qt.Key_Space || event.key === Qt.Key_Return || event.key === Qt.Key_Enter) {
            toggled()
            event.accepted = true
          }
        }
      }
    }
  }

  component ChoiceRow: RowLayout {
    id: choiceRow
    property string key: ""
    property var choices: []
    // Where the choices' labels live in the catalog.
    property string labelPrefix: "option."

    width: column.width
    spacing: Style.space(12)

    Caption { key: choiceRow.key }

    // A Tab stop: h/l or Left/Right walk the choices, Space or Enter picks.
    ButtonGroup {
      Layout.alignment: Qt.AlignTop
      focusable: true
      foreground: root.ui.foreground
      fontFamily: root.ui.fontFamily
      fontSize: Style.font.caption
      options: choiceRow.choices.map(function(choice) { return { value: choice, label: root.t(choiceRow.labelPrefix + choice) } })
      value: String(root.settings[choiceRow.key] || "")
      onChanged: function(value) { root.change(choiceRow.key, value) }
    }
  }

  component DropdownRow: RowLayout {
    id: dropdownRow
    property string key: ""
    property var choices: []
    readonly property bool editing: dropdown.popupOpen

    width: column.width
    spacing: Style.space(12)
    Component.onCompleted: root.fields = root.fields.concat([dropdownRow])

    Caption { key: dropdownRow.key }

    Dropdown {
      id: dropdown
      Layout.alignment: Qt.AlignTop
      Layout.preferredWidth: root.controlWidth
      showLabel: false
      fontFamily: root.ui.fontFamily
      options: dropdownRow.choices.map(function(choice) { return { value: choice, label: root.t("option." + choice) } })
      value: String(root.settings[dropdownRow.key] || "")
      onChanged: function(value) { root.change(dropdownRow.key, value) }
    }
  }
}
