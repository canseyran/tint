<div align="center">

<img src="docs/images/logo.svg" width="112" alt="Tint logo">

<h1>Tint</h1>

<p><strong>Paste a color, see it, nudge it, copy it back.</strong></p>

<p>A color viewer and editor for the <a href="https://omarchy.org">Omarchy</a> desktop that opens on the color<br>
in your clipboard, whatever the notation, and copies it back in exactly that notation.</p>

<p>
  <a href="https://github.com/canseyran/tint/actions/workflows/tests.yml"><img alt="Tests" src="https://github.com/canseyran/tint/actions/workflows/tests.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
  <img alt="Omarchy 4.5+" src="https://img.shields.io/badge/Omarchy-4.5%2B-78824b">
  <img alt="Local only" src="https://img.shields.io/badge/data-local%20only-2ea44f">
  <img alt="No dependencies" src="https://img.shields.io/badge/dependencies-none-lightgrey">
</p>

<p>
  <a href="#install">Install</a> ·
  <a href="#features">Features</a> ·
  <a href="#notations">Notations</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#settings">Settings</a> ·
  <a href="#faq">FAQ</a>
</p>

<img src="docs/images/window.png" width="720" alt="The Tint window: #3b82f6 made one step darker to #2b72e5, shown as before and after halves of the swatch, with the Photoshop-style picker on the right, the Copy as list under the swatch and recent colors along the edge">

</div>

## Why Tint?

Colors in a desktop setup come in a dozen notations. A theme file says
`rgba(1e1e2eff)`, a QML file says `#ff1e1e2e`, a stylesheet says
`oklch(62% 0.19 259)`, a shader says `vec4(0.23, 0.51, 0.96, 1.0)`. Looking at
one, or making it a little lighter, usually means pasting it into a website,
converting it twice and fixing up the format by hand.

Tint removes those steps:

- **It opens on what you copied.** Summon it and the color in your clipboard is
  already there. No paste, no format to choose.
- **It speaks your notation back.** Edit the color and press Enter: it's copied
  in exactly the notation, syntax and precision it came in. `rgb(59 130 246)`
  stays `rgb(… … …)`, `#AARRGGBB` stays Qt-ordered.
- **Nudges are perceptual.** Lighter, darker and more saturated work in OKLCH,
  so the hue doesn't drift the way it does in HSL.
- **It sits beside your editor.** Tint is an ordinary app window. While it's
  open, every color you copy elsewhere loads into it.

Everything stays on your machine, and nothing of Tint runs while it's closed.

## Features

### Copy in, nudge, copy out

Copy a color in your editor and it appears in Tint. Make it lighter with
<kbd>+</kbd>, take some saturation out with <kbd>_</kbd>, press
<kbd>Enter</kbd>, and paste it back: same notation, new value. Every step has a
key, and every button does the same with the mouse.

<img src="docs/images/tour.gif" width="720" alt="Tint used by keyboard only: typing rgba(1e1e2eff), Hyprland's notation; + twice for lighter; o for the OKLCH view, Tab and l for more chroma, Tab and Shift+l to turn the hue; c, j and Enter to copy it as oklch(); c and Enter to copy it as rgba(432b5eff), still in Hyprland's notation; ? for the list of keys. Each key press is captioned under the window">

### A picker and sliders for every model

- **Picker:** a Photoshop-style saturation/brightness square with hue and alpha
  sliders, and saturation and brightness as numbers.
- **OKLCH, RGB, HSL and HWB** slider views, each with its own letter
  (<kbd>o</kbd>, <kbd>r</kbd>, <kbd>s</kbd>, <kbd>w</kbd>).
- **Mix:** blend with a second color in OKLab at any ratio, and apply the result.
- **Before and after:** the swatch shows the original next to the edit, and a
  checkerboard behind translucent colors.
- **Wide gamut aware:** colors outside sRGB are flagged, with the value sRGB
  notations will clip to.

### Copy as anything

