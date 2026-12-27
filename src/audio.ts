/**
 * A small generative soundscape for the village. Nothing is loaded from the
 * network: plucked strings are synthesized with Karplus–Strong, a soft drone
 * and temple bells sit underneath. Audio only starts from a user gesture.
 */

const PHRASES: readonly (number | null)[][] = [
  [74, null, 76, 74, 71, null, 69, 71, 74, null, 76, 78, 76, 74, 71, null],
  [69, 71, 74, null, 78, 76, 74, 71, 69, null, 66, 69, 71, null, null, null],
  [74, 76, 78, 81, null, 78, 76, 74, 76, null, 74, 71, 69, null, 66, 69],
  [71, 74, 76, 74, null, 71, 69, 66, 64, null, 66, 69, 62, null, null, null],
];

const BEAT = 0.46;

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class VillageSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private pluckIn: AudioNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private nextTime = 0;
  private phraseIndex = 0;
  private readonly buffers = new Map<number, AudioBuffer>();
  private playing = false;
  private disposed = false;

  get isPlaying(): boolean {
    return this.playing;
  }

  get isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof (window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext) === 'function'
    );
  }

  /** Must be called from a user gesture (click / key). */
  async start(): Promise<boolean> {
    if (this.disposed) return false;
    try {
      if (!this.ctx) this.build();
      const ctx = this.ctx;
      const master = this.master;
      if (!ctx || !master) return false;
      if (ctx.state === 'suspended') await ctx.resume();
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
      master.gain.exponentialRampToValueAtTime(0.34, now + 0.9);
      this.playing = true;
      this.nextTime = now + 0.08;
      if (this.timer === null) this.timer = window.setInterval(() => this.tick(), 120);
      return true;
    } catch {
      this.playing = false;
      return false;
    }
  }

  stop(): void {
    this.playing = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    const ctx = this.ctx;
    const master = this.master;
    if (ctx && master) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    }
  }

  async toggle(): Promise<boolean> {
    if (this.playing) {
      this.stop();
      return false;
    }
    return this.start();
  }

  dispose(): void {
    this.disposed = true;
    this.stop();
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    this.pluckIn = null;
    this.buffers.clear();
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (ctx) void ctx.close().catch(() => undefined);
  }

  private build(): void {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) throw new Error('Web Audio không khả dụng.');
    const ctx = new Ctor({ latencyHint: 'playback' });
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.knee.value = 18;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.01;
    limiter.release.value = 0.3;
    master.connect(limiter);
    limiter.connect(ctx.destination);
    this.master = master;

    // Warmth + space: a gentle low-pass and a soft stereo echo for the plucks.
    const warmth = ctx.createBiquadFilter();
    warmth.type = 'lowpass';
    warmth.frequency.value = 5200;
    warmth.Q.value = 0.4;
    const pluckIn = ctx.createGain();
    pluckIn.gain.value = 1;
    pluckIn.connect(warmth);
    warmth.connect(master);

    const delay = ctx.createDelay(1.2);
    delay.delayTime.value = 0.43;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.3;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;
    const wetFilter = ctx.createBiquadFilter();
    wetFilter.type = 'lowpass';
    wetFilter.frequency.value = 2600;
    warmth.connect(delay);
    delay.connect(wetFilter);
    wetFilter.connect(feedback);
    feedback.connect(delay);
    wetFilter.connect(wet);
    wet.connect(master);
    this.pluckIn = pluckIn;

    // Slow drone on D and A, like distant wind through bamboo.
    const droneGain = ctx.createGain();
    droneGain.gain.value = 0.035;
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 300;
    droneGain.connect(droneFilter);
    droneFilter.connect(master);
    for (const [freq, level] of [
      [midiToFreq(38), 0.6],
      [midiToFreq(45), 0.34],
      [midiToFreq(50), 0.22],
    ] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.value = level;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07 + freq * 0.0012;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.22 * level;
      lfo.connect(lfoGain);
      lfoGain.connect(gain.gain);
      osc.connect(gain);
      gain.connect(droneGain);
      osc.start();
      lfo.start();
    }
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  private readonly onVisibility = (): void => {
    const ctx = this.ctx;
    if (!ctx || !this.playing) return;
    if (document.hidden) void ctx.suspend().catch(() => undefined);
    else void ctx.resume().catch(() => undefined);
  };

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.playing || ctx.state !== 'running') return;
    const horizon = ctx.currentTime + 0.35;
    let guard = 0;
    while (this.nextTime < horizon && guard < 8) {
      this.scheduleStep(this.nextTime, this.step);
      this.step++;
      this.nextTime += BEAT;
      if (this.step % 16 === 0) this.phraseIndex = (this.phraseIndex + 1) % PHRASES.length;
      guard++;
    }
    if (this.nextTime < ctx.currentTime - 0.6) this.nextTime = ctx.currentTime + 0.05;
  }

  private scheduleStep(time: number, step: number): void {
    const ctx = this.ctx;
    const pluckIn = this.pluckIn;
    if (!ctx || !pluckIn) return;
    const phrase = PHRASES[this.phraseIndex];
    const note = phrase[step % 16];
    const vel = 0.62 + ((step * 37) % 11) * 0.03;
    if (note !== null) {
      this.pluck(note, time, vel, ((step * 13) % 9) / 9 - 0.5);
    }
    if (step % 16 === 0) {
      // Left-hand root to anchor each phrase.
      const roots = [50, 50, 43, 45];
      this.pluck(roots[this.phraseIndex], time + 0.01, 0.5, -0.1, 3.4);
    }
    if (step % 16 === 8 && (step / 16) % 2 === 0) {
      this.bell((note ?? 74) + 12, time + 0.02, 0.1);
    }
  }

  private pluck(midi: number, time: number, velocity: number, pan: number, duration = 2.7): void {
    const ctx = this.ctx;
    const pluckIn = this.pluckIn;
    if (!ctx || !pluckIn) return;
    const key = Math.round(midi * 100 + duration * 10);
    let buffer = this.buffers.get(key);
    if (!buffer) {
      buffer = this.renderPluck(midi, duration);
      this.buffers.set(key, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = velocity;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = Math.min(6800, 1900 + midi * 42);
    source.connect(tone);
    tone.connect(gain);
    gain.connect(panner);
    panner.connect(pluckIn);
    source.start(time);
    source.stop(time + duration + 0.05);
  }

  private renderPluck(midi: number, duration: number): AudioBuffer {
    const ctx = this.ctx;
    if (!ctx) throw new Error('Audio chưa sẵn sàng.');
    const freq = midiToFreq(midi);
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    const period = Math.max(2, Math.round(sampleRate / freq));
    const ring = new Float32Array(period);
    let seed = Math.round(freq * 17.3) + 91;
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647;
      return (seed & 0x7fffffff) / 2147483647;
    };
    let smooth = 0;
    for (let i = 0; i < period; i++) {
      const white = rand() * 2 - 1;
      smooth = smooth * 0.42 + white * 0.58;
      ring[i] = smooth;
    }
    // Pluck closer to the bridge: thin comb + bright initial burst.
    const pick = Math.floor(period * 0.21);
    for (let i = 0; i < period; i++) {
      ring[i] = ring[i] * 0.74 + ring[(i + pick) % period] * 0.26;
    }
    const brightness = Math.min(0.996, Math.max(0.984, 0.994 - (period / sampleRate) * 0.34));
    let index = 0;
    let previous = ring[0];
    for (let i = 0; i < length; i++) {
      const current = ring[index];
      const next = ring[(index + 1) % period];
      data[i] = current;
      ring[index] = (current * 0.5 + next * 0.5) * brightness + (current - previous) * 0.04;
      previous = current;
      index = (index + 1) % period;
    }
    // Smooth attack and tail so notes never click.
    const attack = Math.floor(sampleRate * 0.004);
    for (let i = 0; i < attack; i++) data[i] *= i / attack;
    const release = Math.floor(sampleRate * 0.3);
    for (let i = 0; i < release; i++) {
      const t = i / release;
      data[length - 1 - i] *= t * t;
    }
    // Normalise to a consistent loudness.
    let peak = 0;
    for (let i = 0; i < length; i += 8) peak = Math.max(peak, Math.abs(data[i]));
    if (peak > 0.0001) {
      const scale = 0.82 / peak;
      for (let i = 0; i < length; i++) data[i] *= scale;
    }
    return buffer;
  }

  private bell(midi: number, time: number, level: number): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const base = midiToFreq(midi);
    const partials = [
      [1, 1],
      [2.76, 0.42],
      [5.4, 0.2],
      [8.93, 0.09],
    ] as const;
    partials.forEach(([ratio, amplitude]) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = base * ratio;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(level * amplitude, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 3.6 / Math.sqrt(ratio));
      osc.connect(gain);
      gain.connect(master);
      osc.start(time);
      osc.stop(time + 3.8);
    });
  }
}
