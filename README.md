# PicoProgrammer

A tiny block-based web app for creating beginner-friendly CircuitPython programs for a Raspberry Pi Pico.

## Get started

1. Install CircuitPython on your Raspberry Pi Pico.
2. Serve this folder from `localhost` or a site with HTTPS. For example, with Python installed, run `python -m http.server 8000` from this folder and open <http://localhost:8000>.
3. Open the app in standalone Chrome or Edge, click **Select CIRCUITPY**, and choose the root of the Pico's CIRCUITPY drive.
4. Drag blocks from the toolbox into the workspace, then click **Save code.py**. The app writes the generated program to CIRCUITPY; CircuitPython reloads it automatically.
5. To view output or send input lines, close other serial monitors, click **Connect serial**, and expand **Debugger console**. Use **Send Ctrl+C** to send the interrupt character or **Send Ctrl+D** to send the control-D character.

The app uses the File System Access API to write `code.py` and Web Serial for the debugger. Both require a supported Chromium browser and a secure context (`localhost` or HTTPS). The app loads Blockly from a CDN, so the browser also needs internet access.

## Blocks

- **Pico:** onboard LED, waits, and repeat loops.
- **Digital I/O:** set GPIO 0-22 or 26-28 high/low, and branch on a digital input with an optional pull-up or pull-down.
- **PWM:** set a GPIO's frequency and duty cycle (0-100%).
- **ADC:** read GPIO 26-28 as a 16-bit value or branch when it exceeds a threshold.
- **Serial:** print text or values to the debugger, write without a newline, or wait for a line sent from the debugger.
- **HID:** press/release keyboard keys (including modifiers for combinations), move/press/release/click mouse buttons, or send media controls. Pair press and release blocks to avoid leaving a key or button held. Install `adafruit_hid` from the Adafruit CircuitPython Library Bundle into `CIRCUITPY/lib` before using these blocks.

Use only 3.3 V signals with Pico GPIO and ADC pins; never connect a 5 V signal.
Joystick HID requires a custom USB report descriptor and is not included in the standard block set.
Stock CircuitPython for the Raspberry Pi Pico does not expose the BOOTSEL button as a `board` pin, so it cannot be read as a normal input block.

If the Pico is missing from the browser's port picker, make sure no other app is using its serial port and reconnect the Pico over USB. On Windows it may appear as **USB Serial Device (COMx)**.

## Safety and compatibility

The Pico must already be running CircuitPython. Saving a program replaces `code.py` on the selected CIRCUITPY drive, and CircuitPython reloads the file. Back up any existing `code.py` before using the programmer.
