"use strict";

const appMessage = document.getElementById("app-message");
const connectButton = document.getElementById("connect-button");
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
const GPIO_PINS = Array.from({ length: 23 }, (_, pin) => pin).concat([26, 27, 28]);
const gpioOptions = () => GPIO_PINS.map((pin) => [String(pin), String(pin)]);
const MAX_SERIAL_OUTPUT_LENGTH = 20000;

function digitalInputName(pin, pull) {
  return `gpio_in_${pin}_${pull.toLowerCase()}`;
}

const picoGenerator = new Blockly.Generator("MicroPython");
picoGenerator.ORDER_ATOMIC = 0;
picoGenerator.ORDER_NONE = 99;
picoGenerator.forBlock.pico_led = (block) =>
  `led.value(${block.getFieldValue("STATE") === "ON" ? "1" : "0"})\n`;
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
picoGenerator.forBlock.pico_digital_write = (block) => {
  const pin = block.getFieldValue("PIN");
  return `gpio_out_${pin}.value(${block.getFieldValue("STATE")})\n`;
};
picoGenerator.forBlock.pico_digital_if = (block, generator) => {
  const pin = block.getFieldValue("PIN");
  const pull = block.getFieldValue("PULL");
  const value = block.getFieldValue("STATE") === "HIGH" ? "1" : "0";
  const body = generator.statementToCode(block, "BODY") || generator.INDENT + "pass\n";
  return `if ${digitalInputName(pin, pull)}.value() == ${value}:\n${body}`;
};
picoGenerator.forBlock.pico_pwm_write = (block) => {
  const pin = block.getFieldValue("PIN");
  const frequency = block.getFieldValue("FREQUENCY");
  const duty = Math.round(Number(block.getFieldValue("DUTY")) * 65535 / 100);
  return `pwm_${pin}.freq(${frequency})\npwm_${pin}.duty_u16(${duty})\n`;
};
picoGenerator.forBlock.pico_adc_read = (block, generator) =>
  [`adc_${block.getFieldValue("PIN")}.read_u16()`, generator.ORDER_ATOMIC];
picoGenerator.forBlock.pico_adc_if = (block, generator) => {
  const pin = block.getFieldValue("PIN");
  const threshold = block.getFieldValue("THRESHOLD");
  const body = generator.statementToCode(block, "BODY") || generator.INDENT + "pass\n";
  return `if adc_${pin}.read_u16() > ${threshold}:\n${body}`;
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
      }
    },
    categoryStyles: {
      pico_category: { colour: "#278354" },
      digital_category: { colour: "#3673ad" },
      pwm_category: { colour: "#bd7827" },
      analog_category: { colour: "#7858ad" },
      serial_category: { colour: "#46766f" }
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
    }
  }

  const machineImports = ["Pin"];
  const setup = ['led = Pin("LED", Pin.OUT)'];
  if (digitalOutputPins.size) {
    for (const pin of Array.from(digitalOutputPins).sort((a, b) => Number(a) - Number(b))) {
      setup.push(`gpio_out_${pin} = Pin(${pin}, Pin.OUT)`);
    }
  }
  if (digitalInputs.size) {
    for (const { pin, pull } of Array.from(digitalInputs.values()).sort((a, b) =>
      Number(a.pin) - Number(b.pin) || a.pull.localeCompare(b.pull))) {
      const pullArgument = pull === "NONE" ? "" : `, Pin.PULL_${pull}`;
      setup.push(`${digitalInputName(pin, pull)} = Pin(${pin}, Pin.IN${pullArgument})`);
    }
  }
  if (pwmPins.size) {
    machineImports.push("PWM");
    for (const pin of Array.from(pwmPins).sort((a, b) => Number(a) - Number(b))) {
      setup.push(`pwm_${pin} = PWM(Pin(${pin}))`);
    }
  }
  if (adcPins.size) {
    machineImports.push("ADC");
    for (const pin of Array.from(adcPins).sort((a, b) => Number(a) - Number(b))) {
      setup.push(`adc_${pin} = ADC(${pin})`);
    }
  }

  return `from machine import ${machineImports.join(", ")}\nimport time\n\n${setup.join("\n")}\n\n${blocks || "pass"}\n`;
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
    this.buffer = "";
    this.waiters = [];
    this.reader = null;
    this.writer = null;
    this.readError = null;
    this.inRawRepl = false;
    this.consoleEnabled = false;
    this.onConsoleOutput = null;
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
        if (done) break;
        const text = decoder.decode(value, { stream: true });
        if (this.consoleEnabled && this.onConsoleOutput) {
          this.onConsoleOutput(text);
        }
        if (!this.consoleEnabled || this.waiters.length) this.buffer += text;
        this.resolveWaiters();
      }
    } catch (error) {
      this.readError = error;
      this.rejectWaiters(error);
    } finally {
      this.reader.releaseLock();
    }
  }

  resolveWaiters() {
    for (let index = this.waiters.length - 1; index >= 0; index -= 1) {
      const waiter = this.waiters[index];
      const markerIndex = this.buffer.indexOf(waiter.marker);
      if (markerIndex !== -1) {
        this.buffer = this.buffer.slice(markerIndex + waiter.marker.length);
        this.waiters.splice(index, 1);
        clearTimeout(waiter.timer);
        waiter.resolve();
      }
    }
  }

  rejectWaiters(error) {
    for (const waiter of this.waiters) {
      clearTimeout(waiter.timer);
      waiter.reject(error);
    }
    this.waiters = [];
  }

  waitFor(marker, timeout = 10000) {
    if (this.readError) return Promise.reject(this.readError);
    const markerIndex = this.buffer.indexOf(marker);
    if (markerIndex !== -1) {
      this.buffer = this.buffer.slice(markerIndex + marker.length);
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const waiter = { marker, resolve, reject, timer: null };
      waiter.timer = setTimeout(() => {
        this.waiters = this.waiters.filter((item) => item !== waiter);
        reject(new Error(`Timed out waiting for the Pico (${marker.trim() || "serial response"}).`));
      }, timeout);
      this.waiters.push(waiter);
    });
  }

  async write(text) {
    await this.writer.write(new TextEncoder().encode(text));
  }

  async enterRawRepl() {
    if (this.inRawRepl) return;

    await this.write("\x03");
    await new Promise((resolve) => setTimeout(resolve, 120));
    await this.write("\x03");
    await new Promise((resolve) => setTimeout(resolve, 120));
    this.buffer = "";
    await this.write("\x01");
    await this.waitFor("raw REPL; CTRL-B to exit");
    await this.waitFor(">");
    this.inRawRepl = true;
  }

  async upload(source) {
    this.consoleEnabled = false;
    await this.enterRawRepl();
    this.buffer = "";
    await this.write(`open("main.py", "w").write(${JSON.stringify(source)})\x04`);
    await this.waitFor("OK", 15000);
    await this.waitFor(">", 15000);
    this.buffer = "";
    await this.write("\x02");
    await this.waitFor(">>>", 5000);
    this.inRawRepl = false;
    await this.write("\x04");
    this.consoleEnabled = true;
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

function setMessage(text, isError = false) {
  appMessage.textContent = text;
  appMessage.classList.toggle("error", isError);
}

clearSerialButton.addEventListener("click", () => {
  serialOutput.textContent = "";
});

serialInputForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!connection || !connection.consoleEnabled || !serialInput.value.trim()) return;

  const line = serialInput.value;
  serialInput.value = "";
  serialSendButton.disabled = true;
  try {
    await connection.write(`${line}\r\n`);
  } catch (error) {
    setMessage(`Could not send serial input: ${error.message}`, true);
  } finally {
    serialSendButton.disabled = !connection || !connection.consoleEnabled;
    serialInput.disabled = serialSendButton.disabled;
    if (!serialInput.disabled) serialInput.focus();
  }
});

