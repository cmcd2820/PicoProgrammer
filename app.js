"use strict";

const appMessage = document.getElementById("app-message");
const connectButton = document.getElementById("connect-button");
const selectDriveButton = document.getElementById("select-drive-button");
const uploadButton = document.getElementById("upload-button");
const connectionStatus = document.getElementById("connection-status");
const statusDot = document.getElementById("status-dot");
const pythonPreview = document.getElementById("python-preview");
const clearButton = document.getElementById("clear-button");
const serialStatus = document.getElementById("serial-status");
const serialOutput = document.getElementById("serial-output");
const serialInputForm = document.getElementById("serial-input-form");
const serialInput = document.getElementById("serial-input");
const serialSendButton = document.getElementById("serial-send-button");
const clearSerialButton = document.getElementById("clear-serial-button");
const serialCtrlCButton = document.getElementById("serial-ctrl-c-button");
const serialCtrlDButton = document.getElementById("serial-ctrl-d-button");
const GPIO_PINS = Array.from({ length: 23 }, (_, pin) => pin).concat([26, 27, 28]);
const gpioOptions = () => GPIO_PINS.map((pin) => [String(pin), String(pin)]);
const HID_KEY_OPTIONS = [
  ["control", "CONTROL"],
  ["shift", "SHIFT"],
  ["alt", "ALT"],
  ["windows / command", "GUI"],
  ...Array.from({ length: 26 }, (_, index) => {
    const key = String.fromCharCode(65 + index);
    return [key, key];
  }),
  ["0", "ZERO"],
  ["1", "ONE"],
  ["2", "TWO"],
  ["3", "THREE"],
  ["4", "FOUR"],
  ["5", "FIVE"],
  ["6", "SIX"],
  ["7", "SEVEN"],
  ["8", "EIGHT"],
  ["9", "NINE"],
  ["enter", "ENTER"],
  ["escape", "ESCAPE"],
  ["tab", "TAB"],
  ["space", "SPACEBAR"],
  ["backspace", "BACKSPACE"],
  ["delete", "DELETE"],
  ["up arrow", "UP_ARROW"],
  ["down arrow", "DOWN_ARROW"],
  ["left arrow", "LEFT_ARROW"],
  ["right arrow", "RIGHT_ARROW"]
];
const MAX_SERIAL_OUTPUT_LENGTH = 20000;

function digitalInputName(pin, pull) {
  return `gpio_in_${pin}_${pull.toLowerCase()}`;
}

const picoGenerator = new Blockly.Generator("CircuitPython");
picoGenerator.ORDER_ATOMIC = 0;
picoGenerator.ORDER_NONE = 99;
picoGenerator.forBlock.pico_led = (block) =>
  `led.value = ${block.getFieldValue("STATE") === "ON" ? "True" : "False"}\n`;
picoGenerator.forBlock.pico_wait = (block) =>
  `time.sleep(${block.getFieldValue("SECONDS")})\n`;
picoGenerator.forBlock.pico_repeat = (block, generator) => {
  const count = block.getFieldValue("TIMES");
  const body = generator.statementToCode(block, "BODY") || generator.INDENT + "pass\n";
  const header = count === "forever" ? "while True:" : `for _ in range(${count}):`;
  return `${header}\n${body}`;
};
picoGenerator.forBlock.pico_message = (block) =>
  `print(${JSON.stringify(block.getFieldValue("MESSAGE"))})\n`;
picoGenerator.forBlock.pico_serial_write = (block) =>
  `print(${JSON.stringify(block.getFieldValue("MESSAGE"))}, end="")\n`;
picoGenerator.forBlock.pico_serial_input = (block, generator) =>
  [`input(${JSON.stringify(block.getFieldValue("PROMPT"))})`, generator.ORDER_ATOMIC];
picoGenerator.forBlock.pico_hid_press_key = (block) =>
  `keyboard.press(Keycode.${block.getFieldValue("KEY")})\n`;
picoGenerator.forBlock.pico_hid_release_key = (block) =>
  `keyboard.release(Keycode.${block.getFieldValue("KEY")})\n`;
