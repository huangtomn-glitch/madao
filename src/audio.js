// Web Audio：克制型音效 —— 低通呼啸风声 + Sub-bass + 17.5s 金属重击 + 清越刀鸣（带混响衰减）
// 不用刺耳高频振荡器；刀鸣用带指数衰减 + 短混响的声音
export class Sound {
  constructor(){
    this.ctx = null; this.ok = false; this.muted = false; this.lastT = -1;
  }
  async init(){
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ sampleRate: 48000 });
    await this.ctx.resume();
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 6;
    // 混响（用卷积：合成一个指数衰减的噪声脉冲响应）
    this.reverb = c.createConvolver();
    {
      const len = Math.floor(c.sampleRate * 2.2);
      const ir = c.createBuffer(2, len, c.sampleRate);
      for (let ch=0;ch<2;ch++){
        const d = ir.getChannelData(ch);
        for (let i=0;i<len;i++){
          const t = i / c.sampleRate;
          d[i] = (Math.random()*2-1) * Math.exp(-t*3.0) * (1 - t/2.2);
        }
      }
      this.reverb.buffer = ir;
      const wet = c.createGain(); wet.gain.value = 0.22;
      this.reverb.connect(wet).connect(this.master);
    }
    this.master.connect(this.comp).connect(c.destination);

    // ---- 噪声缓冲 ----
    const sr = c.sampleRate, len = sr*4;
    const buf = c.createBuffer(2, len, sr);
    for (let ch=0; ch<2; ch++){
      const d = buf.getChannelData(ch);
      for (let i=0;i<len;i++) d[i] = Math.random()*2-1;
    }
    this.noiseBuf = buf;

    // ---- 风：只保留低通系（不再有 2800Hz 高啸）----
    const mkNoise = (freq, q, gain, type='lowpass')=>{
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain(); g.gain.value = gain;
      src.connect(f).connect(g).connect(this.master); src.start();
      return { src, f, g };
    };
    this.windLow  = mkNoise(140, 0.6, 0.0);
    this.windMid  = mkNoise(360, 0.8, 0.0);
    this.windHigh = mkNoise(820, 0.9, 0.0);
    // 风啸：改为 1.1kHz 低通带，柔和；LFO 幅度小
    {
      const srcWh = c.createBufferSource(); srcWh.buffer=buf; srcWh.loop=true;
      const bp = c.createBiquadFilter(); bp.type='lowpass'; bp.frequency.value=900; bp.Q.value=1.4;
      const gWh = c.createGain(); gWh.gain.value=0;
      const lfo = c.createOscillator(); lfo.frequency.value=0.11; const lfoG = c.createGain(); lfoG.gain.value=320;
      lfo.connect(lfoG).connect(bp.frequency); lfo.start();
      srcWh.connect(bp).connect(gWh).connect(this.master); srcWh.start();
      this.whistle = { g:gWh, bp };
    }
    // ---- 音乐：低音大提琴 drone（低通）----
    this.drone = this._osc('sawtooth', 55, 0.0, true);
    {
      const dl = c.createBiquadFilter(); dl.type='lowpass'; dl.frequency.value=190;
      this.drone.g.disconnect(); this.drone.o.connect(dl).connect(this.drone.g).connect(this.master);
      this.drone.g.gain.value=0;
    }
    // sub-bass（28Hz，仅 17.5s 附近用）
    this.sub = this._osc('sine', 28, 0.0, false);
    // 古筝泛音 / 竖琴（柔和，音量很小）
    this.guzheng = this._osc('triangle', 330, 0.0, false);
    this.harp = this._osc('sine', 494, 0.0, false);
    // 电弧：改为带通 2600Hz 但音量很低（噪声不是振荡器）
    this.arc = mkNoise(2600, 1.8, 0.0, 'bandpass');
    this.ok = true;
  }
  _osc(type, freq, gain, withFilter){
    const c=this.ctx; const o=c.createOscillator(); o.type=type; o.frequency.value=freq;
    const g=c.createGain(); g.gain.value=gain; o.connect(g).connect(this.master); o.start();
    return { o, g };
  }
  // ---------- 一次性事件 ----------
  _burst(when, dur, freqStart, freqEnd, gain, type='sine', pan=0, toReverb=false){
    if (!this.ok) return;
    const c=this.ctx, t=c.currentTime+when;
    const o=c.createOscillator(); o.type=type; o.frequency.setValueAtTime(freqStart,t);
    o.frequency.exponentialRampToValueAtTime(Math.max(freqEnd,1), t+dur);
    const g=c.createGain(); g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(gain, t+Math.min(0.01,dur*0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    const p=c.createStereoPanner(); p.pan.value=pan;
    o.connect(g).connect(p);
    p.connect(this.master);
    if (toReverb) p.connect(this.reverb);
    o.start(t); o.stop(t+dur+0.05);
  }
  _noiseBurst(when, dur, filterType, f0, f1, q, gain, pan=0, toReverb=false){
    if (!this.ok) return;
    const c=this.ctx, t=c.currentTime+when;
    const s=c.createBufferSource(); s.buffer=this.noiseBuf;
    const f=c.createBiquadFilter(); f.type=filterType;
    f.frequency.setValueAtTime(f0,t); f.frequency.exponentialRampToValueAtTime(Math.max(f1,30), t+dur); f.Q.value=q;
    const g=c.createGain(); g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(gain, t+Math.min(0.008,dur*0.1));
    g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    const p=c.createStereoPanner(); p.pan.value=pan;
    s.connect(f).connect(g).connect(p);
    p.connect(this.master);
    if (toReverb) p.connect(this.reverb);
    s.start(t); s.stop(t+dur+0.05);
  }
  // 金属重击（17.5s）：低通噪声 + 低频正弦 + 轻微泛音，不用高频刺耳振荡
  metalHit(when, power=1, pan=0){
    this._burst(when, 0.55, 170, 28, 0.95*power, 'sine', pan, true);
    this._burst(when, 0.22, 430, 70, 0.35*power, 'triangle', pan, false);
    this._noiseBurst(when, 0.55, 'lowpass', 1100, 130, 0.5, 0.75*power, pan, true);
    this._noiseBurst(when+0.02, 0.16, 'bandpass', 2600, 1800, 1.2, 0.28*power, pan, true);
  }
  // 清越刀鸣（带指数衰减 + 混响）
  swordRing(when, base=1, pan=0){
    // 用纯 sine，频率 880~1320（柔和不刺），指数衰减
    this._burst(when, 1.8, 1320*base, 1320*base*0.999, 0.18, 'sine', pan, true);
    this._burst(when, 2.6, 1980*base, 1980*base*0.999, 0.09, 'sine', pan, true);
    this._burst(when, 0.12, 880*base, 880*base, 0.14, 'triangle', pan, true);
  }
  thunder(when, pw=1, pan=0){
    this._noiseBurst(when, 0.5, 'bandpass', 2600, 420, 0.8, 0.5*pw, pan, true);
    this._burst(when, 1.2, 90, 34, 0.5*pw, 'sine', pan, true);
    this._noiseBurst(when+0.05, 2.2, 'lowpass', 700, 80, 0.5, 0.32*pw, pan, true);
  }
  boom(when, pw=1, pan=0){
    this._burst(when, 0.6, 160, 30, 0.9*pw, 'sine', pan, true);
    this._burst(when, 0.25, 420, 60, 0.4*pw, 'square', pan, false);
    this._noiseBurst(when, 0.5, 'lowpass', 900, 120, 0.6, 0.7*pw, pan, true);
  }
  chainBreak(at){
    this._noiseBurst(at, 0.08, 'bandpass', 1400, 2200, 0.8, 0.45, 0, true);
    this._burst(at, 0.25, 900, 300, 0.22, 'triangle', 0, true);
  }
  whoosh(when, dur, f0, f1, g, pan=0){
    this._noiseBurst(when, dur, 'bandpass', f0, f1, 1.2, g, pan, true);
    this._noiseBurst(when+dur*0.15, dur*0.8, 'bandpass', f0*1.3, f1*0.6, 2.0, g*0.5, pan, true);
  }
  // 一次性事件表：时间 → 事件（由 update 按 t 触发）
  _fire(t){
    const evts = [
      [0.2, ()=>this.thunder(0, 0.5, -0.3)],
      [1.2, ()=>this.thunder(0, 0.6, 0.2)],
      [3.0, ()=>this.thunder(0, 0.7, -0.1)],
      [5.1, ()=>this.thunder(0, 0.8, 0.15)],
      [9.5, ()=>{ this.thunder(0, 0.95, 0); this.chainBreak(0.02); this.chainBreak(0.10); }],
      [10.05, ()=>this.whoosh(0, 0.9, 200, 1400, 0.5, 0)],
      [11.0, ()=>this.swordRing(0, 0.9, 0.3)],
      [13.5, ()=>this.thunder(0, 1.0, 0)],
      [14.4, ()=>{ this.whoosh(0, 0.6, 500, 2200, 0.65, -0.2); this.boom(0.15, 0.6, 0); }],
      [15.5, ()=>this.whoosh(0, 0.5, 2200, 300, 0.45, 0.3)],
      [17.5, ()=>{ this.metalHit(0, 1.6, 0); this.thunder(0.05, 1.2, 0); this.boom(0.4, 1.0, 0); }],
      [25.0, ()=>this.swordRing(0, 1.0, 0)],
    ];
    for (const [t0, fn] of evts){
      if (this.lastT < t0 && t >= t0 && t < t0 + 1.5){ fn(); }
    }
  }
  update(t){
    if (!this.ok || this.muted) return;
    const c = this.ctx, now = c.currentTime;
    const tg = (p, v)=> p.setTargetAtTime(v, now, 0.12);
    const cl = (v)=>Math.max(0,Math.min(1,v));
    // 风（低通系）：全程有，但各段有起伏
    const windK = (t<6?0.65 : t<9.4?0.22 : t<13.5?0.62 : t<17.5?0.8 : t<21.5?0.6 : t<25?0.12 : 0.5);
    tg(this.windLow.g.gain,  windK*0.95);
    tg(this.windMid.g.gain,  windK*0.45);
    tg(this.windHigh.g.gain, windK*0.18);
    tg(this.whistle.g.gain,  windK*(0.10 + 0.06*Math.sin(t*1.2)));
    // 风啸频率随段变（低沉轻缓）
    tg(this.whistle.bp.frequency, 620 + windK*420);
    // 低频 drone
    const droneK = (t<9.5?0.10 : t<13.5?0.16 : t<17.5?0.30 : t<18.6?0.46 : t<21.5?0.22 : t<25?0.06 : 0.10);
    tg(this.drone.g.gain, droneK);
    tg(this.drone.o.frequency, 54 + 4*t/32);
    // 古筝/竖琴：很轻
    const gu = (t<6?0.05 : t<9.5?0.08 : t<13.5?0.12 : t<17.5?0.14 : t<21.5?0.09 : 0.04);
    tg(this.guzheng.g.gain, gu);
    tg(this.harp.g.gain, gu*0.55);
    // 电弧噪声：低音量
    const arcK = (t>=9.4&&t<21.5)?0.14:0.0;
    tg(this.arc.g.gain, arcK);
    // sub-bass：只在 17.5 爆发附近（0.9 秒），之后迅速收
    const subK = (t>=17.5 && t<18.5) ? 0.55*Math.exp(-(t-17.5)*1.4) : 0.0;
    tg(this.sub.g.gain, subK);
    // 事件
    this._fire(t);
    this.lastT = t;
  }
  setMuted(m){ this.muted = m; if (this.master) this.master.gain.value = m?0:0.9; }
}
