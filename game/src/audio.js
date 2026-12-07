// Every sound is synthesised live with WebAudio — oscillators and shaped noise, no files.
// The context starts only after a user gesture (browsers require it), and every call is safe
// to make before that: they no-op until the synth is live.
export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;

  /** Create (or resume) the AudioContext; call on the first keydown / click. */
  function resume() {
    if (!ctx) {
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        master = ctx.createGain();
        master.gain.value = 0.5;
        master.connect(ctx.destination);
        startCrowd();
      } catch {
        ctx = null; // no audio support: play silently
      }
    } else if (ctx.state === 'suspended') {
      ctx.resume();
    }
  }

  /** Filtered noise loop, quiet: the stadium's idle murmur. */
  function startCrowd() {
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * 0.4;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.045;
    src.connect(filter).connect(crowdGain).connect(master);
    src.start();
  }

  /** One shaped burst of noise through a bandpass. */
  function noiseBurst(duration, freq, q, peak, decay) {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(peak, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + decay);
    src.connect(filter).connect(gain).connect(master);
    src.start();
    src.stop(t + duration);
  }

  /** A pure tone with an envelope; the whistle is two of these. */
  function tone(freq, duration, peak, type = 'sine', slideTo = null) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    const t = ctx.currentTime;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.linearRampToValueAtTime(slideTo, t + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(master);
    osc.start();
    osc.stop(t + duration + 0.05);
  }

  return {
    resume,
    /** Short low thump: any strike of the ball. */
    kick() {
      tone(95, 0.09, 0.5, 'sine', 55);
      noiseBurst(0.05, 900, 1, 0.25, 0.05);
    },
    /** Softer click: a pass. */
    pass() {
      tone(180, 0.06, 0.3, 'sine', 120);
      noiseBurst(0.03, 1400, 2, 0.15, 0.03);
    },
    /** Referee: two rising tones. */
    whistle() {
      tone(2350, 0.28, 0.18, 'square');
      setTimeout(() => tone(2800, 0.34, 0.18, 'square'), 300);
    },
    /** Goal: the crowd swells and the murmur lifts for a moment. */
    cheer() {
      if (!ctx || !crowdGain) return;
      const t = ctx.currentTime;
      crowdGain.gain.cancelScheduledValues(t);
      crowdGain.gain.setValueAtTime(crowdGain.gain.value, t);
      crowdGain.gain.linearRampToValueAtTime(0.35, t + 0.25);
      crowdGain.gain.exponentialRampToValueAtTime(0.045, t + 2.4);
      noiseBurst(2.2, 700, 0.6, 0.5, 2.0);
      tone(520, 0.5, 0.12, 'triangle');
      setTimeout(() => tone(660, 0.5, 0.12, 'triangle'), 160);
    },
  };
}