picoGenerator.forBlock.pico_hid_mouse_move = (block) =>
  `mouse.move(x=${block.getFieldValue("X")}, y=${block.getFieldValue("Y")}, wheel=${block.getFieldValue("WHEEL")})\n`;
picoGenerator.forBlock.pico_hid_mouse_press = (block) =>
  `mouse.press(Mouse.${block.getFieldValue("BUTTON")})\n`;
picoGenerator.forBlock.pico_hid_mouse_release = (block) =>
  `mouse.release(Mouse.${block.getFieldValue("BUTTON")})\n`;
picoGenerator.forBlock.pico_hid_mouse_click = (block) =>
  `mouse.click(Mouse.${block.getFieldValue("BUTTON")})\n`;
picoGenerator.forBlock.pico_hid_media = (block) =>
  `consumer_control.send(ConsumerControlCode.${block.getFieldValue("ACTION")})\n`;
picoGenerator.forBlock.pico_digital_write = (block) => {
  const pin = block.getFieldValue("PIN");
  return `gpio_out_${pin}.value = ${block.getFieldValue("STATE") === "1" ? "True" : "False"}\n`;
};
picoGenerator.forBlock.pico_digital_if = (block, generator) => {
  const pin = block.getFieldValue("PIN");
  const pull = block.getFieldValue("PULL");
  const value = block.getFieldValue("STATE") === "HIGH" ? "True" : "False";
  const body = generator.statementToCode(block, "BODY") || generator.INDENT + "pass\n";
  return `if ${digitalInputName(pin, pull)}.value is ${value}:\n${body}`;
};
picoGenerator.forBlock.pico_pwm_write = (block) => {
  const pin = block.getFieldValue("PIN");
  const frequency = block.getFieldValue("FREQUENCY");
  const duty = Math.round(Number(block.getFieldValue("DUTY")) * 65535 / 100);
  return `pwm_${pin}.frequency = ${frequency}\npwm_${pin}.duty_cycle = ${duty}\n`;
};
picoGenerator.forBlock.pico_adc_read = (block, generator) =>
  [`adc_${block.getFieldValue("PIN")}.value`, generator.ORDER_ATOMIC];
picoGenerator.forBlock.pico_adc_if = (block, generator) => {
  const pin = block.getFieldValue("PIN");
  const threshold = block.getFieldValue("THRESHOLD");
  const body = generator.statementToCode(block, "BODY") || generator.INDENT + "pass\n";
  return `if adc_${pin}.value > ${threshold}:\n${body}`;
};
picoGenerator.forBlock.pico_print_value = (block, generator) => {
  const value = generator.valueToCode(block, "VALUE", generator.ORDER_NONE) || "0";
  return `print(${value})\n`;
};
picoGenerator.scrub_ = (block, code) => {
  const nextBlock = block.nextConnection && block.nextConnection.targetBlock();
  return code + (nextBlock ? picoGenerator.blockToCode(nextBlock) : "");
};

