"use strict";

const appMessage = document.getElementById("app-message");
const connectButton = document.getElementById("connect-button");
const uploadButton = document.getElementById("upload-button");
const connectionStatus = document.getElementById("connection-status");
const statusDot = document.getElementById("status-dot");
const pythonPreview = document.getElementById("python-preview");

const picoGenerator = new Blockly.Generator("MicroPython");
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
    message0: "print %1",
    args0: [{ type: "field_input", name: "MESSAGE", text: "Hello, Pico!" }],
    previousStatement: null,
    nextStatement: null,
    style: "pico_blocks",
    tooltip: "Print a message to the Pico's serial console."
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
      }
    },
    categoryStyles: {
      pico_category: { colour: "#278354" }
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
  return `from machine import Pin\nimport time\n\nled = Pin("LED", Pin.OUT)\n\n${blocks || "pass"}\n`;
}

function refreshPreview() {
  pythonPreview.textContent = generatedProgram();
}

addStarterProgram();
workspace.getToolbox().selectItemByPosition(0);
workspace.addChangeListener((event) => {
  if (!event.isUiEvent) refreshPreview();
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
        this.buffer += decoder.decode(value, { stream: true });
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
    await candidate.open();
    await candidate.enterRawRepl();
    connection = candidate;
    connectionStatus.textContent = "Pico connected";
    statusDot.classList.add("connected");
    uploadButton.disabled = false;
    connectButton.textContent = "Connected";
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
  } finally {
    connectButton.disabled = false;
  }
});

uploadButton.addEventListener("click", async () => {
  if (!connection) return;
  uploadButton.disabled = true;
  setMessage("Sending main.py to your Pico...");
  try {
    await connection.upload(generatedProgram());
    setMessage("Program sent and restarted. Your Pico is running main.py.");
  } catch (error) {
    setMessage(error.message || "Could not send the program to your Pico.", true);
  } finally {
    uploadButton.disabled = false;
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