connectButton.addEventListener("click", async () => {
  if (!("serial" in navigator)) {
    setMessage("Web Serial is not available here. Open PicoProgrammer in Chrome or Edge on localhost or HTTPS.", true);
    return;
  }
  connectButton.disabled = true;
  setMessage("Choose your Pico in the browser's USB device picker.");
  let candidate = null;
  try {
    const port = await navigator.serial.requestPort();
    candidate = new PicoConnection(port);
    candidate.onConsoleOutput = appendSerialOutput;
    await candidate.open();
    await candidate.enterRawRepl();
    connection = candidate;
    connectionStatus.textContent = "Pico connected";
    statusDot.classList.add("connected");
    uploadButton.disabled = false;
    connectButton.textContent = "Connected";
    serialStatus.textContent = "Connected. Send a program to start monitoring.";
    setMessage("Connected. Your blocks are ready to send.");
  } catch (error) {
    if (candidate) {
      try {
        await candidate.close();
      } catch (closeError) {
        console.error("Could not close the Pico serial port after a connection error.", closeError);
      }
    }
    if (error.name === "NotFoundError") {
      setMessage("No serial port was selected. In standalone Chrome or Edge, choose the Pico's USB Serial Device. Close Thonny if it is using the port.", true);
    } else {
      setMessage(error.message || "Could not connect to the Pico.", true);
    }
    connection = null;
    serialStatus.textContent = "Not connected.";
    serialSendButton.disabled = true;
    serialInput.disabled = true;
  } finally {
    connectButton.disabled = false;
  }
});

uploadButton.addEventListener("click", async () => {
  if (!connection) return;
  uploadButton.disabled = true;
  serialSendButton.disabled = true;
  serialInput.disabled = true;
  serialStatus.textContent = "Uploading program...";
  setMessage("Sending main.py to your Pico...");
  try {
    await connection.upload(generatedProgram());
    serialStatus.textContent = "Monitoring Pico output at 115200 baud.";
    setMessage("Program sent and restarted. Your Pico is running main.py.");
  } catch (error) {
    serialStatus.textContent = "Serial monitoring paused until the upload completes.";
    setMessage(error.message || "Could not send the program to your Pico.", true);
  } finally {
    uploadButton.disabled = false;
    serialSendButton.disabled = !connection || !connection.consoleEnabled;
    serialInput.disabled = serialSendButton.disabled;
  }
});

document.getElementById("copy-button").addEventListener("click", async (event) => {
  const button = event.currentTarget;
  try {
    await navigator.clipboard.writeText(generatedProgram());
    button.textContent = "Copied!";
    setMessage("MicroPython code copied to the clipboard.");
    setTimeout(() => { button.textContent = "Copy code"; }, 1600);
  } catch (error) {
    setMessage(`Could not copy the code: ${error.message}`, true);
  }
});