The **Copy as** list under the swatch shows the color in every notation you've
switched on. Click a row, or press <kbd>c</kbd>, move with <kbd>j</kbd> /
<kbd>k</kbd> and press <kbd>Enter</kbd>. Which notations are listed, and in
what order, is up to you. The name row appears only while the color has a CSS
name.

<img src="docs/images/copy-as.png" width="420" alt="The Copy as list: hex, rgb, hsl, oklch, display-p3, hwb, oklab, lch and lab values for #2b72e5, with the oklch row selected">

### All the details

- **Lenient input:** a whole CSS declaration (`--accent: oklch(…);`), a Tailwind
  value (`bg-[#1e1e2e]`), quotes, uppercase and stray whitespace are all fine.
- **Ambiguous hex handled:** 8-digit hex is read as CSS `#RRGGBBAA` by default;
  <kbd>a</kbd> flips it to Qt's `#AARRGGBB` for one color, or make Qt the default.
- **Recent colors** along the edge of the window, stepped with
  <kbd>PgUp</kbd> / <kbd>PgDn</kbd>.
- **Undo and redo** for every edit, and <kbd>Backspace</kbd> goes back to the original.
- **Type a value:** start typing a number on any control, or press <kbd>e</kbd>,
  then <kbd>Enter</kbd>.
- **Keyboard first, mouse alike:** every section has a letter shown on its tab,
  every button's tooltip names its key, and <kbd>?</kbd> lists them all.
- **Follows your Omarchy theme**, and is built from the same parts as Omarchy's own panels.
- **Costs nothing when closed:** no bar icon, no background service. The window
  and its clipboard watcher are unloaded when you close it.

## Install

Requires Omarchy 4.5 or newer. There are no other dependencies: everything it
uses (Quickshell, Qt's SQLite storage, `wl-clipboard` and
`omarchy-notification-send`) ships with Omarchy.

```bash
omarchy plugin add https://github.com/canseyran/tint --enable
```

There's nothing to build and nothing else to install.

### Key binding

Plugins can't register keys themselves, so add this to
`~/.config/hypr/bindings.lua` (it's free in Omarchy's defaults):

```lua
o.bind("SUPER + ALT + C", "Tint", "omarchy-shell shell summon canseyran.tint '{}'")
```

| Open | Key | Command |
|---|---|---|
| Tint, on the color in the clipboard | <kbd>Super</kbd> <kbd>Alt</kbd> <kbd>C</kbd> | `omarchy-shell shell summon canseyran.tint '{}'` |
| Tint, on a given color | | `omarchy-shell shell summon canseyran.tint '{"color":"#ff8800"}'` |
| Close | <kbd>Ctrl</kbd> <kbd>W</kbd>, or the window manager's close key | `omarchy-shell shell hide canseyran.tint` |

Summoning Tint while it's open focuses the existing window, and loads the
payload color if there is one. Omarchy's own <kbd>Super</kbd> <kbd>Print</kbd>
color picker stays as it is: pick a pixel with it, and Tint, if open, loads the
result.

<details>
<summary>Why the binding uses the plain command</summary>

The `{ ipc = ... }` shorthand splits its target at the first dot, which breaks
on `canseyran.tint`. The plain `omarchy-shell shell summon` command works
everywhere and can carry a payload.

</details>

### Uninstall

```bash
omarchy plugin remove canseyran.tint
```

If you added the key binding, delete it from `~/.config/hypr/bindings.lua`.
Recent colors and settings are kept, so a reinstall picks them up again. To
delete them too:

```bash
rm ~/.local/share/quickshell/QML/OfflineStorage/Databases/8766bd7ac166638c11862cc2ad4caf29.*
```

## Notations

Every notation round-trips: Tint reads it, and writes the edited color back in
the same notation, syntax style (commas or spaces), case and precision.

