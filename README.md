# PicoProgrammer

A tiny block-based web app for creating beginner-friendly MicroPython programs for a Raspberry Pi Pico.

## Get started

1. Install MicroPython on your Raspberry Pi Pico.
2. Serve this folder from `localhost` or a site with HTTPS. For example, with Python installed, run `python -m http.server 8000` from this folder and open <http://localhost:8000>.
3. Open the app in standalone Chrome or Edge (not a VS Code preview), close Thonny or other serial monitors, click **Connect Pico**, and select the Pico's USB serial port.
4. Drag blocks from the **Pico** toolbox on the left into the workspace, then click **Send to Pico**. The app writes `main.py` to the Pico and restarts it.
5. Expand **Debugger console** to view serial output and send lines to programs that read input.

Web Serial requires a supported Chromium browser and a secure context (`localhost` or HTTPS). The app loads Blockly from a CDN, so the browser also needs internet access.
The debugger console uses the same USB serial connection as the uploader and monitors it at 115200 baud.

## Blocks

- **Pico:** onboard LED, waits, and repeat loops.
- **Digital I/O:** set GPIO 0-22 or 26-28 high/low, and branch on a digital input with an optional pull-up or pull-down.
- **PWM:** set a GPIO's frequency and duty cycle (0-100%).
- **ADC:** read GPIO 26-28 as a 16-bit value or branch when it exceeds a threshold.
- **Serial:** print text or values to the debugger, write without a newline, or wait for a line sent from the debugger.

Use only 3.3 V signals with Pico GPIO and ADC pins; never connect a 5 V signal.
The current MicroPython firmware does not expose USB HID, so HID blocks are not available in this programmer.

If the Pico is missing from the browser's port picker, make sure no other app is using its serial port and reconnect the Pico over USB. On Windows it may appear as **USB Serial Device (COMx)**.

## Safety and compatibility

The Pico must already be running MicroPython. Sending a program replaces the Pico's existing `main.py` and soft-restarts the device; save any existing program before uploading. The uploaded program starts running immediately. Sending an update interrupts the running program, replaces `main.py`, and restarts it again.