Blockly.defineBlocksWithJsonArray([
  {
    type: "pico_led",
    message0: "set onboard LED %1",
    args0: [{ type: "field_dropdown", name: "STATE", options: [["on", "ON"], ["off", "OFF"]] }],
    previousStatement: null,
    nextStatement: null,
    style: "pico_blocks",
    tooltip: "Turn the Pico's onboard LED on or off."
  },
  {
    type: "pico_wait",
    message0: "wait %1 seconds",
    args0: [{
      type: "field_number",
      name: "SECONDS",
      value: 1,
      min: 0.1,
      max: 60,
      precision: 0.1
    }],
    previousStatement: null,
    nextStatement: null,
    style: "pico_blocks",
    tooltip: "Pause your program for a number of seconds."
  },
  {
    type: "pico_repeat",
    message0: "repeat %1 times %2 %3",
    args0: [
      {
        type: "field_dropdown",
        name: "TIMES",
        options: [["forever", "forever"], ["10", "10"], ["5", "5"], ["3", "3"]]
      },
      { type: "input_dummy" },
      { type: "input_statement", name: "BODY" }
    ],
    previousStatement: null,
    nextStatement: null,
    style: "pico_blocks",
    tooltip: "Repeat the blocks inside this loop."
  },
  {
    type: "pico_message",
    message0: "print %1 to debugger",
    args0: [{ type: "field_input", name: "MESSAGE", text: "Hello, Pico!" }],
    previousStatement: null,
    nextStatement: null,
    style: "serial_blocks",
    tooltip: "Print a message to the Pico's serial console."
  },
  {
    type: "pico_serial_write",
    message0: "write %1 without newline",
    args0: [{ type: "field_input", name: "MESSAGE", text: "Progress..." }],
    previousStatement: null,
    nextStatement: null,
    style: "serial_blocks",
    tooltip: "Write text to the serial console without adding a newline."
  },
  {
    type: "pico_serial_input",
    message0: "read line from debugger with prompt %1",
    args0: [{ type: "field_input", name: "PROMPT", text: "Type a value: " }],
    output: "String",
    style: "serial_blocks",
    tooltip: "Wait for a line sent from the USB serial debugger."
  },
  {
    type: "pico_hid_press_key",
    message0: "press key %1",
    args0: [{ type: "field_dropdown", name: "KEY", options: HID_KEY_OPTIONS }],
    previousStatement: null,
    nextStatement: null,
    style: "hid_blocks",
    tooltip: "Press a key and keep it held until a matching release block runs."
  },
  {
    type: "pico_hid_release_key",
    message0: "release key %1",
    args0: [{ type: "field_dropdown", name: "KEY", options: HID_KEY_OPTIONS }],
    previousStatement: null,
    nextStatement: null,
    style: "hid_blocks",
    tooltip: "Release a key that was pressed earlier."
  },
  {
    type: "pico_hid_mouse_move",
    message0: "move mouse x %1 y %2 wheel %3",
    args0: [
      { type: "field_number", name: "X", value: 0, min: -127, max: 127, precision: 1 },
      { type: "field_number", name: "Y", value: 0, min: -127, max: 127, precision: 1 },
      { type: "field_number", name: "WHEEL", value: 0, min: -127, max: 127, precision: 1 }
    ],
    previousStatement: null,
    nextStatement: null,
    style: "hid_blocks",
    tooltip: "Move the USB mouse pointer or scroll wheel."
  },
  {
    type: "pico_hid_mouse_press",
    message0: "press mouse %1 button",
    args0: [{
      type: "field_dropdown",
      name: "BUTTON",
      options: [["left", "LEFT_BUTTON"], ["right", "RIGHT_BUTTON"], ["middle", "MIDDLE_BUTTON"]]
    }],
    previousStatement: null,
    nextStatement: null,
    style: "hid_blocks",
    tooltip: "Press and hold a USB mouse button."
  },
  {
    type: "pico_hid_mouse_release",
    message0: "release mouse %1 button",
    args0: [{
      type: "field_dropdown",
      name: "BUTTON",
      options: [["left", "LEFT_BUTTON"], ["right", "RIGHT_BUTTON"], ["middle", "MIDDLE_BUTTON"]]
    }],
    previousStatement: null,
    nextStatement: null,
    style: "hid_blocks",
    tooltip: "Release a USB mouse button that was pressed earlier."
  },
  {
    type: "pico_hid_mouse_click",
    message0: "click mouse %1 button",
    args0: [{
      type: "field_dropdown",
      name: "BUTTON",
      options: [["left", "LEFT_BUTTON"], ["right", "RIGHT_BUTTON"], ["middle", "MIDDLE_BUTTON"]]
    }],
    previousStatement: null,
    nextStatement: null,
    style: "hid_blocks",
    tooltip: "Click a USB mouse button."
  },
  {
    type: "pico_hid_media",
    message0: "media control %1",
    args0: [{
      type: "field_dropdown",
      name: "ACTION",
      options: [
        ["play / pause", "PLAY_PAUSE"],
        ["stop", "STOP"],
        ["next track", "SCAN_NEXT_TRACK"],
        ["previous track", "SCAN_PREVIOUS_TRACK"],
        ["volume up", "VOLUME_INCREMENT"],
        ["volume down", "VOLUME_DECREMENT"],
        ["mute", "MUTE"]
      ]
    }],
    previousStatement: null,
    nextStatement: null,
    style: "hid_blocks",
    tooltip: "Send a standard USB consumer media-control action."
  },
  {
    type: "pico_digital_write",
    message0: "set GPIO %1 to %2",
    args0: [
      { type: "field_dropdown", name: "PIN", options: gpioOptions() },
      { type: "field_dropdown", name: "STATE", options: [["low", "0"], ["high", "1"]] }
    ],
    previousStatement: null,
    nextStatement: null,
    style: "digital_blocks",
    tooltip: "Set a GPIO pin to a digital low or high level."
  },
  {
    type: "pico_digital_if",
    message0: "if GPIO %1 is %2 with pull %3 %4",
    args0: [
      { type: "field_dropdown", name: "PIN", options: gpioOptions() },
      { type: "field_dropdown", name: "STATE", options: [["low", "LOW"], ["high", "HIGH"]] },
      {
        type: "field_dropdown",
        name: "PULL",
        options: [["none", "NONE"], ["up", "UP"], ["down", "DOWN"]]
      },
      { type: "input_statement", name: "BODY" }
    ],
    previousStatement: null,
    nextStatement: null,
    style: "digital_blocks",
    tooltip: "Run the nested blocks when a GPIO input reads low or high."
  },
  {
    type: "pico_pwm_write",
    message0: "set PWM GPIO %1 at %2 Hz to %3 %",
    args0: [
      { type: "field_dropdown", name: "PIN", options: gpioOptions() },
      { type: "field_number", name: "FREQUENCY", value: 1000, min: 1, max: 125000, precision: 1 },
      { type: "field_number", name: "DUTY", value: 50, min: 0, max: 100, precision: 1 }
    ],
    previousStatement: null,
    nextStatement: null,
    style: "pwm_blocks",
    tooltip: "Set a PWM output frequency and duty cycle percentage."
  },
  {
    type: "pico_adc_read",
    message0: "ADC reading GPIO %1",
    args0: [{ type: "field_dropdown", name: "PIN", options: [["26", "26"], ["27", "27"], ["28", "28"]] }],
    output: "Number",
    style: "analog_blocks",
    tooltip: "Read a 16-bit analog value from GPIO 26, 27, or 28."
  },
  {
    type: "pico_adc_if",
    message0: "if ADC GPIO %1 is above %2 %3 %4",
    args0: [
      { type: "field_dropdown", name: "PIN", options: [["26", "26"], ["27", "27"], ["28", "28"]] },
      { type: "field_number", name: "THRESHOLD", value: 32768, min: 0, max: 65535, precision: 1 },
      { type: "input_dummy" },
      { type: "input_statement", name: "BODY" }
    ],
    previousStatement: null,
    nextStatement: null,
    style: "analog_blocks",
    tooltip: "Run the nested blocks when an ADC reading exceeds the threshold."
  },
  {
    type: "pico_print_value",
    message0: "print value %1 to debugger",
    args0: [{ type: "input_value", name: "VALUE" }],
    previousStatement: null,
    nextStatement: null,
    style: "serial_blocks",
    tooltip: "Print a connected value, such as text, input, or an ADC reading, to the serial console."
  }
]);

