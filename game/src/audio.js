// All sound is synthesised with WebAudio — kicks, whistles, bounces and the crowd are
// oscillators and filtered noise, never audio files, so the game stays fully offline.
// The context is created on the first user gesture (a key press or a click on the menu),
// as browsers require. Every function is safe to call before that: it simply stays silent.

export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdFilter = null;
  let excitement = 0;

  /** Create the context and start the crowd loop. Call from any user gesture. */
  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    ctx = new AudioCtor();

    // The crowd: a looped buffer of soft noise through a low-pass filter, always there
    // under the match, swelling when the excitement level rises.
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'lowpass';
    crowdFilter.frequency.value = 420;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.05;
    source.connect(crowdFilter).connect(crowdGain).connect(ctx.destination);
    source.start();
  }

  function tone(freq, freqEnd, seconds, type, volume, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + seconds);
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  function noiseBurst(seconds, volume, freq, delay = 0) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(t0);
  }

  return {
    unlock,
    /** A boot meeting the ball; power 0..1 deepens the thump. */
    kick(power) {
      tone(150 - power * 60, 45, 0.09 + power * 0.05, 'sine', 0.25 + power * 0.3);
      noiseBurst(0.05, 0.10 + power * 0.12, 900);
    },
    /** The ball bouncing on the turf or clipping a post. */
    bounce(hard) {
      tone(hard ? 320 : 210, 90, 0.06, 'triangle', hard ? 0.22 : 0.10);
    },
    /** A short referee's whistle; call with 2 or 3 for the full-time peeps. */
    whistle(peeps = 1) {
      for (let i = 0; i < peeps; i += 1) {
        tone(2350, 2150, i === peeps - 1 ? 0.42 : 0.16, 'square', 0.06, i * 0.24);
        noiseBurst(0.1, 0.03, 2400, i * 0.24);
      }
    },
    /** The roar when the ball crosses the line, plus a little celebratory arpeggio. */
    goalCheer() {
      excitement = 1;
      noiseBurst(1.4, 0.5, 700);
      noiseBurst(1.1, 0.35, 1200, 0.08);
      tone(392, 392, 0.16, 'triangle', 0.16, 0.05);
      tone(523, 523, 0.16, 'triangle', 0.16, 0.2);
      tone(659, 659, 0.3, 'triangle', 0.18, 0.35);
    },
    /** A menu click. */
    click() {
      tone(660, 520, 0.06, 'sine', 0.15);
    },
    /** The crowd's background level follows the match: 0 calm, 1 in uproar. */
    setExcitement(level) {
      excitement = Math.max(excitement * 0.995, level);
      if (crowdGain && ctx) {
        const target = 0.045 + excitement * 0.16;
        crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.25);
        crowdFilter.frequency.setTargetAtTime(420 + excitement * 900, ctx.currentTime, 0.25);
      }
    },
  };
}
