// The same game.wasm again, in the audio thread, playing its own instruments.
registerProcessor('band', class extends AudioWorkletProcessor {
  constructor({ processorOptions: { bytes, seed } }) {
    super()
    const game = this.game = new WebAssembly.Instance(new WebAssembly.Module(bytes), {}).exports
    game.__wasm_call_ctors?.()
    this.band = game.blood_alloc(game.sound_size(), 16) >>> 0
    this.air = game.blood_alloc(4096, 16) >>> 0
    game.sound_start(this.band, sampleRate, seed)
    this.port.onmessage = ({ data }) => game.sound_cue(this.band, data)
  }
  process(_, [[out]]) {
    const n = Math.min(out.length, 1024)
    this.game.sound_play(this.band, this.air, n)
    out.set(new Float32Array(this.game.memory.buffer, this.air, n))
    return true
  }
})