const workspace = Blockly.inject("blockly-editor", {
  toolbox: document.getElementById("toolbox"),
  renderer: "zelos",
  theme: Blockly.Theme.defineTheme("pico_theme", {
    base: Blockly.Themes.Classic,
    blockStyles: {
      pico_blocks: {
        colourPrimary: "#39a66f",
        colourSecondary: "#329562",
        colourTertiary: "#28794f"
      },
      digital_blocks: {
        colourPrimary: "#4386c6",
        colourSecondary: "#3673ad",
        colourTertiary: "#2b5e91"
      },
      pwm_blocks: {
        colourPrimary: "#d18b36",
        colourSecondary: "#bd7827",
        colourTertiary: "#9e621f"
      },
      analog_blocks: {
        colourPrimary: "#8a6ac1",
        colourSecondary: "#7858ad",
        colourTertiary: "#614490"
      },
      serial_blocks: {
        colourPrimary: "#54877f",
        colourSecondary: "#46766f",
        colourTertiary: "#365f59"
      },
      hid_blocks: {
        colourPrimary: "#b45c80",
        colourSecondary: "#9d4c6e",
        colourTertiary: "#7d3c59"
      }
    },
    categoryStyles: {
      pico_category: { colour: "#278354" },
      digital_category: { colour: "#3673ad" },
      pwm_category: { colour: "#bd7827" },
      analog_category: { colour: "#7858ad" },
      serial_category: { colour: "#46766f" },
      hid_category: { colour: "#9d4c6e" }
    },
    componentStyles: {
      workspaceBackgroundColour: "#ffffff",
      toolboxBackgroundColour: "#fbfcfa",
      toolboxForegroundColour: "#3d5144",
      flyoutBackgroundColour: "#f5f8f3",
      flyoutForegroundColour: "#33443a",
      flyoutOpacity: 1,
      scrollbarColour: "#cbd5ca",
      insertionMarkerColour: "#54a878"
    }
  }),
  media: "https://unpkg.com/blockly@11.2.2/media/",
  trashcan: true,
  grid: { spacing: 22, length: 3, colour: "#edf1eb", snap: true },
  zoom: { controls: true, wheel: true, startScale: 0.88, maxScale: 1.3, minScale: 0.55 }
});

