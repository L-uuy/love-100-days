export interface ConservatoryAudio {
  unlock(): void;
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  playDoorEnter(): void;
  playFlowerHover(noteIndex: number): void;
  playFlowerBloom(noteIndex: number): void;
  playFinaleChord(): void;
  playCardFlip(): void;
  dispose(): void;
}

const SCALE = [587.33, 659.25, 783.99, 880, 987.77, 1174.66, 1318.51] as const;
const FLOOR = 0.0001;

interface Output {
  context: AudioContext;
  master: GainNode;
}

function note(index: number): number {
  const pitch = Number.isFinite(index) ? Math.trunc(index) : 0;
  return SCALE[((pitch % SCALE.length) + SCALE.length) % SCALE.length];
}

function envelope(gain: AudioParam, start: number, attack: number, duration: number, peak: number): void {
  gain.setValueAtTime(FLOOR, start);
  gain.linearRampToValueAtTime(peak, start + attack);
  gain.exponentialRampToValueAtTime(FLOOR, start + duration);
}

function tone({ context, master }: Output, frequency: number, start: number, duration: number, peak: number, attack = 0.025): void {
  const oscillator = context.createOscillator();
  const voice = context.createGain();
  oscillator.frequency.value = frequency;
  envelope(voice.gain, start, attack, duration, peak);
  oscillator.connect(voice).connect(master);
  oscillator.onended = () => {
    oscillator.disconnect();
    voice.disconnect();
  };
  oscillator.start(start);
  oscillator.stop(start + duration);
}

function chime(output: Output, frequency: number, start: number, duration: number, peak: number): void {
  tone(output, frequency, start, duration, peak);
  tone(output, frequency * 2, start, duration * 0.55, peak * 0.22);
  tone(output, frequency * 3, start, duration * 0.3, peak * 0.065);
}

function breeze({ context, master }: Output, start: number): void {
  const duration = 1.85;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * duration), context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const voice = context.createGain();
  source.buffer = buffer;
  filter.type = 'bandpass';
  filter.Q.value = 0.45;
  filter.frequency.setValueAtTime(430, start);
  filter.frequency.linearRampToValueAtTime(790, start + 0.85);
  filter.frequency.linearRampToValueAtTime(480, start + duration);
  envelope(voice.gain, start, 0.6, duration, 0.038);
  source.connect(filter).connect(voice).connect(master);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    voice.disconnect();
  };
  source.start(start);
}

export function createConservatoryAudio(): ConservatoryAudio {
  let output: Output | undefined;
  let muted = false;
  let disposed = false;
  let lastHover = -Infinity;

  function unlock(): void {
    if (disposed || typeof window === 'undefined') return;
    if (!output) {
      const AudioContextClass = window.AudioContext
        ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;
      try {
        const context = new AudioContextClass();
        const master = context.createGain();
        master.gain.value = muted ? 0 : 0.58;
        master.connect(context.destination);
        output = { context, master };
      } catch {
        return;
      }
    }
    if (output.context.state !== 'running') {
      void output.context.resume().catch(() => undefined);
    }
  }

  return {
    unlock,
    setMuted(value) {
      muted = value;
      if (!output) return;
      const { context, master } = output;
      master.gain.setTargetAtTime(value ? 0 : 0.58, context.currentTime, 0.025);
    },
    isMuted: () => muted,
    playDoorEnter() {
      if (!output || muted) return;
      const start = output.context.currentTime + 0.02;
      // Opening butterfly flutter harp shimmer
      for (const [step, index] of [0, 2, 3, 5, 6].entries()) {
        chime(output, note(index), start + step * 0.22, 1.85, 0.038 - step * 0.003);
      }
      breeze(output, start + 0.15);
      // Warm harmonic reveal bloom timed right as the camera clears the floral bend (~3.6s)
      const revealAt = start + 3.55;
      breeze(output, revealAt - 0.35);
      for (const [step, index] of [0, 2, 4, 6].entries()) {
        chime(output, note(index), revealAt + step * 0.18, 2.4, 0.048);
      }
      tone(output, note(0) / 2, revealAt + 0.2, 2.9, 0.032, 0.4);
    },
    playFlowerHover(noteIndex) {
      if (!output || muted || output.context.state !== 'running') return;
      const now = output.context.currentTime;
      if (now - lastHover < 0.18) return;
      lastHover = now;
      chime(output, note(noteIndex) * 2, now + 0.01, 0.52, 0.016);
    },
    playFlowerBloom(noteIndex) {
      if (!output || muted) return;
      chime(output, note(noteIndex), output.context.currentTime + 0.01, 2.1, 0.13);
    },
    playFinaleChord() {
      if (!output || muted) return;
      const start = output.context.currentTime + 0.02;
      for (const [step, index] of [0, 2, 3, 5, 6].entries()) {
        chime(output, note(index), start + step * 0.16, 2.4, 0.067);
      }
      for (const [step, index] of [0, 2, 3, 5].entries()) {
        tone(output, note(index) / 2, start + 0.8 + step * 0.035, 3.5, 0.042, 0.34);
        tone(output, note(index) * 2, start + 0.85 + step * 0.045, 2.3, 0.012, 0.15);
      }
    },
    playCardFlip() {
      if (!output || muted) return;
      const start = output.context.currentTime + 0.01;
      breeze(output, start);
      tone(output, 1760, start + 0.025, 0.62, 0.012, 0.035);
      tone(output, 2349, start + 0.07, 0.48, 0.007, 0.04);
    },
    dispose() {
      disposed = true;
      if (!output) return;
      const { context, master } = output;
      output = undefined;
      master.disconnect();
      if (context.state !== 'closed') void context.close().catch(() => undefined);
    },
  };
}
