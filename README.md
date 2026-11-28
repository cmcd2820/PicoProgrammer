# PicoProgrammer

A tiny block-based web app for creating beginner-friendly MicroPython programs for a Raspberry Pi Pico.

## Get started

1. Install MicroPython on your Raspberry Pi Pico.
2. Serve this folder from `localhost` or a site with HTTPS. For example, with Python installed, run `python -m http.server 8000` from this folder and open <http://localhost:8000>.
3. Open the app in standalone Chrome or Edge (not a VS Code preview), close Thonny or other serial monitors, click **Connect Pico**, and select the Pico's USB serial port.
4. Drag blocks from the **Pico** toolbox on the left into the workspace, then click **Send to Pico**. The app writes `main.py` to the Pico and restarts it.

Web Serial requires a supported Chromium browser and a secure context (`localhost` or HTTPS). The app loads Blockly from a CDN, so the browser also needs internet access. This first version supports the onboard LED, delays, repeat loops, and serial print messages.

If the Pico is missing from the browser's port picker, make sure no other app is using its serial port and reconnect the Pico over USB. On Windows it may appear as **USB Serial Device (COMx)**.

## Safety and compatibility

The Pico must already be running MicroPython. Sending a program replaces the Pico's existing `main.py` and soft-restarts the device; save any existing program before uploading. The uploaded program starts running immediately. Sending an update interrupts the running program, replaces `main.py`, and restarts it again.