function addStarterProgram() {
  const repeat = workspace.newBlock("pico_repeat");
  repeat.setFieldValue("forever", "TIMES");
  const ledOn = workspace.newBlock("pico_led");
  ledOn.setFieldValue("ON", "STATE");
  const waitOn = workspace.newBlock("pico_wait");
  waitOn.setFieldValue("0.5", "SECONDS");
  const ledOff = workspace.newBlock("pico_led");
  ledOff.setFieldValue("OFF", "STATE");
  const waitOff = workspace.newBlock("pico_wait");
  waitOff.setFieldValue("0.5", "SECONDS");

  repeat.getInput("BODY").connection.connect(ledOn.previousConnection);
  ledOn.nextConnection.connect(waitOn.previousConnection);
  waitOn.nextConnection.connect(ledOff.previousConnection);
  ledOff.nextConnection.connect(waitOff.previousConnection);
  repeat.initSvg();
  ledOn.initSvg();
  waitOn.initSvg();
  ledOff.initSvg();
  waitOff.initSvg();
  repeat.render();
  repeat.moveBy(36, 34);
}

function generatedProgram() {
  const blocks = picoGenerator.workspaceToCode(workspace).trimEnd();
  const blockList = workspace.getAllBlocks(false);
  const digitalOutputPins = new Set();
  const digitalInputs = new Map();
  const pwmPins = new Set();
  const adcPins = new Set();
  let needsMouse = false;
  let needsMediaControl = false;
  let needsKeyboard = false;

  for (const block of blockList) {
    if (block.type === "pico_digital_write") {
      digitalOutputPins.add(block.getFieldValue("PIN"));
    } else if (block.type === "pico_digital_if") {
      const pin = block.getFieldValue("PIN");
      const pull = block.getFieldValue("PULL");
      digitalInputs.set(`${pin}_${pull.toLowerCase()}`, { pin, pull });
    } else if (block.type === "pico_pwm_write") {
      pwmPins.add(block.getFieldValue("PIN"));
    } else if (block.type === "pico_adc_read" || block.type === "pico_adc_if") {
      adcPins.add(block.getFieldValue("PIN"));
    } else if (block.type === "pico_hid_press_key" || block.type === "pico_hid_release_key") {
      needsKeyboard = true;
    } else if (
      block.type === "pico_hid_mouse_move"
      || block.type === "pico_hid_mouse_press"
      || block.type === "pico_hid_mouse_release"
      || block.type === "pico_hid_mouse_click"
    ) {
      needsMouse = true;
    } else if (block.type === "pico_hid_media") {
      needsMediaControl = true;
    }
  }

  const imports = ["import board", "import digitalio", "import time"];
  const setup = [
    "led = digitalio.DigitalInOut(board.LED)",
    "led.direction = digitalio.Direction.OUTPUT"
  ];
  if (digitalOutputPins.size) {
    for (const pin of Array.from(digitalOutputPins).sort((a, b) => Number(a) - Number(b))) {
      setup.push(`gpio_out_${pin} = digitalio.DigitalInOut(board.GP${pin})`);
      setup.push(`gpio_out_${pin}.direction = digitalio.Direction.OUTPUT`);
    }
  }
  if (digitalInputs.size) {
    for (const { pin, pull } of Array.from(digitalInputs.values()).sort((a, b) =>
      Number(a.pin) - Number(b.pin) || a.pull.localeCompare(b.pull))) {
      const inputName = digitalInputName(pin, pull);
      setup.push(`${inputName} = digitalio.DigitalInOut(board.GP${pin})`);
      setup.push(`${inputName}.direction = digitalio.Direction.INPUT`);
      if (pull !== "NONE") setup.push(`${inputName}.pull = digitalio.Pull.${pull}`);
    }
  }
  if (pwmPins.size) {
    imports.push("import pwmio");
    for (const pin of Array.from(pwmPins).sort((a, b) => Number(a) - Number(b))) {
      setup.push(`pwm_${pin} = pwmio.PWMOut(board.GP${pin}, frequency=1000, duty_cycle=0, variable_frequency=True)`);
    }
  }
  if (adcPins.size) {
    imports.push("import analogio");
    for (const pin of Array.from(adcPins).sort((a, b) => Number(a) - Number(b))) {
      setup.push(`adc_${pin} = analogio.AnalogIn(board.GP${pin})`);
    }
  }
  if (needsKeyboard || needsMouse || needsMediaControl) imports.push("import usb_hid");
  if (needsKeyboard) {
    imports.push("from adafruit_hid.keyboard import Keyboard");
    imports.push("from adafruit_hid.keycode import Keycode");
    setup.push("keyboard = Keyboard(usb_hid.devices)");
  }
  if (needsMouse) {
    imports.push("from adafruit_hid.mouse import Mouse");
    setup.push("mouse = Mouse(usb_hid.devices)");
  }
  if (needsMediaControl) {
    imports.push("from adafruit_hid.consumer_control import ConsumerControl");
    imports.push("from adafruit_hid.consumer_control_code import ConsumerControlCode");
    setup.push("consumer_control = ConsumerControl(usb_hid.devices)");
  }

  return `${imports.join("\n")}\n\n${setup.join("\n")}\n\n${blocks || "pass"}\n`;
}

