// A quiet share of full volume
const VOLUME = 0.16
// Seconds in which a sound stands for the next of its kind: several in step would add up to one loud one
const AS_ONE = 0.03

interface Note {
  seconds: number
  loudness: number
  delay?: number
}

// One pitch slides into another as the tone fades
interface Tone extends Note {
  wave: OscillatorType
  from: number
  to: number
}

// Noise with the pitches below `above` cut off
interface Noise extends Note {
  above: number
}

// One pitch after another, each sliding to so many times itself
const chime = (
  pitches: number[],
  seconds: number,
  every: number,
  wave: OscillatorType = 'square',
  slide = 1
): Tone[] =>
  pitches.map((pitch, i) => ({
    wave,
    from: pitch,
    to: pitch * slide,
    seconds,
    loudness: 0.35,
    delay: i * every,
  }))

const SOUNDS = {
  slash: [{ above: 2500, seconds: 0.09, loudness: 0.7 }],
  hit: [
    { wave: 'square', from: 220, to: 90, seconds: 0.1, loudness: 0.7 },
    { above: 1200, seconds: 0.06, loudness: 0.5 },
  ],
  hurt: [{ wave: 'sawtooth', from: 180, to: 60, seconds: 0.25, loudness: 0.7 }],
  fire: [
    { above: 600, seconds: 0.18, loudness: 0.5 },
    { wave: 'triangle', from: 500, to: 200, seconds: 0.18, loudness: 0.5 },
  ],
  kill: [
    { wave: 'square', from: 400, to: 80, seconds: 0.22, loudness: 0.5 },
    { above: 900, seconds: 0.15, loudness: 0.4, delay: 0.05 },
  ],
  open: chime([523, 659, 784, 1047], 0.09, 0.07),
  door: [
    { wave: 'triangle', from: 110, to: 70, seconds: 0.6, loudness: 0.8 },
    { above: 300, seconds: 0.5, loudness: 0.25 },
  ],
  heal: [
    { wave: 'square', from: 880, to: 1320, seconds: 0.1, loudness: 0.4 },
    { wave: 'square', from: 1320, to: 1760, seconds: 0.1, loudness: 0.4, delay: 0.08 },
  ],
  roar: [
    { wave: 'sawtooth', from: 120, to: 50, seconds: 0.9, loudness: 0.9 },
    { above: 200, seconds: 0.8, loudness: 0.5 },
  ],
  boom: [
    { above: 100, seconds: 0.4, loudness: 0.8 },
    { wave: 'square', from: 90, to: 40, seconds: 0.4, loudness: 0.6 },
  ],
  tink: [{ wave: 'square', from: 1400, to: 1100, seconds: 0.05, loudness: 0.3 }],
  zap: chime([880, 1175, 1568], 0.08, 0.05, 'triangle', 1.5),
  ward: [
    { wave: 'sine', from: 300, to: 900, seconds: 0.25, loudness: 0.6 },
    { wave: 'triangle', from: 600, to: 1200, seconds: 0.2, loudness: 0.3, delay: 0.05 },
  ],
  blink: [
    { wave: 'sine', from: 1200, to: 200, seconds: 0.2, loudness: 0.5 },
    { above: 3000, seconds: 0.12, loudness: 0.25 },
  ],
  win: chime([392, 523, 659, 784, 659, 784, 1047], 0.14, 0.11),
} satisfies Record<string, (Tone | Noise)[]>

export type SoundId = keyof typeof SOUNDS

// What is started and is to be stopped, and what is heard of it
type Voice = [source: AudioScheduledSourceNode, sound: AudioNode]

function toneOf(context: AudioContext, { wave, from, to, seconds }: Tone, start: number): Voice {
  const voice = context.createOscillator()
  voice.type = wave
  voice.frequency.setValueAtTime(from, start)
  voice.frequency.exponentialRampToValueAtTime(to, start + seconds)
  voice.start(start)
  return [voice, voice]
}

// A second of noise, made once for all that plays it
function hissOf(context: AudioContext) {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
  const samples = buffer.getChannelData(0)
  samples.forEach((_, i) => (samples[i] = Math.random() * 2 - 1))
  return buffer
}

function noiseOf(context: AudioContext, hiss: AudioBuffer, above: number, start: number): Voice {
  const source = context.createBufferSource()
  source.buffer = hiss
  source.loop = true
  const filter = context.createBiquadFilter()
  filter.type = 'highpass'
  filter.frequency.value = above
  // From anywhere in it, or several at once would sound as one loud one
  source.start(start, Math.random())
  return [source, source.connect(filter)]
}

// Chip sounds made as they play, so there is nothing to load
export class Sfx {
  private context: AudioContext | undefined
  private out: GainNode | undefined
  private hiss!: AudioBuffer
  // When each sound began last
  private readonly began = new Map<SoundId, number>()

  constructor(private isOn: boolean) {}

  setOn(isOn: boolean) {
    this.isOn = isOn
    if (isOn) this.unlock()
    // Else the device goes on mixing silence
    else void this.context?.suspend()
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
      this.hiss = hissOf(this.context)
    }
    void this.context.resume()
  }

  destroy() {
    void this.context?.close()
  }

  readonly play = (id: SoundId) => {
    if (!this.isOn || !this.context || !this.out) return
    // A phone suspends it during a call; what is asked of it then would all sound at once afterwards
    if (this.context.state !== 'running') {
      void this.context.resume()
      return
    }
    const { currentTime } = this.context
    if (currentTime - (this.began.get(id) ?? -Infinity) < AS_ONE) return
    this.began.set(id, currentTime)
    const notes: (Tone | Noise)[] = SOUNDS[id]
    for (const note of notes) this.voice(this.context, this.out, note)
  }

  private voice(context: AudioContext, out: AudioNode, note: Tone | Noise) {
    const start = context.currentTime + (note.delay ?? 0)
    const end = start + note.seconds
    const fade = context.createGain()
    fade.gain.setValueAtTime(note.loudness, start)
    // Noise fades in a straight line, or it would be gone too soon
    if ('wave' in note) fade.gain.exponentialRampToValueAtTime(0.001, end)
    else fade.gain.linearRampToValueAtTime(0, end)
    const [source, sound] =
      'wave' in note ? toneOf(context, note, start) : noiseOf(context, this.hiss, note.above, start)
    sound.connect(fade).connect(out)
    source.stop(end + 0.02)
  }
}
