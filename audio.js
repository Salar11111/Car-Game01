export function createAudio() {
  let ctx = null;
  let engine = null;
  let filter = null;
  let gain = null;
  let noise = null;

  function ensure() {
    if (ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    ctx = new AudioCtx();
    engine = ctx.createOscillator();
    engine.type = "sawtooth";
    engine.frequency.value = 46;
    filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 240;
    filter.Q.value = 0.7;
    gain = ctx.createGain();
    gain.gain.value = 0;
    engine.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    engine.start();

    const length = Math.floor(ctx.sampleRate * 0.2);
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 2;
  }

  function tone(frequency, seconds, volume) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frequency;
    amp.gain.setValueAtTime(volume, ctx.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + seconds);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + seconds);
  }

  return {
    resume() {
      ensure();
      if (ctx && ctx.state === "suspended") ctx.resume();
    },
    update(speed, throttle) {
      if (!ctx) return;
      const rpm = 42 + Math.abs(speed) * 6.4 + (throttle > 0 ? 28 : 0) + (throttle < 0 ? 10 : 0);
      engine.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
      filter.frequency.setTargetAtTime(180 + Math.abs(speed) * 18, ctx.currentTime, 0.08);
      const volume = 0.008 + Math.min(0.045, Math.abs(speed) * 0.0011) + (throttle !== 0 ? 0.012 : 0);
      gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.06);
    },
    impact(amount) {
      if (!ctx || !noise || amount < 2) return;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      const amp = ctx.createGain();
      amp.gain.value = Math.min(0.35, amount * 0.02);
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 420;
      source.connect(low);
      low.connect(amp);
      amp.connect(ctx.destination);
      source.start();
    },
    chime() {
      tone(523, 0.12, 0.05);
      window.setTimeout(() => tone(784, 0.18, 0.06), 90);
    },
  };
}
