/* مؤثرات صوتية مولّدة بـ Web Audio — بدون موسيقى */
(function () {
  let ctx = null, master = null;
  let muted = false;
  try { muted = localStorage.getItem('b7_muted') === '1'; } catch (e) {}

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain();
      master.gain.value = 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, start, dur, opts) {
    const c = ac(); if (!c || muted) return;
    const o = opts || {};
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, c.currentTime + start);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, c.currentTime + start + dur);
    const peak = o.gain == null ? 0.25 : o.gain;
    g.gain.setValueAtTime(0.0001, c.currentTime + start);
    g.gain.exponentialRampToValueAtTime(peak, c.currentTime + start + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
    osc.connect(g); g.connect(master);
    osc.start(c.currentTime + start);
    osc.stop(c.currentTime + start + dur + 0.02);
  }

  function noiseTick(start, dur, gain, hp) {
    const c = ac(); if (!c || muted) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp || 2000;
    const g = c.createGain(); g.gain.value = gain || 0.2;
    src.connect(f); f.connect(g); g.connect(master);
    src.start(c.currentTime + start);
  }

  let ringTimer = null;

  window.SFX = {
    unlock() { ac(); },
    ctx() { return ac(); },
    isMuted() { return muted; },
    setMuted(v) {
      muted = !!v;
      try { localStorage.setItem('b7_muted', muted ? '1' : '0'); } catch (e) {}
      if (muted) this.ringStop();
    },
    tap()      { tone(1800, 0, 0.03, { gain: 0.05, type: 'triangle' }); },
    key()      { noiseTick(0, 0.035, 0.22, 3200); },
    notif()    { tone(1318.5, 0, 0.22, { gain: 0.16 }); tone(1975.5, 0.11, 0.32, { gain: 0.13 }); },
    add()      { tone(520, 0, 0.09, { gain: 0.16, to: 880, type: 'triangle' }); tone(1046, 0.08, 0.16, { gain: 0.12 }); },
    success()  { tone(880, 0, 0.14, { gain: 0.16 }); tone(1174.7, 0.09, 0.16, { gain: 0.15 }); tone(1760, 0.18, 0.34, { gain: 0.14 }); },
    error()    { tone(220, 0, 0.12, { gain: 0.16, type: 'triangle' }); tone(185, 0.12, 0.16, { gain: 0.14, type: 'triangle' }); },
    accept()   { tone(660, 0, 0.12, { gain: 0.15 }); tone(990, 0.1, 0.28, { gain: 0.15 }); },
    endCall()  { tone(480, 0, 0.18, { gain: 0.12 }); tone(380, 0.2, 0.22, { gain: 0.12 }); },
    sparkle() {
      [2093, 2637, 3136, 2349, 2794].forEach((f, i) => tone(f, i * 0.07, 0.4, { gain: 0.06 }));
      noiseTick(0.05, 0.5, 0.05, 6000);
    },
    // رنين اتصال: نغمة هاتف مزدوجة متقطعة (ليست موسيقى)
    ringStart() {
      this.ringStop();
      const burst = () => {
        if (muted) return;
        for (let i = 0; i < 14; i++) {
          tone(i % 2 ? 1300 : 1100, i * 0.07, 0.065, { gain: 0.09, type: 'sine' });
        }
        for (let i = 0; i < 14; i++) {
          tone(i % 2 ? 1300 : 1100, 1.25 + i * 0.07, 0.065, { gain: 0.09, type: 'sine' });
        }
      };
      burst();
      ringTimer = setInterval(burst, 3600);
    },
    ringStop() { if (ringTimer) { clearInterval(ringTimer); ringTimer = null; } },
    vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }
  };
})();