function refreshPreview() {
  pythonPreview.textContent = generatedProgram();
}

function appendSerialOutput(text) {
  if (serialOutput.textContent === "Connect and send a program to see serial output.") {
    serialOutput.textContent = "";
  }
  serialOutput.textContent += text;
  if (serialOutput.textContent.length > MAX_SERIAL_OUTPUT_LENGTH) {
    serialOutput.textContent = serialOutput.textContent.slice(-MAX_SERIAL_OUTPUT_LENGTH);
  }
  serialOutput.scrollTop = serialOutput.scrollHeight;
}

addStarterProgram();
workspace.getToolbox().selectItemByPosition(0);
workspace.addChangeListener((event) => {
  if (!event.isUiEvent) {
    refreshPreview();
    clearButton.disabled = workspace.getAllBlocks(false).length === 0;
  }
});
clearButton.disabled = workspace.getAllBlocks(false).length === 0;
clearButton.addEventListener("click", () => {
  if (workspace.getAllBlocks(false).length && window.confirm("Clear all blocks from the workspace?")) {
    workspace.clear();
  }
});
refreshPreview();
window.addEventListener("resize", () => Blockly.svgResize(workspace));

class PicoConnection {
  constructor(port) {
    this.port = port;
    this.reader = null;
    this.writer = null;
    this.readError = null;
    this.onConsoleOutput = null;
    this.onConnectionError = null;
  }

