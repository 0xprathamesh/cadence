class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Int16Array(1600);
    this.offset = 0;
  }
  process(inputs) {
    for (const n of inputs[0][0] || []) {
      this.block[this.offset++] = Math.max(-1, Math.min(1, n)) * 32767;
      if (this.offset === 1600) {
        this.port.postMessage(this.block.buffer);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("capture", Capture);
