// All sound is synthesised with WebAudio: an engine hum that follows speed, skid noise while
// drifting, and short blips and tones for pickups, boosts, collisions, the countdown and the
// finish fanfare. No audio files. The context is created on the first user gesture.

export function createAudio() {
  const noop = {
    ensure() {},
    update() {},
    pickup() {},
    boost() {},
    thud() {},
    beep() {},
    fanfare() {},
    toggleMute() {
      return false;
    },
  };
  if (typeof window === 'undefined') return noop;
  let ctx = null;
  let master = null;
  let engineGain = null;
  let engineOsc1 = null;
  let engineOsc2 = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = muted ? 0 : 0.15;
        master.connect(ctx.destination);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        engineGain = ctx.createGain();
        engineGain.gain.value = 0;
        engineOsc1 = ctx.createOscillator();
        engineOsc1.type = 'sawtooth';
        engineOsc1.frequency.value = 70;
        engineOsc2 = ctx.createOscillator();
        engineOsc2.type = 'square';
        engineOsc2.frequency.value = 35;
        engineOsc1.connect(filter);
        engineOsc2.connect(filter);
        filter.connect(engineGain);
        engineGain.connect(master);
        engineOsc1.start();
        engineOsc2.start();

        const length = ctx.sampleRate;
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
        const skid = ctx.createBufferSource();
        skid.buffer = buffer;
        skid.loop = true;
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.value = 800;
        band.Q.value = 1;
        skidGain = ctx.createGain();
        skidGain.gain.value = 0;
        skid.connect(band);
        band.connect(skidGain);
        skidGain.connect(master);
        skid.start();
      }
      if (ctx.state === 'suspended') ctx.resume();
    } catch {
      // Sound is a garnish: a failed context never stops the race.
    }
  }

  /** Called every frame: engine pitch follows speed, skid noise follows drifting/off-track. */
  function update(speedRatio, drifting, offTrack) {
    if (!ctx) return;
    const t = ctx.currentTime;
    engineGain.gain.setTargetAtTime(muted ? 0 : 0.04 + speedRatio * 0.06, t, 0.05);
    engineOsc1.frequency.setTargetAtTime(70 + speedRatio * 160, t, 0.05);
    engineOsc2.frequency.setTargetAtTime(35 + speedRatio * 80, t, 0.05);
    skidGain.gain.setTargetAtTime(muted ? 0 : drifting ? 0.12 : offTrack ? 0.05 : 0, t, 0.05);
  }

  function tone(freq, dur, type, vol, when) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol || 0.2, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    ensure,
    update,
    pickup() {
      tone(660, 0.09, 'sine', 0.2);
      tone(880, 0.12, 'sine', 0.2, 0.07);
    },
    boost() {
      tone(220, 0.35, 'sawtooth', 0.12);
      tone(440, 0.3, 'sawtooth', 0.1, 0.05);
      tone(880, 0.25, 'sine', 0.12, 0.1);
    },
    thud() {
      tone(90, 0.25, 'sine', 0.3);
      tone(60, 0.3, 'triangle', 0.25, 0.03);
    },
    /** beep(false) counts down, beep(true) is GO. */
    beep(go) {
      tone(go ? 880 : 440, go ? 0.4 : 0.15, 'square', 0.15);
    },
    fanfare() {
      const notes = [523, 659, 784, 1047];
      notes.forEach((freq, i) => tone(freq, 0.22, 'triangle', 0.22, i * 0.12));
      tone(1319, 0.5, 'triangle', 0.2, 0.5);
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.15;
      return muted;
    },
  };
}
