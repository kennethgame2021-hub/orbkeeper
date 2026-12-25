import type { SoundName } from './sounds';

const MASTER_VOLUME = 0.55;

export class AudioSynth {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private mutedState: boolean;

  constructor(muted = false) {
    this.mutedState = muted;
  }

  get muted(): boolean {
    return this.mutedState;
  }

  unlock(): void {
    if (!this.context) {
      const extendedWindow = window as typeof window & {
        webkitAudioContext?: typeof AudioContext;
      };
      const Ctor = window.AudioContext ?? extendedWindow.webkitAudioContext;
      if (!Ctor) {
        return;
      }
      try {
        this.context = new Ctor();
      } catch {
        return;
      }
      this.master = this.context.createGain();
      this.master.gain.value = this.mutedState ? 0 : MASTER_VOLUME;
      this.master.connect(this.context.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.context);
    }
    if (this.context.state === 'suspended') {
      void this.context.resume();
    }
  }

  setMuted(muted: boolean): void {
    this.mutedState = muted;
    if (this.context && this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, this.context.currentTime, 0.02);
    }
  }

  play(name: SoundName, variant = 0): void {
    if (!this.context || !this.master || this.mutedState) {
      return;
    }
    const start = this.context.currentTime + 0.012;
    switch (name) {
      case 'ui':
        this.tone(620, start, 0.06, 'sine', 0.055, 760);
        break;
      case 'select':
        this.tone(700, start, 0.07, 'triangle', 0.06, 880);
        break;
      case 'rain':
        this.noise(start, 2.4, 'bandpass', 1300, 0.11);
        this.noise(start, 2.4, 'lowpass', 520, 0.055);
        break;
      case 'sun':
        this.tone(392, start, 1.1, 'sine', 0.06);
        this.tone(523.25, start + 0.08, 1.0, 'sine', 0.055);
        this.tone(659.25, start + 0.16, 0.95, 'sine', 0.05);
        break;
      case 'bask': {
        const amount = Number.isFinite(variant) ? Math.min(1, Math.max(0, variant)) : 0;
        const base = 252 + amount * 86;
        this.humSyllable(start, base * 0.96, 0.26, 0.105);
        this.humSyllable(start + 0.31, base * 1.02, 0.24, 0.1);
        this.humSyllable(start + 0.6, base * 1.07, 0.6, 0.13);
        break;
      }
      case 'reward':
        this.tone(783.99, start, 0.14, 'sine', 0.055, 1046.5);
        this.tone(1174.66, start + 0.1, 0.28, 'sine', 0.045);
        break;
      case 'eat':
        this.noise(start, 0.07, 'bandpass', 1500, 0.11, 650);
        this.tone(659.25, start + 0.02, 0.13, 'triangle', 0.08, 880);
        this.tone(987.77, start + 0.1, 0.2, 'sine', 0.065, 1318.51);
        this.tone(1318.51, start + 0.2, 0.24, 'sine', 0.045);
        break;
      case 'lightning':
        this.noise(start, 0.55, 'lowpass', 1800, 0.3, 180);
        this.tone(82, start, 0.5, 'sine', 0.3, 42);
        this.tone(128, start, 0.22, 'sawtooth', 0.07, 52);
        break;
      case 'bless':
        this.tone(659.25, start, 0.5, 'sine', 0.065);
        this.tone(880, start + 0.08, 0.55, 'sine', 0.06);
        this.tone(1108.73, start + 0.16, 0.65, 'sine', 0.055);
        this.tone(1318.51, start + 0.24, 0.75, 'sine', 0.05);
        break;
      case 'reclaim':
        this.tone(196, start, 0.18, 'triangle', 0.11, 130);
        this.noise(start, 0.24, 'lowpass', 900, 0.09, 300);
        this.tone(392, start + 0.16, 0.28, 'sine', 0.055, 523.25);
        break;
      case 'flood':
        this.noise(start, 0.5, 'bandpass', 800, 0.1, 300);
        this.tone(349.23, start + 0.05, 0.3, 'sine', 0.055, 220);
        this.tone(440, start + 0.18, 0.32, 'sine', 0.04, 330);
        break;
      case 'wish':
        this.tone(880, start, 0.12, 'sine', 0.075, 1046.5);
        this.tone(1318.51, start + 0.09, 0.2, 'sine', 0.065);
        break;
      case 'harvest':
        this.tone(587.33, start, 0.1, 'triangle', 0.075, 880);
        this.tone(880, start + 0.08, 0.16, 'sine', 0.06);
        break;
      case 'build':
        this.tone(196, start, 0.16, 'triangle', 0.12, 130);
        this.noise(start, 0.09, 'lowpass', 700, 0.08);
        this.tone(523.25, start + 0.14, 0.22, 'sine', 0.06);
        break;
      case 'upgrade':
        this.tone(523.25, start, 0.18, 'triangle', 0.07);
        this.tone(659.25, start + 0.08, 0.2, 'triangle', 0.07);
        this.tone(783.99, start + 0.16, 0.24, 'triangle', 0.07);
        this.tone(1046.5, start + 0.24, 0.36, 'sine', 0.065);
        break;
      case 'error':
        this.tone(170, start, 0.16, 'sawtooth', 0.06, 120);
        break;
      case 'spawn':
        this.tone(523.25, start, 0.14, 'sine', 0.065, 783.99);
        this.tone(1046.5, start + 0.1, 0.16, 'sine', 0.05);
        break;
      case 'unlock':
        this.tone(659.25, start, 0.2, 'triangle', 0.07);
        this.tone(880, start + 0.09, 0.22, 'triangle', 0.07);
        this.tone(1046.5, start + 0.18, 0.24, 'triangle', 0.07);
        this.tone(1318.51, start + 0.27, 0.42, 'sine', 0.065);
        break;
      default:
        break;
    }
  }

  private createNoiseBuffer(context: AudioContext): AudioBuffer {
    const length = Math.floor(context.sampleRate * 1.2);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) {
      data[index] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private tone(
    frequency: number,
    start: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    endFrequency?: number,
  ): void {
    if (!this.context || !this.master) {
      return;
    }
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== undefined) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), start + duration);
    }
    const attack = Math.min(0.025, duration * 0.25);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope);
    envelope.connect(this.master);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.04);
  }

  private humSyllable(
    start: number,
    baseFrequency: number,
    duration: number,
    gain: number,
  ): void {
    if (!this.context || !this.master) {
      return;
    }
    const context = this.context;
    const end = start + duration;

    const mix = context.createGain();
    mix.gain.value = 0.7;

    const saw = context.createOscillator();
    saw.type = 'sawtooth';
    const body = context.createOscillator();
    body.type = 'triangle';
    for (const oscillator of [saw, body]) {
      oscillator.frequency.setValueAtTime(baseFrequency * 0.94, start);
      oscillator.frequency.exponentialRampToValueAtTime(
        baseFrequency * 1.17,
        start + duration * 0.38,
      );
      oscillator.frequency.exponentialRampToValueAtTime(baseFrequency * 0.89, end);
      oscillator.connect(mix);
    }

    const vibrato = context.createOscillator();
    vibrato.type = 'sine';
    vibrato.frequency.setValueAtTime(5.3, start);
    const vibratoDepth = context.createGain();
    vibratoDepth.gain.setValueAtTime(baseFrequency * 0.014, start);
    vibrato.connect(vibratoDepth);
    vibratoDepth.connect(saw.frequency);
    vibratoDepth.connect(body.frequency);

    const output = context.createGain();
    output.connect(this.master);

    const formants: Array<[number, number, number]> = [
      [340, 4, 1],
      [820, 6.5, 0.36],
      [2380, 9, 0.09],
    ];
    for (const [frequency, quality, level] of formants) {
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(frequency, start);
      filter.Q.setValueAtTime(quality, start);
      const bandGain = context.createGain();
      bandGain.gain.value = level;
      mix.connect(filter);
      filter.connect(bandGain);
      bandGain.connect(output);
    }

    const warmth = context.createBiquadFilter();
    warmth.type = 'lowpass';
    warmth.frequency.setValueAtTime(460, start);
    const warmthGain = context.createGain();
    warmthGain.gain.value = 0.3;
    mix.connect(warmth);
    warmth.connect(warmthGain);
    warmthGain.connect(output);

    const attack = Math.min(0.085, duration * 0.28);
    output.gain.setValueAtTime(0.0001, start);
    output.gain.linearRampToValueAtTime(gain, start + attack);
    output.gain.linearRampToValueAtTime(gain * 0.8, start + duration * 0.5);
    output.gain.linearRampToValueAtTime(gain, start + duration * 0.68);
    output.gain.exponentialRampToValueAtTime(0.0001, end);

    for (const oscillator of [saw, body, vibrato]) {
      oscillator.start(start);
      oscillator.stop(end + 0.08);
    }
  }

  private noise(
    start: number,
    duration: number,
    filterType: BiquadFilterType,
    frequency: number,
    gain: number,
    endFrequency?: number,
  ): void {
    if (!this.context || !this.master || !this.noiseBuffer) {
      return;
    }
    const source = this.context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const filter = this.context.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, endFrequency), start + duration);
    }
    const envelope = this.context.createGain();
    const attack = Math.min(0.06, duration * 0.25);
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(this.master);
    source.start(start);
    source.stop(start + duration + 0.05);
  }
}
