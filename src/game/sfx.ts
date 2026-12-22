// A quiet share of full volume
const VOLUME = 0.16
const TONE_SECONDS = 0.09

// Chip sounds made by oscillators, so there is nothing to load
export class Sfx {
  private context: AudioContext | undefined
  private out: GainNode | undefined

  constructor(private isOn: boolean) {}

  setOn(isOn: boolean) {
    this.isOn = isOn
    this.unlock()
  }

  // From a press: browsers start no sound without one
  unlock() {
    if (!this.isOn) return
    try {
      this.context ??= new AudioContext()
    } catch {
      // A device without sound plays in silence
      return
    }
    if (!this.out) {
      this.out = this.context.createGain()
      this.out.gain.value = VOLUME
      this.out.connect(this.context.destination)
    }
    void this.context.resume()
  }

  destroy() {
    void this.context?.close()
  }

  // A chest
  open() {
    const pitches = [523, 659, 784, 1047]
    pitches.forEach((pitch, i) => this.tone(pitch, pitch, 0.35, i * 0.07))
  }

  // A cup at the shrine
  heal() {
    this.tone(880, 1320, 0.4)
    this.tone(1320, 1760, 0.4, 0.08)
  }

  // One pitch slides into another as the tone fades
  private tone(from: number, to: number, loudness: number, delay = 0) {
    if (!this.isOn || !this.context || !this.out) return
    // A phone suspends it during a call
    void this.context.resume()
    const start = this.context.currentTime + delay
    const end = start + TONE_SECONDS
    const voice = this.context.createOscillator()
    voice.type = 'square'
    voice.frequency.setValueAtTime(from, start)
    voice.frequency.exponentialRampToValueAtTime(to, end)
    const fade = this.context.createGain()
    fade.gain.setValueAtTime(loudness, start)
    fade.gain.exponentialRampToValueAtTime(0.001, end)
    voice.connect(fade).connect(this.out)
    voice.start(start)
    voice.stop(end + 0.02)
  }
}