  async open() {
    await this.port.open({ baudRate: 115200 });
    this.reader = this.port.readable.getReader();
    this.writer = this.port.writable.getWriter();
    this.readTask = this.pump();
  }

  async pump() {
    const decoder = new TextDecoder();
    try {
      while (true) {
        const { value, done } = await this.reader.read();
        if (done) {
          this.readError = new Error("The serial connection closed.");
          if (this.onConnectionError) this.onConnectionError(this.readError);
          break;
        }
        const text = decoder.decode(value, { stream: true });
        if (this.onConsoleOutput) this.onConsoleOutput(text);
      }
    } catch (error) {
      this.readError = error;
      if (this.onConnectionError) this.onConnectionError(error);
    } finally {
      if (this.reader) {
        this.reader.releaseLock();
        this.reader = null;
      }
      if (this.writer) {
        this.writer.releaseLock();
        this.writer = null;
      }
    }
  }

  async write(text) {
    if (this.readError) throw this.readError;
    if (!this.writer) throw new Error("The serial connection is not open.");
    await this.writer.write(new TextEncoder().encode(text));
  }

  async close() {
    if (this.writer) {
      this.writer.releaseLock();
      this.writer = null;
    }
    if (this.reader) {
      await this.reader.cancel();
      await this.readTask;
      this.reader = null;
    }
    if (this.port.readable || this.port.writable) await this.port.close();
  }
}

let connection = null;
let circuitPythonDirectory = null;

function setMessage(text, isError = false) {
  appMessage.textContent = text;
  appMessage.classList.toggle("error", isError);
}

clearSerialButton.addEventListener("click", () => {
  serialOutput.textContent = "";
});

async function sendSerialControl(buttonLabel, controlCharacter) {
  if (!connection) return;
  const activeConnection = connection;
  serialCtrlCButton.disabled = true;
  serialCtrlDButton.disabled = true;
  try {
    await activeConnection.write(controlCharacter);
    if (connection === activeConnection) setMessage(`${buttonLabel} sent to the Pico.`);
  } catch (error) {
    setMessage(`Could not send ${buttonLabel}: ${error.message}`, true);
  } finally {
    const isConnected = connection === activeConnection;
    serialCtrlCButton.disabled = !isConnected;
    serialCtrlDButton.disabled = !isConnected;
  }
}

serialCtrlCButton.addEventListener("click", () => sendSerialControl("Ctrl+C", "\x03"));
serialCtrlDButton.addEventListener("click", () => sendSerialControl("Ctrl+D", "\x04"));

serialInputForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!connection || !serialInput.value.trim()) return;

  const line = serialInput.value;
  serialInput.value = "";
  serialSendButton.disabled = true;
  try {
    await connection.write(`${line}\r\n`);
  } catch (error) {
    setMessage(`Could not send serial input: ${error.message}`, true);
  } finally {
    serialSendButton.disabled = !connection;
    serialInput.disabled = serialSendButton.disabled;
    if (!serialInput.disabled) serialInput.focus();
  }
});

selectDriveButton.addEventListener("click", async () => {
  if (typeof window.showDirectoryPicker !== "function") {
    setMessage("Folder access is unavailable here. Use standalone Chrome or Edge on localhost or HTTPS.", true);
    return;
  }

  selectDriveButton.disabled = true;
  uploadButton.disabled = true;
  setMessage("Choose the CIRCUITPY drive's root folder.");
  try {
    circuitPythonDirectory = await window.showDirectoryPicker({
      id: "picoprogrammer-circuitpy",
      mode: "readwrite"
    });
    selectDriveButton.textContent = "CIRCUITPY selected";
    setMessage("CIRCUITPY selected. Saving will replace its code.py file.");
  } catch (error) {
    if (error.name === "AbortError") {
      setMessage("CIRCUITPY selection was canceled.");
    } else {
      setMessage(error.message || "Could not access the CIRCUITPY drive.", true);
    }
  } finally {
    selectDriveButton.disabled = false;
    uploadButton.disabled = !circuitPythonDirectory;
  }
});

