// 离线烘焙音频（OfflineAudioContext）：与 src/audio.js 同一套「克制型」参数
// 低通风声 + sub-bass + 17.5s 金属重击 + 带混响的刀鸣；无刺耳高频振荡
import { connect } from "./cdp.mjs";
import { writeFileSync } from "node:fs";
const ROOT = new URL(".", import.meta.url).pathname;
const cdp = await connect(9334);
await cdp.send("Page.enable"); await cdp.send("Runtime.enable");
await cdp.send("Page.navigate", { url: "file://" + ROOT + "index.html" });
for (let i = 0; i < 150; i++) { if (await cdp.evaluate("!!window.__ready").catch(() => false)) break; await new Promise(r => setTimeout(r, 150)); }

const b64 = await cdp.evaluate(`(async () => {
  const SR = 48000, DUR = 32;
  const ctx = new OfflineAudioContext(2, SR * DUR, SR);
  const buf = ctx.createBuffer(2, SR * 4, SR);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const master = ctx.createGain(); master.gain.value = 0.9;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
  const reverb = ctx.createConvolver();
  {
    const len = Math.floor(SR * 2.2);
    const ir = ctx.createBuffer(2, len, SR);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) { const t = i / SR; d[i] = (Math.random() * 2 - 1) * Math.exp(-t * 3.0) * (1 - t / 2.2); }
    }
    reverb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.22;
    reverb.connect(wet).connect(master);
  }
  master.connect(comp).connect(ctx.destination);
  const mkNoise = (freq, q, type = 'lowpass') => {
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(g).connect(master); src.start();
    return { src, f, g };
  };
  const wLow = mkNoise(140, 0.6), wMid = mkNoise(360, 0.8), wHigh = mkNoise(820, 0.9);
  const wWh = (() => {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 900; bp.Q.value = 1.4;
    const g = ctx.createGain(); g.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
    const lg = ctx.createGain(); lg.gain.value = 320;
    lfo.connect(lg).connect(bp.frequency); lfo.start();
    s.connect(bp).connect(g).connect(master); s.start();
    return { g, bp };
  })();
  const drone = (() => {
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 55;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 190;
    const g = ctx.createGain(); g.gain.value = 0;
    o.connect(f).connect(g).connect(master); o.start();
    return { o, g };
  })();
  const sub = (() => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 28;
    const g = ctx.createGain(); g.gain.value = 0;
    o.connect(g).connect(master); o.start();
    return { o, g };
  })();
  const gu = (() => {
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 330;
    const g = ctx.createGain(); g.gain.value = 0;
    o.connect(g).connect(master); o.start();
    return { o, g };
  })();
  const harp = (() => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 494;
    const g = ctx.createGain(); g.gain.value = 0;
    o.connect(g).connect(master); o.start();
    return { o, g };
  })();
  const arc = mkNoise(2600, 1.8, 'bandpass');
  function env(param, points) {
    param.setValueAtTime(0, 0);
    for (const [t, v] of points) param.linearRampToValueAtTime(v, Math.max(0.001, t));
  }
  const WIND = [[0,0.65],[4.5,0.55],[6,0.22],[9.4,0.22],[9.6,0.62],[12.5,0.55],[13.5,0.62],[14,0.75],[15,0.8],[16,0.72],[17,0.55],[17.5,0.6],[18,0.6],[20,0.45],[21.5,0.12],[23,0.1],[25,0.12],[25.5,0.5],[28,0.5],[29,0.45],[32,0.0]];
  env(wLow.g.gain, WIND.map(([t, v]) => [t, v * 0.95]));
  env(wMid.g.gain, WIND.map(([t, v]) => [t, v * 0.45]));
  env(wHigh.g.gain, WIND.map(([t, v]) => [t, v * 0.18]));
  env(wWh.g.gain, WIND.map(([t, v]) => [t, v * 0.12]));
  env(drone.g.gain, [[0,0.10],[5,0.12],[6,0.12],[9.5,0.10],[10.5,0.16],[12.5,0.22],[13.5,0.30],[15.5,0.34],[17,0.34],[17.5,0.46],[18.5,0.28],[20,0.22],[21.5,0.06],[23,0.06],[25,0.06],[26,0.10],[29,0.08],[32,0.0]]);
  env(gu.g.gain, [[0,0.05],[4,0.06],[6,0.07],[9.5,0.08],[10.5,0.10],[12,0.12],[13.5,0.14],[15,0.14],[17,0.12],[17.5,0.14],[19,0.09],[21.5,0.04],[25,0.04],[29,0.03],[32,0.0]]);
  env(harp.g.gain, [[0,0.03],[4,0.03],[6,0.04],[9.5,0.04],[11,0.06],[13,0.08],[15,0.08],[17.5,0.09],[19,0.05],[21.5,0.02],[25,0.02],[29,0.015],[32,0.0]]);
  env(arc.g.gain, [[0,0],[9.4,0],[9.5,0.10],[12,0.14],[13.5,0.24],[15,0.24],[17,0.2],[17.5,0.28],[19,0.16],[21.4,0.04],[21.5,0],[32,0]]);
  sub.g.gain.setValueAtTime(0, 0);
  sub.g.gain.setValueAtTime(0, 17.5);
  sub.g.gain.linearRampToValueAtTime(0.55, 17.52);
  sub.g.gain.setTargetAtTime(0.0, 17.55, 0.45);
  function burst(t, dur, f0, f1, gain, type = 'sine', pan = 0, toRev = false) {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.01, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    o.connect(g).connect(p);
    p.connect(master); if (toRev) p.connect(reverb);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noiseBurst(t, dur, type, f0, f1, q, gain, pan = 0, toRev = false) {
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(f1, 30), t + dur); f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.008, dur * 0.1));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    s.connect(f).connect(g).connect(p);
    p.connect(master); if (toRev) p.connect(reverb);
    s.start(t); s.stop(t + dur + 0.05);
  }
  const thunder = (t, pw = 1, pan = 0) => {
    noiseBurst(t, 0.5, 'bandpass', 2600, 420, 0.8, 0.5 * pw, pan, true);
    burst(t, 1.2, 90, 34, 0.5 * pw, 'sine', pan, true);
    noiseBurst(t + 0.05, 2.2, 'lowpass', 700, 80, 0.5, 0.32 * pw, pan, true);
  };
  const boom = (t, pw = 1, pan = 0) => {
    burst(t, 0.6, 160, 30, 0.9 * pw, 'sine', pan, true);
    burst(t, 0.25, 420, 60, 0.4 * pw, 'triangle', pan, false);
    noiseBurst(t, 0.5, 'lowpass', 900, 120, 0.6, 0.7 * pw, pan, true);
  };
  const metalHit = (t, pw = 1, pan = 0) => {
    burst(t, 0.55, 170, 28, 0.95 * pw, 'sine', pan, true);
    burst(t, 0.22, 430, 70, 0.35 * pw, 'triangle', pan, false);
    noiseBurst(t, 0.55, 'lowpass', 1100, 130, 0.5, 0.75 * pw, pan, true);
    noiseBurst(t + 0.02, 0.16, 'bandpass', 2600, 1800, 1.2, 0.28 * pw, pan, true);
  };
  const swordRing = (t, base = 1, pan = 0) => {
    burst(t, 1.8, 1320 * base, 1320 * base * 0.999, 0.18, 'sine', pan, true);
    burst(t, 2.6, 1980 * base, 1980 * base * 0.999, 0.09, 'sine', pan, true);
    burst(t, 0.12, 880 * base, 880 * base, 0.14, 'triangle', pan, true);
  };
  const chainBreak = (t) => {
    noiseBurst(t, 0.08, 'bandpass', 1400, 2200, 0.8, 0.45, 0, true);
    burst(t, 0.25, 900, 300, 0.22, 'triangle', 0, true);
  };
  const whoosh = (t, dur, f0, f1, g, pan = 0) => {
    noiseBurst(t, dur, 'bandpass', f0, f1, 1.2, g, pan, true);
    noiseBurst(t + dur * 0.15, dur * 0.8, 'bandpass', f0 * 1.3, f1 * 0.6, 2.0, g * 0.5, pan, true);
  };
  thunder(0.2, 0.5, -0.3);
  thunder(1.2, 0.6, 0.2);
  thunder(3.0, 0.7, -0.1);
  thunder(5.1, 0.8, 0.15);
  thunder(9.5, 0.95, 0); chainBreak(9.52); chainBreak(9.60);
  whoosh(10.05, 0.9, 200, 1400, 0.5, 0);
  swordRing(11.0, 0.9, 0.3);
  thunder(13.5, 1.0, 0);
  whoosh(14.4, 0.6, 500, 2200, 0.65, -0.2); boom(14.55, 0.6, 0);
  whoosh(15.5, 0.5, 2200, 300, 0.45, 0.3);
  metalHit(17.5, 1.6, 0); thunder(17.55, 1.2, 0); boom(17.9, 1.0, 0.1);
  swordRing(25.0, 1.0, 0);
  const rendered = await ctx.startRendering();
  const L = rendered.getChannelData(0), R = rendered.getChannelData(1);
  const n = L.length;
  const outBuf = new ArrayBuffer(44 + n * 4);
  const dv = new DataView(outBuf);
  const wr = (off, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(off + i, str.charCodeAt(i)); };
  wr(0, 'RIFF'); dv.setUint32(4, 36 + n * 4, true); wr(8, 'WAVE'); wr(12, 'fmt '); dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true); dv.setUint16(22, 2, true); dv.setUint32(24, 48000, true); dv.setUint32(28, 48000 * 2 * 2, true);
  dv.setUint16(32, 4, true); dv.setUint16(34, 16, true); wr(36, 'data'); dv.setUint32(40, n * 4, true);
  let off = 44;
  for (let i = 0; i < n; i++) {
    dv.setInt16(off, Math.max(-1, Math.min(1, L[i])) * 32767, true); off += 2;
    dv.setInt16(off, Math.max(-1, Math.min(1, R[i])) * 32767, true); off += 2;
  }
  const bytes = new Uint8Array(outBuf);
  let bin = ''; const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(bin);
})()`);
writeFileSync(ROOT + "out/madao_audio.wav", Buffer.from(b64, "base64"));
console.log("wav", (b64.length * 0.75 / 1e6).toFixed(1), "MB");
cdp.close();