| Family | Notations |
|---|---|
| Hex | `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, bare `rrggbb` |
| CSS | `rgb()` / `rgba()`, `hsl()` / `hsla()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`, `color(srgb …)`, `color(display-p3 …)`, `color(srgb-linear …)`, `color(xyz …)`, comma and space syntax, percentages, `none` |
| Named | All CSS named colors and `transparent` |
| Qt / QML | `#AARRGGBB` (alpha first), `Qt.rgba(r, g, b, a)` |
| Hyprland | `rgba(rrggbbaa)`, `rgb(rrggbb)`, `0xAARRGGBB` |
| Code | `0xRRGGBB` / `0xAARRGGBB`, GLSL `vec3()` / `vec4()`, float tuples `(0.23, 0.51, 0.96)`, 0–255 tuples `59, 130, 246` |

A named color stays a name while it matches one; once an edit moves it off,
Tint copies it in the default output format (hex unless you change it).

## Keyboard shortcuts

Press <kbd>?</kbd> in the window for this list.

| Key | Action |
|---|---|
| <kbd>p</kbd> <kbd>o</kbd> <kbd>s</kbd> <kbd>r</kbd> <kbd>w</kbd> <kbd>m</kbd> | Picker, OKLCH, HSL, RGB, HWB, Mix (each tab shows its key) |
| <kbd>c</kbd> | Copy as: the notation list (<kbd>c</kbd> or <kbd>Esc</kbd> to leave) |
| <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> | Next / previous control of the section |
| <kbd>h</kbd> <kbd>l</kbd>, <kbd>←</kbd> <kbd>→</kbd> | Less / more (on the picker's square: saturation) |
| <kbd>j</kbd> <kbd>k</kbd>, <kbd>↓</kbd> <kbd>↑</kbd> | Less / more (on the picker's square: brightness) |
| <kbd>Shift</kbd> / <kbd>Alt</kbd> with a movement key | Ten units / a tenth of a unit at a time |
| <kbd>0</kbd>–<kbd>9</kbd>, <kbd>e</kbd> | Type the control's value, <kbd>Enter</kbd> to apply |
| <kbd>[</kbd> <kbd>]</kbd> | Less / more opacity, anywhere |
| <kbd>+</kbd> <kbd>-</kbd> | Lighter / darker (OKLCH) |
| <kbd>*</kbd> <kbd>_</kbd> | More / less saturated (OKLCH chroma) |
| <kbd>x</kbd> <kbd>n</kbd> | Complement, invert |
| <kbd>Backspace</kbd> | Back to the original color |
| <kbd>Space</kbd> | In Mix: apply the blend |
| <kbd>Enter</kbd> | Copy in the notation the color came in (in Copy as: the selected notation) |
| <kbd>/</kbd> | Type or paste a color in the line at the top |
| <kbd>Ctrl</kbd>+<kbd>V</kbd> | Load the color in the clipboard |
| <kbd>a</kbd> | Read 8-digit hex as Qt ARGB or CSS RGBA |
| <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> | Undo / redo |
| <kbd>PgUp</kbd> / <kbd>PgDn</kbd> | Older / newer recent color |
| <kbd>,</kbd> | Settings |
| <kbd>Esc</kbd> | Step back: leave a field, Copy as, the keys or the settings |
| <kbd>Ctrl</kbd>+<kbd>W</kbd>, <kbd>Ctrl</kbd>+<kbd>Q</kbd> | Close Tint |

Tint is an app window, so <kbd>Esc</kbd> only steps back and never closes it.
In settings, <kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd> walk the controls
from top to bottom, and <kbd>Space</kbd> or <kbd>Enter</kbd> flips a switch or
presses a button.

## Settings

Open the window and press <kbd>,</kbd> (or click the gear).

<details>
<summary>All settings and their defaults</summary>

<br>

<img src="docs/images/settings.png" width="520" alt="The settings view inside the Tint window">

| Setting | Default |
|---|---|
| Views (which tabs are shown, and in what order) | Picker, OKLCH, RGB, HSL, Mix (HWB off) |
| First view | Picker |
| Copy as (which notations are listed, and in what order) | hex, rgb, hsl, oklch, display-p3, name, hwb, oklab, lch, lab (Qt, Hyprland, integer, GLSL and tuple notations off) |
| Default output format (for named colors once edited) | hex |
| Read 8-digit hex as Qt ARGB | off |
| Follow the clipboard while open | on |
| Recent colors to keep | 50 |
| Lighter / Darker step | 5% |
| Saturation step | 0.020 chroma |
| Notify on copy | off |

</details>

## Your data

Recent colors and settings are stored locally in SQLite through Qt's
LocalStorage, in the shell's offline storage folder:

```
~/.local/share/quickshell/QML/OfflineStorage/Databases/8766bd7ac166638c11862cc2ad4caf29.sqlite
```

The file name is the MD5 of the database name `canseyran.tint`. Tint makes no
network requests.

## FAQ

**Can Tint pick a color from the screen?**
Use Omarchy's own picker (<kbd>Super</kbd> <kbd>Print</kbd>): it copies the
pixel, and Tint, if open, loads it straight away. A built-in pick was tried and
removed, because `hyprpicker` freezes the whole screen, which doesn't work for
a window that sits beside your others.

**Why a window and not a bar panel?**
You keep Tint open next to the file you're editing, copy colors back and forth,
and close it when you're done. An ordinary window can be tiled, floated or moved
to another workspace like any app, and costs nothing once closed.

**Why does Enter copy `#ff1e1e2e` when I pasted a CSS color?**
8-digit hex is ambiguous. If Tint read your color in the other order, press
<kbd>a</kbd> to flip it, or switch the default in settings.

**Which languages are supported?**
English. Interface strings live in `i18n/en.json`, so another language is one
more catalog file next to it.

**Which Omarchy versions does it support?**
It's tested on Omarchy 4.5 (plugin `schemaVersion: 1`). The plugin API may
change between releases; `omarchy plugin validate .` checks a copy against your
version.

## Development

```bash
node --test tests/*.test.js   # or: bun test tests/
omarchy plugin validate .
```

| File | Role |
|---|---|
| `ColorMath.js` | Color spaces and conversions: sRGB, Display P3, linear, XYZ, Lab/LCH, OKLab/OKLCH, HSL, HWB, HSV, gamut mapping, mixing (pure JavaScript, unit-tested) |
| `Parser.js`, `Names.js` | Reads every supported notation, leniently (pure JavaScript, unit-tested) |
| `Format.js` | Writes a color back in any notation, keeping the input's style (pure JavaScript, unit-tested) |
| `Adjust.js` | Lighter, darker, saturate, complement and invert in OKLCH (pure JavaScript, unit-tested) |
| `Model.js` | Settings, views and their controls, steps, history, undo and summon payloads (pure JavaScript, unit-tested) |
| `Store.js` | SQLite storage and migrations |
| `State.qml` | Owns the current color, history, undo stack and settings |
| `TintPanel.qml` | The window, the keyboard and the clipboard |
| `InputBar.qml`, `Preview.qml`, `Controls.qml`, `ActionBar.qml`, `Formats.qml`, `SettingsView.qml`, `Help.qml` | The UI, which only binds to the state |

`Model.SETTINGS` is the single list of settings; `tests/manifest.test.js` checks
that `manifest.json` and the strings in `i18n/en.json` agree with it.

GitHub Actions runs the tests on Node 22 and 26 and checks `manifest.json` on
every push and pull request. Issues and pull requests are welcome; please also
run `omarchy plugin validate .` locally before opening one.

## How it was made

Tint was designed and directed by me, and most of its code was written together
with [Claude Code](https://claude.com/claude-code), Anthropic's AI coding
assistant. Every feature was tried out on a real Omarchy desktop, and the color
math, the parser and the formatter are covered by unit tests that run on every
change. If something doesn't work the way you expect, please
[open an issue](https://github.com/canseyran/tint/issues).

## License

[MIT](LICENSE) © canseyran

Icons are from [Material Design Icons](https://pictogrammers.com/library/mdi/),
via the Nerd Font that Omarchy ships.
