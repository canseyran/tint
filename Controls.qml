import QtQuick
import QtQuick.Layouts
import qs.Commons
import qs.Commons as Commons
import qs.Ui
import "ColorMath.js" as ColorMath
import "Model.js" as Model

// The right side of the window: one row of tabs and the view it shows.
//   Picker   a saturation/brightness square with hue and alpha sliders, as
//            in Photoshop (F-4.2)
//   OKLCH, HSL, RGB, HWB   three channels and alpha (F-4.1)
//   Mix      blend with a second color (F-4.6)
//
// The keyboard focus (which control h/j/k/l act on) lives in TintPanel:
// Tab walks every control of every view. The focused control has an accent
// ring. Every slider takes a typed value: start typing a number on it, or
// press e (F-4.3).
Item {
  id: root

  property QtObject state: null
  property QtObject ui: null
  property Item panel: null

  // True while a value field has the keyboard, so the window's keys stand down.
  property bool valueEditing: false
  readonly property bool editing: valueEditing || withField.activeFocus || saturationField.editing || brightnessField.editing

  readonly property string view: panel ? panel.shownView : "picker"
  // The focused stop in the shown view, or -1.
  readonly property int stop: panel && panel.focusView === view && !panel.formatsFocused ? panel.focusIndex : -1
  // The tabs shown, in the order of the Views setting.
  readonly property var tabs: state ? Model.shownViews(state.settings) : []

  function t(key) { return ui ? ui.t(key) : key }

  function keyOf(view) {
    var index = Model.viewIndex(view)
    return index === -1 ? "" : Model.VIEWS[index].key
  }

  function focusStop(index) { if (panel) panel.focusControl(root.view, index) }

  // e, or a digit, on the focused control: edit its value. `text` starts
  // the field with what was typed.
  function beginEdit(text) {
    if (root.view === "mix") {
      if (root.stop === 0) { withField.forceActiveFocus(); withField.selectAll() }
      return
    }
    // On the picker: the square and S type the saturation, V the brightness.
    if (root.view === "picker" && (root.stop === 0 || root.stop === 3)) { saturationField.begin(text); return }
    if (root.view === "picker" && root.stop === 4) { brightnessField.begin(text); return }
    var slider = root.view === "picker"
      ? (root.stop === 1 ? hueSlider : root.stop === 2 ? pickerAlpha : null)
      : (root.stop >= 0 ? sliderRepeater.itemAt(root.stop) : null)
    if (slider) slider.beginEdit(text)
  }

  ColumnLayout {
    anchors.fill: parent
    spacing: Style.space(12)

    // One level of tabs, each opened with its letter.
    RowLayout {
      Layout.fillWidth: true
      spacing: Style.space(8)

      Row {
        id: tabRow
        Layout.fillWidth: true
        spacing: Style.space(4)

        Repeater {
          model: root.tabs

          Rectangle {
            id: tab
            required property string modelData
            readonly property bool current: root.view === modelData
            readonly property bool hot: tabMouse.containsMouse
            width: (tabRow.width - tabRow.spacing * (root.tabs.length - 1)) / root.tabs.length
            height: tabText.implicitHeight + Style.space(14)
            radius: Style.cornerRadius
            color: current ? root.ui.alpha(root.ui.accent, 0.16) : root.ui.alpha(root.ui.foreground, hot ? 0.09 : 0.04)

            Row {
              id: tabText
              anchors.centerIn: parent
              spacing: Style.space(6)

              Text {
                anchors.verticalCenter: parent.verticalCenter
                textFormat: Text.PlainText
                text: root.t("view." + tab.modelData)
                color: tab.current ? root.ui.accent : root.ui.foreground
                font.family: root.ui.fontFamily
                font.pixelSize: Style.font.bodySmall
                font.bold: tab.current
              }

              KeyCap {
                anchors.verticalCenter: parent.verticalCenter
                text: root.keyOf(tab.modelData)
                highlighted: tab.current
              }
            }

            MouseArea {
              id: tabMouse
              anchors.fill: parent
              hoverEnabled: true
              cursorShape: Qt.PointingHandCursor
              onClicked: if (root.panel) root.panel.focusControl(tab.modelData, 0)
            }

            PanelToolTip {
              visible: root.ui.pointerActive && tabMouse.containsMouse
              text: root.ui.withKey(root.t("view." + tab.modelData), root.keyOf(tab.modelData))
            }
          }
        }
      }

    }

    // ------------------------------------------------------------- picker
    ColumnLayout {
      Layout.fillWidth: true
      Layout.fillHeight: true
      visible: root.view === "picker"
      spacing: Style.space(12)

      FocusRing {
        id: squareRing
        Layout.fillWidth: true
        Layout.fillHeight: true
        Layout.minimumHeight: Style.space(120)
        // Never taller than wide.
        Layout.maximumHeight: width
        focused: root.stop === 0

        Item {
          id: square
          anchors.fill: parent
          anchors.margins: Style.space(3)
          readonly property var hsv: root.state ? root.state.channels("hsv") : [0, 0, 0]

          // White to the pure hue across, then transparent to black down:
          // the classic saturation/brightness square.
          Rectangle {
            anchors.fill: parent
            gradient: Gradient {
              orientation: Gradient.Horizontal
              GradientStop { position: 0; color: "#ffffff" }
              GradientStop { position: 1; color: root.state ? ColorMath.qmlHex(ColorMath.make("hsv", [square.hsv[0], 100, 100], 1), false) : "red" }
            }
          }

          Rectangle {
            anchors.fill: parent
            gradient: Gradient {
              GradientStop { position: 0; color: "#00000000" }
              GradientStop { position: 1; color: "#ff000000" }
            }
          }

          Rectangle {
            x: square.hsv[1] / 100 * square.width - width / 2
            y: (1 - square.hsv[2] / 100) * square.height - height / 2
            width: Style.space(14)
            height: width
            radius: width / 2
            color: "transparent"
            border.width: 2
            border.color: "#ffffff"

            Rectangle {
              anchors.fill: parent
              anchors.margins: 2
              radius: width / 2
              color: "transparent"
              border.width: 1
              border.color: "#000000"
            }
          }

          MouseArea {
            id: squareMouse
            anchors.fill: parent
            hoverEnabled: true
            cursorShape: Qt.CrossCursor
            function apply(mouse) {
              root.state.setSquare(Math.max(0, Math.min(1, mouse.x / square.width)) * 100,
                (1 - Math.max(0, Math.min(1, mouse.y / square.height))) * 100, "square-drag")
            }
            onPressed: function(mouse) { root.focusStop(0); apply(mouse) }
            onPositionChanged: function(mouse) { if (pressed) apply(mouse) }
          }

          PanelToolTip {
            visible: root.ui.pointerActive && squareMouse.containsMouse && !squareMouse.pressed
            text: root.ui.withKey(root.t("picker.square"), root.t("key.adjust"))
          }
        }
      }

      ChannelSlider {
        id: hueSlider
        Layout.fillWidth: true
        group: "hsv"
        channel: 0
        stopIndex: 1
      }

      ChannelSlider {
        id: pickerAlpha
        Layout.fillWidth: true
        group: "hsv"
        channel: 3
        stopIndex: 2
      }

      // Saturation and brightness as numbers, under the sliders: each its
      // own control (Tab), typed or nudged with h/l.
      RowLayout {
        Layout.fillWidth: true
        spacing: Style.space(8)

        NumberBox { id: saturationField; label: "S"; channel: 1; stopIndex: 3 }
        NumberBox { id: brightnessField; label: "V"; channel: 2; stopIndex: 4 }
        Item { Layout.fillWidth: true }
      }

      Item { Layout.fillHeight: true; Layout.preferredHeight: 0 }
    }

    // ------------------------------------------------------- slider views
    ColumnLayout {
      Layout.fillWidth: true
      Layout.fillHeight: true
      visible: root.view === "oklch" || root.view === "hsl" || root.view === "rgb" || root.view === "hwb"
      spacing: Style.space(14)

      Repeater {
        id: sliderRepeater
        model: 4

        ChannelSlider {
          required property int index
          Layout.fillWidth: true
          group: Model.GROUPS[root.view] ? root.view : "oklch"
          channel: index
          stopIndex: index
        }
      }

      Item { Layout.fillHeight: true }
    }

    // ---------------------------------------------------------------- mix
    ColumnLayout {
      Layout.fillWidth: true
      Layout.fillHeight: true
      visible: root.view === "mix"
      spacing: Style.space(12)

      FocusRing {
        Layout.fillWidth: true
        Layout.preferredHeight: withRow.implicitHeight + Style.space(10)
        focused: root.stop === 0

        RowLayout {
          id: withRow
          anchors.fill: parent
          anchors.margins: Style.space(5)
          spacing: Style.space(8)

          Text {
            textFormat: Text.PlainText
            text: root.t("mix.with")
            color: root.ui.dim
            font.family: root.ui.fontFamily
            font.pixelSize: Style.font.caption
          }

          Rectangle {
            Layout.preferredWidth: Style.space(28)
            Layout.preferredHeight: Style.space(28)
            color: root.state ? root.state.qmlColorOf(root.state.mixWith) : "white"
            border.width: 1
            border.color: root.ui.alpha(root.ui.foreground, 0.25)
          }

          TextField {
            id: withField
            Layout.fillWidth: true
            foreground: root.ui.foreground
            placeholderText: "#ffffff"
            // Filled from the state only while not being typed in: a binding
            // would rewrite the text under the cursor on every key.
            function refresh() { if (!activeFocus && root.state) text = root.state.swatchText(root.state.mixWith) }
            Component.onCompleted: refresh()
            onActiveFocusChanged: {
              if (activeFocus) root.focusStop(0)
              else { foreground = root.ui.foreground; refresh() }
            }
            onTextEdited: foreground = root.state.setMixWith(text) ? root.ui.foreground : root.ui.urgent
            onAccepted: if (root.panel) root.panel.focusKeys()
            Keys.onEscapePressed: function(event) { if (root.panel) root.panel.focusKeys(); event.accepted = true }
          }
        }
      }

      FocusRing {
        Layout.preferredWidth: spaceGroup.implicitWidth + Style.space(10)
        Layout.preferredHeight: spaceGroup.implicitHeight + Style.space(10)
        focused: root.stop === 1

        ButtonGroup {
          id: spaceGroup
          anchors.centerIn: parent
          focusable: false
          foreground: root.ui.foreground
          fontFamily: root.ui.fontFamily
          fontSize: Style.font.caption
          options: [{ value: "oklab", label: "OKLab" }, { value: "srgb", label: "sRGB" }]
          value: root.state ? root.state.mixSpace : "oklab"
          onChanged: function(value) { root.state.mixSpace = value; root.focusStop(1) }
        }
      }

      // The blend from the color (left) to the second color (right).
      FocusRing {
        Layout.fillWidth: true
        Layout.preferredHeight: Style.space(60)
        focused: root.stop === 2

        Item {
          id: strip
          anchors.fill: parent
          anchors.margins: Style.space(3)

          Row {
            anchors.fill: parent

            Repeater {
              model: 21

              Rectangle {
                required property int index
                width: strip.width / 21
                height: strip.height
                color: root.state ? ColorMath.qmlHex(ColorMath.mix(root.state.current, root.state.mixWith, index / 20, root.state.mixSpace), true) : "black"
              }
            }
          }

          Rectangle {
            x: (root.state ? root.state.mixRatio : 0.5) * (strip.width - width)
            y: -3
            width: Style.space(6)
            height: strip.height + 6
            color: "transparent"
            border.width: 2
            border.color: root.ui.foreground
          }

          MouseArea {
            anchors.fill: parent
            cursorShape: Qt.PointingHandCursor
            function apply(mouse) { root.state.mixRatio = Math.max(0, Math.min(1, mouse.x / strip.width)) }
            onPressed: function(mouse) { root.focusStop(2); apply(mouse) }
            onPositionChanged: function(mouse) { if (pressed) apply(mouse) }
          }
        }
      }

      RowLayout {
        Layout.fillWidth: true
        spacing: Style.space(10)

        Rectangle {
          Layout.preferredWidth: Style.space(48)
          Layout.preferredHeight: Style.space(28)
          color: root.state ? ColorMath.qmlHex(root.state.mixResult, true) : "black"
          border.width: 1
          border.color: root.ui.alpha(root.ui.foreground, 0.25)
        }

        Text {
          textFormat: Text.PlainText
          Layout.fillWidth: true
          text: root.state ? root.t("mix.ratio").arg(Math.round(root.state.mixRatio * 100)) + "   " + root.state.swatchText(root.state.mixResult) : ""
          color: root.ui.foreground
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.bodySmall
          wrapMode: Text.WrapAtWordBoundaryOrAnywhere
        }

        Rectangle {
          readonly property bool hot: applyMouse.containsMouse
          implicitWidth: applyRow.implicitWidth + Style.space(14)
          implicitHeight: applyRow.implicitHeight + Style.space(8)
          radius: Style.cornerRadius
          color: root.ui.alpha(root.ui.accent, hot ? 0.3 : 0.16)

          Row {
            id: applyRow
            anchors.centerIn: parent
            spacing: Style.space(6)

            Text {
              anchors.verticalCenter: parent.verticalCenter
              textFormat: Text.PlainText
              text: root.t("mix.apply")
              color: root.ui.accent
              font.family: root.ui.fontFamily
              font.pixelSize: Style.font.caption
            }

            KeyCap { anchors.verticalCenter: parent.verticalCenter; text: root.t("key.space") }
          }

          MouseArea {
            id: applyMouse
            anchors.fill: parent
            hoverEnabled: true
            cursorShape: Qt.PointingHandCursor
            onClicked: { root.state.applyMix(); if (root.panel) root.panel.focusKeys() }
          }

          PanelToolTip {
            visible: root.ui.pointerActive && applyMouse.containsMouse
            text: root.ui.withKey(root.t("mix.apply"), root.t("key.space"))
          }
        }
      }

      Item { Layout.fillHeight: true }
    }
  }

  Connections {
    target: root.state
    function onMixWithChanged() { withField.refresh() }
    function onNotationChanged() { withField.refresh() }
  }

  // ----------------------------------------------------------------- data

  // Seven colors along one channel with the others as they are now (gamut
  // mapped, so the track shows what the screen can).
  function trackStops(group, channel) {
    var out = []
    if (!root.state) return out
    var values = root.state.channels(group)
    var spec = channel === 3 ? Model.ALPHA : Model.GROUPS[group][channel]
    for (var stop = 0; stop < 7; stop++) {
      var position = spec.min + (spec.max - spec.min) * stop / 6
      var color
      if (channel === 3) {
        color = ColorMath.clone(root.state.current)
        color.alpha = stop / 6
        out.push(ColorMath.qmlHex(color, true))
        continue
      }
      var sample = values.slice()
      sample[channel] = position
      // The picker's hue strip shows every hue at full strength.
      if (group === "hsv") sample = [position, 100, 100]
      if (group === "oklch") color = ColorMath.make("oklch", [sample[0] / 100, sample[1], sample[2]], 1)
      else if (group === "rgb") color = ColorMath.make("srgb", sample.map(function(part) { return part / 255 }), 1)
      else color = ColorMath.make(group, sample, 1)
      out.push(ColorMath.qmlHex(color, false))
    }
    return out
  }

  // ---------------------------------------------------------------- parts

  // The accent ring of the control the keyboard is on.
  component FocusRing: Rectangle {
    property bool focused: false
    color: "transparent"
    radius: Style.cornerRadius
    border.width: focused ? 2 : 1
    border.color: focused ? root.ui.accent : root.ui.alpha(root.ui.foreground, 0.12)
  }

  component KeyCap: Rectangle {
    property alias text: capText.text
    property bool highlighted: false
    width: capText.implicitWidth + Style.space(8)
    height: capText.implicitHeight + Style.space(2)
    radius: Math.min(Style.cornerRadius, height / 2)
    color: highlighted ? root.ui.alpha(root.ui.accent, 0.2) : root.ui.alpha(root.ui.foreground, 0.08)

    Text {
      id: capText
      anchors.centerIn: parent
      textFormat: Text.PlainText
      color: parent.highlighted ? root.ui.accent : root.ui.dim
      font.family: root.ui.fontFamily
      font.pixelSize: Style.font.caption
    }
  }

  // A picker channel as a number (saturation or brightness of "hsv"): its
  // own control, so h/l adjust it and typing a number replaces it.
  component NumberBox: RowLayout {
    id: box
    property string label: ""
    property int channel: 1
    property int stopIndex: 1
    readonly property bool focused: root.stop === stopIndex
    readonly property bool editing: input.activeFocus
    readonly property real value: root.state ? root.state.channels("hsv")[channel] : 0

    function begin(text) {
      input.forceActiveFocus()
      if (text) { input.text = text; input.cursorPosition = input.text.length }
      else input.selectAll()
    }

    function apply() {
      var number = parseFloat(String(input.text).replace(/[^0-9.+-]/g, ""))
      if (!isFinite(number) || !root.state) return
      var hsv = root.state.channels("hsv")
      hsv[box.channel] = Math.max(0, Math.min(100, number))
      root.state.setSquare(hsv[1], hsv[2], "typed")
    }

    spacing: Style.space(6)

    Text {
      textFormat: Text.PlainText
      text: box.label
      color: box.focused ? root.ui.accent : root.ui.dim
      font.family: root.ui.fontFamily
      font.pixelSize: Style.font.bodySmall
      font.bold: true
    }

    Rectangle {
      Layout.preferredWidth: Style.space(72)
      Layout.preferredHeight: input.implicitHeight + Style.space(8)
      radius: Style.cornerRadius
      color: input.activeFocus ? root.ui.alpha(root.ui.accent, 0.12) : root.ui.alpha(root.ui.foreground, 0.05)
      border.width: box.focused || input.activeFocus ? 2 : 0
      border.color: root.ui.accent

      MouseArea {
        anchors.fill: parent
        onClicked: box.begin("")
      }

      TextInput {
        id: input
        anchors.fill: parent
        anchors.leftMargin: Style.space(6)
        anchors.rightMargin: Style.space(6)
        verticalAlignment: TextInput.AlignVCenter
        horizontalAlignment: TextInput.AlignRight
        color: root.ui.foreground
        selectionColor: root.ui.alpha(root.ui.accent, 0.4)
        font.family: root.ui.fontFamily
        font.pixelSize: Style.font.bodySmall
        selectByMouse: true
        text: shown()
        function shown() { return String(Math.round(box.value * 10) / 10) + "%" }
        onActiveFocusChanged: {
          if (activeFocus) { root.focusStop(box.stopIndex); selectAll() }
          else text = Qt.binding(shown)
        }
        onAccepted: { box.apply(); if (root.panel) root.panel.focusKeys() }
        // Tab applies the value and moves on, as it does from any control.
        Keys.onTabPressed: function(event) { box.apply(); if (root.panel) { root.panel.focusKeys(); root.panel.nextControl(1) } event.accepted = true }
        Keys.onBacktabPressed: function(event) { box.apply(); if (root.panel) { root.panel.focusKeys(); root.panel.nextControl(-1) } event.accepted = true }
        Keys.onEscapePressed: function(event) { if (root.panel) root.panel.focusKeys(); event.accepted = true }
      }
    }
  }

  // One channel: label, gradient track with a knob, and the value, which
  // can be typed (F-4.3).
  component ChannelSlider: FocusRing {
    id: slider
    property string group: "oklch"
    property int channel: 0
    property int stopIndex: 0
    readonly property var spec: channel === 3 ? Model.ALPHA : Model.GROUPS[group][channel]
    readonly property real value: root.state ? root.state.value(group, channel) : 0
    readonly property real progress: Math.max(0, Math.min(1, (value - spec.min) / (spec.max - spec.min)))
    readonly property var stops: root.state ? root.trackStops(group, channel, root.state.current) : []

    function beginEdit(text) {
      valueInput.forceActiveFocus()
      if (text) { valueInput.text = text; valueInput.cursorPosition = valueInput.text.length }
      else valueInput.selectAll()
    }

    focused: root.stop === stopIndex
    implicitHeight: sliderRow.implicitHeight + Style.space(12)

    RowLayout {
      id: sliderRow
      anchors.fill: parent
      anchors.leftMargin: Style.space(10)
      anchors.rightMargin: Style.space(6)
      spacing: Style.space(12)

      Text {
        textFormat: Text.PlainText
        Layout.preferredWidth: Style.space(14)
        text: slider.spec.label
        color: slider.focused ? root.ui.accent : root.ui.dim
        font.family: root.ui.fontFamily
        font.pixelSize: Style.font.bodySmall
        font.bold: true
      }

      Item {
        id: track
        Layout.fillWidth: true
        Layout.preferredHeight: Style.space(30)

        Canvas {
          anchors.fill: parent
          visible: slider.channel === 3
          onWidthChanged: requestPaint()
          onPaint: {
            var context = getContext("2d")
            context.fillStyle = "#bfbfbf"
            context.fillRect(0, 0, width, height)
            context.fillStyle = "#ffffff"
            for (var row = 0; row * 8 < height; row++)
              for (var column = row % 2; column * 8 < width; column += 2) context.fillRect(column * 8, row * 8, 8, 8)
          }
        }

        Rectangle {
          anchors.fill: parent
          radius: Math.min(Style.cornerRadius, height / 2)
          border.width: 1
          border.color: root.ui.alpha(root.ui.foreground, 0.2)
          gradient: Gradient {
            orientation: Gradient.Horizontal
            GradientStop { position: 0 / 6; color: slider.stops[0] || "black" }
            GradientStop { position: 1 / 6; color: slider.stops[1] || "black" }
            GradientStop { position: 2 / 6; color: slider.stops[2] || "black" }
            GradientStop { position: 3 / 6; color: slider.stops[3] || "black" }
            GradientStop { position: 4 / 6; color: slider.stops[4] || "black" }
            GradientStop { position: 5 / 6; color: slider.stops[5] || "black" }
            GradientStop { position: 6 / 6; color: slider.stops[6] || "black" }
          }
        }

        Rectangle {
          x: slider.progress * (track.width - width)
          anchors.verticalCenter: parent.verticalCenter
          width: Style.space(8)
          height: track.height + Style.space(8)
          radius: Math.min(Style.cornerRadius, width / 2)
          color: "transparent"
          border.width: 2
          border.color: slider.focused ? root.ui.accent : root.ui.foreground

          Rectangle {
            anchors.fill: parent
            anchors.margins: 2
            radius: parent.radius
            color: "transparent"
            border.width: 1
            border.color: root.ui.background
          }
        }

        MouseArea {
          id: trackMouse
          anchors.fill: parent
          anchors.topMargin: -Style.space(4)
          anchors.bottomMargin: -Style.space(4)
          hoverEnabled: true
          cursorShape: Qt.PointingHandCursor
          function apply(mouse) {
            var ratio = Math.max(0, Math.min(1, mouse.x / track.width))
            root.state.setChannel(slider.group, slider.channel, slider.spec.min + ratio * (slider.spec.max - slider.spec.min), "drag-" + slider.group + slider.channel)
          }
          onPressed: function(mouse) { root.focusStop(slider.stopIndex); apply(mouse) }
          onPositionChanged: function(mouse) { if (pressed) apply(mouse) }
        }

        PanelToolTip {
          visible: root.ui.pointerActive && trackMouse.containsMouse && !trackMouse.pressed
          text: root.ui.withKey(root.t("channel." + slider.spec.label), root.t("key.adjust"))
        }
      }

      // The value, typed: Enter applies, Esc puts it back.
      Rectangle {
        Layout.preferredWidth: Style.space(80)
        Layout.preferredHeight: valueInput.implicitHeight + Style.space(8)
        radius: Style.cornerRadius
        color: valueInput.activeFocus ? root.ui.alpha(root.ui.accent, 0.12) : root.ui.alpha(root.ui.foreground, 0.05)
        border.width: valueInput.activeFocus ? 1 : 0
        border.color: root.ui.accent

        TextInput {
          id: valueInput
          anchors.fill: parent
          anchors.leftMargin: Style.space(6)
          anchors.rightMargin: Style.space(6)
          verticalAlignment: TextInput.AlignVCenter
          horizontalAlignment: TextInput.AlignRight
          color: root.ui.foreground
          selectionColor: root.ui.alpha(root.ui.accent, 0.4)
          font.family: root.ui.fontFamily
          font.pixelSize: Style.font.bodySmall
          selectByMouse: true
          text: shown()
          function shown() {
            var factor = Math.pow(10, slider.spec.decimals)
            return String(Math.round(slider.value * factor) / factor) + slider.spec.suffix
          }
          onActiveFocusChanged: {
            root.valueEditing = activeFocus
            if (activeFocus) root.focusStop(slider.stopIndex)
            else text = Qt.binding(shown)
          }
          onAccepted: {
            var number = parseFloat(String(text).replace(/[^0-9.+-]/g, ""))
            if (isFinite(number)) root.state.setChannel(slider.group, slider.channel, Math.max(slider.spec.min, Math.min(slider.spec.max, number)), "typed")
            if (root.panel) root.panel.focusKeys()
          }
          Keys.onEscapePressed: function(event) {
            if (root.panel) root.panel.focusKeys()
            event.accepted = true
          }
          Keys.onTabPressed: function(event) { accepted(); if (root.panel) root.panel.nextControl(1); event.accepted = true }
          Keys.onBacktabPressed: function(event) { accepted(); if (root.panel) root.panel.nextControl(-1); event.accepted = true }
        }
      }
    }
  }
}
