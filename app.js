"use strict";

const appMessage = document.getElementById("app-message");
const connectButton = document.getElementById("connect-button");
const selectDriveButton = document.getElementById("select-drive-button");
const uploadButton = document.getElementById("upload-button");
const readPicoButton = document.getElementById("read-pico-button");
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
let manualCodeEdited = false;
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
      min: 0.01,
      max: 60,
      precision: 0.01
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

function importGeneratedProgram(source) {
  const sections = source.replace(/\r\n?/g, "\n").trim().split(/\n\s*\n/);
  if (sections.length !== 3) {
    throw new Error("Read from Pico supports code.py programs generated by PicoProgrammer; this file has an unsupported layout.");
  }

  const [importSection, setupSection, bodySection] = sections;
  const imports = importSection.split("\n");
  const allowedImports = new Set([
    "import board",
    "import digitalio",
    "import time",
    "import pwmio",
    "import analogio",
    "import usb_hid",
    "from adafruit_hid.keyboard import Keyboard",
    "from adafruit_hid.keycode import Keycode",
    "from adafruit_hid.mouse import Mouse",
    "from adafruit_hid.consumer_control import ConsumerControl",
    "from adafruit_hid.consumer_control_code import ConsumerControlCode"
  ]);
  const importSet = new Set(imports);
  if (
    importSet.size !== imports.length
    || imports.some((line) => !allowedImports.has(line))
    || !["import board", "import digitalio", "import time"].every((line) => importSet.has(line))
  ) {
    throw new Error("Read from Pico supports code.py programs generated by PicoProgrammer; the imports are unsupported.");
  }

  const setup = {
    outputs: new Set(),
    outputDirections: new Set(),
    inputs: new Set(),
    inputDirections: new Set(),
    inputPulls: new Set(),
    pwm: new Set(),
    adc: new Set(),
    keyboard: false,
    mouse: false,
    media: false,
    led: new Set()
  };
  const setupLines = setupSection.split("\n");
  const addSetupValue = (set, value, line) => {
    if (set.has(value)) throw new Error(`Duplicate setup declaration: ${line}`);
    set.add(value);
  };

  for (const line of setupLines) {
    if (line === "led = digitalio.DigitalInOut(board.LED)") {
      addSetupValue(setup.led, "pin", line);
      continue;
    }
    if (line === "led.direction = digitalio.Direction.OUTPUT") {
      addSetupValue(setup.led, "direction", line);
      continue;
    }

    let match = line.match(/^gpio_out_(\d+) = digitalio\.DigitalInOut\(board\.GP(\d+)\)$/);
    if (match && match[1] === match[2] && GPIO_PINS.includes(Number(match[1]))) {
      addSetupValue(setup.outputs, match[1], line);
      continue;
    }
    match = line.match(/^gpio_out_(\d+)\.direction = digitalio\.Direction\.OUTPUT$/);
    if (match && GPIO_PINS.includes(Number(match[1]))) {
      addSetupValue(setup.outputDirections, match[1], line);
      continue;
    }

    match = line.match(/^gpio_in_(\d+)_(none|up|down) = digitalio\.DigitalInOut\(board\.GP(\d+)\)$/);
    if (match && match[1] === match[3] && GPIO_PINS.includes(Number(match[1]))) {
      addSetupValue(setup.inputs, `${match[1]}_${match[2]}`, line);
      continue;
    }
    match = line.match(/^gpio_in_(\d+)_(none|up|down)\.direction = digitalio\.Direction\.INPUT$/);
    if (match && GPIO_PINS.includes(Number(match[1]))) {
      addSetupValue(setup.inputDirections, `${match[1]}_${match[2]}`, line);
      continue;
    }
    match = line.match(/^gpio_in_(\d+)_(up|down)\.pull = digitalio\.Pull\.(UP|DOWN)$/);
    if (match && match[2].toUpperCase() === match[3] && GPIO_PINS.includes(Number(match[1]))) {
      addSetupValue(setup.inputPulls, `${match[1]}_${match[2]}`, line);
      continue;
    }

    match = line.match(/^pwm_(\d+) = pwmio\.PWMOut\(board\.GP(\d+), frequency=1000, duty_cycle=0, variable_frequency=True\)$/);
    if (match && match[1] === match[2] && GPIO_PINS.includes(Number(match[1]))) {
      addSetupValue(setup.pwm, match[1], line);
      continue;
    }
    match = line.match(/^adc_(26|27|28) = analogio\.AnalogIn\(board\.GP(26|27|28)\)$/);
    if (match && match[1] === match[2]) {
      addSetupValue(setup.adc, match[1], line);
      continue;
    }
    if (line === "keyboard = Keyboard(usb_hid.devices)" && !setup.keyboard) {
      setup.keyboard = true;
      continue;
    }
    if (line === "mouse = Mouse(usb_hid.devices)" && !setup.mouse) {
      setup.mouse = true;
      continue;
    }
    if (line === "consumer_control = ConsumerControl(usb_hid.devices)" && !setup.media) {
      setup.media = true;
      continue;
    }
    throw new Error(`Unsupported setup code: ${line}`);
  }

  const sameSet = (actual, expected) =>
    actual.size === expected.size && Array.from(actual).every((item) => expected.has(item));
  if (
    !sameSet(setup.led, new Set(["pin", "direction"]))
    || !sameSet(setup.outputs, setup.outputDirections)
    || !sameSet(setup.inputs, setup.inputDirections)
    || !sameSet(
      setup.inputPulls,
      new Set(Array.from(setup.inputs).filter((input) => !input.endsWith("_none")))
    )
  ) {
    throw new Error("The code.py hardware setup is incomplete or unsupported.");
  }

  const lines = bodySection.split("\n");
  const bodyStartLine = imports.length + setupLines.length + 3;
  const failAtLine = (index, reason) => {
    throw new Error(`Cannot read line ${bodyStartLine + index}: ${reason}`);
  };
  const parseString = (literal, index) => {
    try {
      const value = JSON.parse(literal);
      if (typeof value !== "string") throw new Error("Not a string");
      return value;
    } catch {
      failAtLine(index, "unsupported string literal");
    }
  };
  const parseStatements = (startIndex, indent) => {
    const blocks = [];
    let index = startIndex;
    let sawPass = false;
    while (index < lines.length) {
      const rawLine = lines[index];
      if (!rawLine.trim()) {
        index++;
        continue;
      }
      const prefix = rawLine.match(/^\s*/)[0];
      if (prefix.includes("\t")) failAtLine(index, "use spaces for indentation");
      const currentIndent = prefix.length;
      if (currentIndent < indent) break;
      if (currentIndent !== indent) failAtLine(index, "unexpected indentation");
      const line = rawLine.slice(indent);
      if (line === "pass") {
        if (sawPass || blocks.length) failAtLine(index, "unsupported use of pass");
        sawPass = true;
        index++;
        continue;
      }
      if (sawPass) failAtLine(index, "unexpected code after pass");

      const addCompoundBlock = (type, fields, lineIndex) => {
        const body = parseStatements(lineIndex + 1, indent + 2);
        if (!body.hasBody) failAtLine(lineIndex, "expected an indented block body");
        blocks.push({ type, fields, body: body.blocks });
        index = body.index;
      };

      let match = line.match(/^while True:$/);
      if (match) {
        addCompoundBlock("pico_repeat", { TIMES: "forever" }, index);
        continue;
      }
      match = line.match(/^for _ in range\((\d+)\):$/);
      if (match) {
        if (!["10", "5", "3"].includes(match[1])) failAtLine(index, "unsupported repeat count");
        addCompoundBlock("pico_repeat", { TIMES: match[1] }, index);
        continue;
      }
      match = line.match(/^if gpio_in_(\d+)_(none|up|down)\.value is (True|False):$/);
      if (match) {
        addCompoundBlock("pico_digital_if", {
          PIN: match[1],
          PULL: match[2].toUpperCase(),
          STATE: match[3] === "True" ? "HIGH" : "LOW"
        }, index);
        continue;
      }
      match = line.match(/^if adc_(26|27|28)\.value > (\d+):$/);
      if (match) {
        const threshold = Number(match[2]);
        if (threshold > 65535) failAtLine(index, "ADC threshold is out of range");
        addCompoundBlock("pico_adc_if", { PIN: match[1], THRESHOLD: match[2] }, index);
        continue;
      }

      match = line.match(/^led\.value = (True|False)$/);
      if (match) {
        blocks.push({ type: "pico_led", fields: { STATE: match[1] === "True" ? "ON" : "OFF" } });
        index++;
        continue;
      }
      match = line.match(/^time\.sleep\(((?:\d+(?:\.\d{1,2})?|\.\d{1,2}))\)$/);
      if (match) {
        const seconds = Number(match[1]);
        if (seconds < 0.01 || seconds > 60 || Math.abs(seconds * 100 - Math.round(seconds * 100)) > 1e-8) {
          failAtLine(index, "wait duration is out of range");
        }
        blocks.push({ type: "pico_wait", fields: { SECONDS: match[1] } });
        index++;
        continue;
      }

      match = line.match(/^print\(("(?:\\.|[^"\\])*")\)$/);
      if (match) {
        blocks.push({ type: "pico_message", fields: { MESSAGE: parseString(match[1], index) } });
        index++;
        continue;
      }
      match = line.match(/^print\(("(?:\\.|[^"\\])*"), end=""\)$/);
      if (match) {
        blocks.push({ type: "pico_serial_write", fields: { MESSAGE: parseString(match[1], index) } });
        index++;
        continue;
      }
      match = line.match(/^print\(input\(("(?:\\.|[^"\\])*")\)\)$/);
      if (match) {
        blocks.push({
          type: "pico_print_value",
          value: {
            input: "VALUE",
            block: { type: "pico_serial_input", fields: { PROMPT: parseString(match[1], index) } }
          }
        });
        index++;
        continue;
      }
      if (line === "print(0)") {
        blocks.push({ type: "pico_print_value" });
        index++;
        continue;
      }
      match = line.match(/^print\(adc_(26|27|28)\.value\)$/);
      if (match) {
        blocks.push({
          type: "pico_print_value",
          value: {
            input: "VALUE",
            block: { type: "pico_adc_read", fields: { PIN: match[1] } }
          }
        });
        index++;
        continue;
      }

      match = line.match(/^gpio_out_(\d+)\.value = (True|False)$/);
      if (match) {
        blocks.push({
          type: "pico_digital_write",
          fields: { PIN: match[1], STATE: match[2] === "True" ? "1" : "0" }
        });
        index++;
        continue;
      }
      match = line.match(/^pwm_(\d+)\.frequency = (\d+)$/);
      if (match) {
        const pin = match[1];
        const frequency = Number(match[2]);
        const dutyLine = (lines[index + 1] || "").slice(indent);
        const dutyMatch = dutyLine.match(new RegExp(`^pwm_${pin}\\.duty_cycle = (\\d+)$`));
        if (!dutyMatch || frequency < 1 || frequency > 125000) {
          failAtLine(index, "unsupported PWM configuration");
        }
        const dutyValue = Number(dutyMatch[1]);
        if (dutyValue > 65535) failAtLine(index + 1, "PWM duty cycle is out of range");
        let duty = null;
        for (let tenths = 0; tenths <= 1000; tenths++) {
          if (Math.round(tenths * 65535 / 1000) === dutyValue) {
            duty = String(tenths / 10);
            break;
          }
        }
        if (duty === null) failAtLine(index + 1, "PWM duty cycle cannot be represented by a block");
        blocks.push({ type: "pico_pwm_write", fields: { PIN: pin, FREQUENCY: match[2], DUTY: duty } });
        index += 2;
        continue;
      }

      match = line.match(/^keyboard\.(press|release)\(Keycode\.([A-Z0-9_]+)\)$/);
      if (match) {
        const key = match[2];
        if (!HID_KEY_OPTIONS.some(([, value]) => value === key)) failAtLine(index, "unsupported keyboard key");
        blocks.push({ type: match[1] === "press" ? "pico_hid_press_key" : "pico_hid_release_key", fields: { KEY: key } });
        index++;
        continue;
      }
      match = line.match(/^mouse\.move\(x=(-?\d+), y=(-?\d+), wheel=(-?\d+)\)$/);
      if (match) {
        const values = match.slice(1).map(Number);
        if (values.some((value) => value < -127 || value > 127)) failAtLine(index, "mouse movement is out of range");
        blocks.push({
          type: "pico_hid_mouse_move",
          fields: { X: match[1], Y: match[2], WHEEL: match[3] }
        });
        index++;
        continue;
      }
      match = line.match(/^mouse\.(press|release|click)\(Mouse\.(LEFT_BUTTON|RIGHT_BUTTON|MIDDLE_BUTTON)\)$/);
      if (match) {
        const typeByAction = {
          press: "pico_hid_mouse_press",
          release: "pico_hid_mouse_release",
          click: "pico_hid_mouse_click"
        };
        blocks.push({ type: typeByAction[match[1]], fields: { BUTTON: match[2] } });
        index++;
        continue;
      }
      match = line.match(/^consumer_control\.send\(ConsumerControlCode\.(PLAY_PAUSE|STOP|SCAN_NEXT_TRACK|SCAN_PREVIOUS_TRACK|VOLUME_INCREMENT|VOLUME_DECREMENT|MUTE)\)$/);
      if (match) {
        blocks.push({ type: "pico_hid_media", fields: { ACTION: match[1] } });
        index++;
        continue;
      }

      failAtLine(index, `unsupported CircuitPython statement: ${line}`);
    }
    return { blocks, index, hasBody: sawPass || blocks.length > 0 };
  };

  const parsedBody = parseStatements(0, 0);
  if (parsedBody.index !== lines.length) throw new Error("The code.py indentation is unsupported.");

  const used = {
    outputs: new Set(),
    inputs: new Set(),
    pwm: new Set(),
    adc: new Set(),
    keyboard: false,
    mouse: false,
    media: false
  };
  const collectUsage = (blocks) => {
    for (const block of blocks) {
      if (block.type === "pico_digital_write") used.outputs.add(block.fields.PIN);
      if (block.type === "pico_digital_if") used.inputs.add(`${block.fields.PIN}_${block.fields.PULL.toLowerCase()}`);
      if (block.type === "pico_pwm_write") used.pwm.add(block.fields.PIN);
      if (block.type === "pico_adc_if") used.adc.add(block.fields.PIN);
      if (block.type === "pico_hid_press_key" || block.type === "pico_hid_release_key") used.keyboard = true;
      if (
        block.type === "pico_hid_mouse_move"
        || block.type === "pico_hid_mouse_press"
        || block.type === "pico_hid_mouse_release"
        || block.type === "pico_hid_mouse_click"
      ) used.mouse = true;
      if (block.type === "pico_hid_media") used.media = true;
      if (block.type === "pico_print_value" && block.value) {
        if (block.value.block.type === "pico_adc_read") used.adc.add(block.value.block.fields.PIN);
      }
      if (block.body) collectUsage(block.body);
    }
  };
  collectUsage(parsedBody.blocks);
  if (
    !sameSet(used.outputs, setup.outputs)
    || !sameSet(used.inputs, setup.inputs)
    || !sameSet(used.pwm, setup.pwm)
    || !sameSet(used.adc, setup.adc)
    || used.keyboard !== setup.keyboard
    || used.mouse !== setup.mouse
    || used.media !== setup.media
  ) {
    throw new Error("The code.py setup does not match the program blocks this reader supports.");
  }

  const expectedImports = new Set(["import board", "import digitalio", "import time"]);
  if (setup.pwm.size) expectedImports.add("import pwmio");
  if (setup.adc.size) expectedImports.add("import analogio");
  if (setup.keyboard || setup.mouse || setup.media) expectedImports.add("import usb_hid");
  if (setup.keyboard) {
    expectedImports.add("from adafruit_hid.keyboard import Keyboard");
    expectedImports.add("from adafruit_hid.keycode import Keycode");
  }
  if (setup.mouse) expectedImports.add("from adafruit_hid.mouse import Mouse");
  if (setup.media) {
    expectedImports.add("from adafruit_hid.consumer_control import ConsumerControl");
    expectedImports.add("from adafruit_hid.consumer_control_code import ConsumerControlCode");
  }
  if (!sameSet(importSet, expectedImports)) {
    throw new Error("The code.py imports do not match the program blocks this reader supports.");
  }

  return parsedBody.blocks;
}

function createImportedBlock(spec) {
  const block = workspace.newBlock(spec.type);
  for (const [field, value] of Object.entries(spec.fields || {})) {
    block.setFieldValue(value, field);
  }
  block.initSvg();
  if (spec.value) {
    const valueBlock = createImportedBlock(spec.value.block);
    block.getInput(spec.value.input).connection.connect(valueBlock.outputConnection);
  }
  if (spec.body && spec.body.length) {
    const firstBodyBlock = createImportedChain(spec.body);
    block.getInput("BODY").connection.connect(firstBodyBlock.previousConnection);
  }
  return block;
}

function createImportedChain(specs) {
  let first = null;
  let previous = null;
  for (const spec of specs) {
    const block = createImportedBlock(spec);
    if (previous) previous.nextConnection.connect(block.previousConnection);
    else first = block;
    previous = block;
  }
  return first;
}

function refreshPreview() {
  pythonPreview.value = generatedProgram();
  manualCodeEdited = false;
}

pythonPreview.addEventListener("input", () => {
  manualCodeEdited = true;
});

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
    if (!manualCodeEdited) refreshPreview();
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
  readPicoButton.disabled = true;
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
    readPicoButton.disabled = !circuitPythonDirectory;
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
    await writable.write(pythonPreview.value);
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
    readPicoButton.disabled = !circuitPythonDirectory;
  }
});

document.getElementById("generate-code-button").addEventListener("click", () => {
  refreshPreview();
  setMessage("Code regenerated from the blocks.");
});

readPicoButton.addEventListener("click", async () => {
  if (!circuitPythonDirectory) return;
  readPicoButton.disabled = true;
  selectDriveButton.disabled = true;
  uploadButton.disabled = true;
  try {
    const codeFile = await circuitPythonDirectory.getFileHandle("code.py");
    const source = await (await codeFile.getFile()).text();
    const importedBlocks = importGeneratedProgram(source);
    if (
      (workspace.getAllBlocks(false).length || manualCodeEdited)
      && !window.confirm("Replace the current workspace and code editor with blocks read from CIRCUITPY code.py?")
    ) {
      setMessage("Read from Pico canceled; the workspace and code editor were not changed.");
      return;
    }

    const previousWorkspace = Blockly.serialization.workspaces.save(workspace);
    try {
      workspace.clear();
      const firstBlock = createImportedChain(importedBlocks);
      if (firstBlock) {
        firstBlock.render();
        firstBlock.moveBy(36, 34);
      }
      refreshPreview();
      setMessage("Read code.py from CIRCUITPY. Review the reconstructed blocks before saving.");
    } catch (error) {
      workspace.clear();
      Blockly.serialization.workspaces.load(previousWorkspace, workspace);
      throw error;
    }
  } catch (error) {
    if (error.name === "NotAllowedError") {
      circuitPythonDirectory = null;
      selectDriveButton.textContent = "Select CIRCUITPY";
    }
    if (error.name === "NotFoundError") {
      setMessage("No code.py file was found on the selected CIRCUITPY drive.", true);
    } else {
      setMessage(error.message || "Could not read code.py from CIRCUITPY.", true);
    }
  } finally {
    selectDriveButton.disabled = false;
    readPicoButton.disabled = !circuitPythonDirectory;
    uploadButton.disabled = !circuitPythonDirectory;
  }
});

document.getElementById("copy-button").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(pythonPreview.value);
    button.textContent = "Copied!";
    setMessage("CircuitPython code copied to the clipboard.");
    setTimeout(() => { button.textContent = "Copy code"; }, 1600);
  } catch (error) {
    setMessage(`Could not copy the code: ${error.message}`, true);
  }
});