connectButton.addEventListener("click", async () => {
  if (!("serial" in navigator)) {
    setMessage("Web Serial is not available here. Open PicoProgrammer in Chrome or Edge on localhost or HTTPS.", true);
    return;
  }
  connectButton.disabled = true;
  setMessage("Choose the Pico's CircuitPython USB serial device.");
  let candidate = null;
  try {
    const port = await navigator.serial.requestPort();
    candidate = new PicoConnection(port);
    candidate.onConsoleOutput = appendSerialOutput;
    candidate.onConnectionError = (error) => {
      if (connection !== candidate) return;
      connection = null;
      connectionStatus.textContent = "Serial disconnected";
      statusDot.classList.remove("connected");
      connectButton.textContent = "Connect serial";
      connectButton.disabled = false;
      serialStatus.textContent = "Serial connection lost.";
      serialSendButton.disabled = true;
      serialInput.disabled = true;
      serialCtrlCButton.disabled = true;
      serialCtrlDButton.disabled = true;
      setMessage(`Serial connection lost: ${error.message}`, true);
    };
    await candidate.open();
    if (candidate.readError) throw candidate.readError;
    connection = candidate;
    connectionStatus.textContent = "Serial connected";
    statusDot.classList.add("connected");
    connectButton.textContent = "Serial connected";
    serialStatus.textContent = "Monitoring Pico output at 115200 baud.";
    serialSendButton.disabled = false;
    serialInput.disabled = false;
    serialCtrlCButton.disabled = false;
    serialCtrlDButton.disabled = false;
    setMessage("Serial debugger connected.");
  } catch (error) {
    if (candidate) {
      try {
        await candidate.close();
      } catch (closeError) {
        console.error("Could not close the Pico serial port after a connection error.", closeError);
      }
    }
    if (error.name === "NotFoundError") {
      setMessage("No serial port was selected. Choose the Pico's USB Serial Device and close other serial monitors.", true);
    } else {
      setMessage(error.message || "Could not connect to the Pico.", true);
    }
    connection = null;
    serialStatus.textContent = "Not connected.";
    connectionStatus.textContent = "Serial not connected";
    statusDot.classList.remove("connected");
    connectButton.textContent = "Connect serial";
    serialSendButton.disabled = true;
    serialInput.disabled = true;
    serialCtrlCButton.disabled = true;
    serialCtrlDButton.disabled = true;
  } finally {
    connectButton.disabled = Boolean(connection);
  }
});

uploadButton.addEventListener("click", async () => {
  if (!circuitPythonDirectory) return;
  uploadButton.disabled = true;
  let writable = null;
  try {
    const codeFile = await circuitPythonDirectory.getFileHandle("code.py", { create: true });
    writable = await codeFile.createWritable();
    await writable.write(generatedProgram());
    await writable.close();
    writable = null;
    setMessage("Saved code.py to CIRCUITPY. CircuitPython should reload the program automatically.");
  } catch (error) {
    if (writable) {
      try {
        await writable.abort();
      } catch (abortError) {
        console.error("Could not abort the incomplete code.py write.", abortError);
      }
    }
    if (error.name === "NotAllowedError") {
      circuitPythonDirectory = null;
      selectDriveButton.textContent = "Select CIRCUITPY";
    }
    setMessage(error.message || "Could not save code.py to CIRCUITPY.", true);
  } finally {
    uploadButton.disabled = !circuitPythonDirectory;
  }
});

document.getElementById("copy-button").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(generatedProgram());
    button.textContent = "Copied!";
    setMessage("CircuitPython code copied to the clipboard.");
    setTimeout(() => { button.textContent = "Copy code"; }, 1600);
  } catch (error) {
    setMessage(`Could not copy the code: ${error.message}`, true);
  }
});
