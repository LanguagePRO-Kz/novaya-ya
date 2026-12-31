// Музыка создаётся прямо в браузере: 40 секунд, которые бесшовно повторяются. Чужих записей здесь нет.
const MUSIC = [['none', 'Без музыки'], ['pad', 'Тёплое облако'], ['piano', 'Ночное пианино'], ['harp', 'Арфа'], ['flute', 'Флейта на рассвете'], ['bowls', 'Поющие чаши'], ['bells', 'Колокольчики'], ['space', 'Глубокий космос'], ['waves', 'Морские волны'], ['rain', 'Тихий дождь'], ['forest', 'Утренний лес']];
const bake = (() => {
  const L = 40, TAIL = 12, SR = 32000; let last = {};
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  async function make(kind) {
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, c = new O(2, (L + TAIL) * SR, SR);
    let seed = 7 + kind.length * 31; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const dry = c.createGain(), wet = c.createGain(), rev = c.createConvolver(), ir = c.createBuffer(2, SR * 3, SR);
    for (let h = 0; h < 2; h++) { const d = ir.getChannelData(h); for (let i = 0; i < d.length; i++) d[i] = (rnd() * 2 - 1) * (1 - i / d.length) ** 3; }
    rev.buffer = ir; dry.connect(c.destination); dry.connect(rev).connect(wet).connect(c.destination); dry.gain.value = .6; wet.gain.value = .35;
    const pan = p => { if (!c.createStereoPanner) return dry; const n = c.createStereoPanner(); n.pan.value = p; n.connect(dry); return n; };
    // нота: частота, начало, длительность, громкость, атака, форма, место в стерео
    const note = (f, t, dur, v, at = .01, type = 'sine', p = 0, vib = 0) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f;
      if (vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 4.6; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(vib, t + dur * .5); l.connect(lg).connect(o.frequency); l.start(t); l.stop(t + dur); }
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + at);
      if (at < .2) { g.gain.exponentialRampToValueAtTime(v * .002, t + dur - .05); g.gain.linearRampToValueAtTime(0, t + dur); } else { g.gain.setValueAtTime(v, t + dur * .55); g.gain.linearRampToValueAtTime(0, t + dur); }
      o.connect(g).connect(pan(p)); o.start(t); o.stop(t + dur + .02);
    };
    const noise = (type, f, v, swell = 0, brown = false) => {
      const n = (L + TAIL) * SR, b = c.createBuffer(2, n, SR);
      for (let h = 0; h < 2; h++) { const d = b.getChannelData(h); let l = 0; for (let i = 0; i < n; i++) { const w = rnd() * 2 - 1; l = (l + .02 * w) / 1.02; d[i] = brown ? l * 3.5 : w; } }
      const s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(), e = c.createGain(); s.buffer = b; q.type = type; q.frequency.value = f; g.gain.value = v;
      if (swell) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = swell / L; lg.gain.value = v * .7; l.connect(lg).connect(g.gain); l.start(); }
      const up = Float32Array.from({length: 64}, (_, i) => Math.sin(i / 63 * Math.PI / 2)); e.gain.setValueAtTime(0, 0); e.gain.setValueCurveAtTime(up, 0, TAIL); e.gain.setValueCurveAtTime(up.slice().reverse(), L, TAIL - .01);
      s.connect(q).connect(g).connect(e).connect(c.destination); s.start();
    };
    const pad = (chords, v, type = 'triangle') => chords.forEach((ch, i) => ch.forEach((m, k) => [-.5, .5].forEach(d => note(hz(m) + d, i * L / chords.length, L / chords.length + 6, v / ch.length, 4, k % 2 ? 'sine' : type, d * (.3 + k * .2)))));
    const CH = [[48, 55, 64, 71], [45, 52, 60, 67], [41, 53, 60, 69], [43, 55, 62, 69]], PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79];
    const pick = a => a[Math.floor(rnd() * a.length)];
    const key = (m, t, v, p = 0) => [1, 2, 3, 4].forEach(h => note(hz(m) * h, t, 6.5 / h ** .6, v / h ** 1.9, .012, 'sine', p));
    ({
      pad() { pad(CH, .5); },
      piano() { CH.forEach((ch, i) => { key(ch[0], i * 10, .4, -.2); key(ch[1], i * 10 + .06, .2, -.1); [1.5, 3, 4.5, 6.5, 8].forEach(d => rnd() < .85 && key(pick(ch.slice(1)) + 12, i * 10 + d + rnd() * .12, .2 + rnd() * .08, rnd() * .6 - .1)); }); },
      harp() { pad(CH, .12, 'sine'); CH.forEach((ch, i) => { const up = [...ch, ch[1] + 12, ch[2] + 12, ch[3] + 12, ch[2] + 12, ch[1] + 12]; up.forEach((m, k) => { const t = i * 10 + k * 1.05 + rnd() * .05; note(hz(m), t, 4, .32, .006, 'triangle', k / 8 - .4); note(hz(m) * 2, t, 2, .07, .006, 'sine', k / 8 - .4); }); }); },
      flute() { pad([[48, 55, 60], [45, 52, 60]], .28, 'sine'); [[76, 1, 4.5], [74, 5.5, 3], [72, 8.5, 5], [69, 15, 4], [72, 19, 3], [74, 22, 6], [79, 29, 3.5], [76, 32.5, 3], [72, 35.5, 5]].forEach(([m, t, d]) => { note(hz(m), t, d, .26, .5, 'sine', .1, 3.5); note(hz(m) * 2, t, d, .045, .7, 'sine', .1, 5); }); },
      bowls() { [[196, 0], [146.8, 8], [220, 17], [174.6, 25], [130.8, 32]].forEach(([f, t]) => [[1, .4, 11], [1.004, .3, 11], [2.71, .13, 7], [5.15, .04, 4]].forEach(([k, v, d], i) => note(f * k, t, d, v, .03, 'sine', i % 2 ? .3 : -.3))); },
      bells() { pad(CH, .16, 'sine'); for (let t = .5; t < L; t += 1.3 + rnd() * 2) { const f = hz(pick(PENTA) + 12), p = rnd() * 1.4 - .7; note(f, t, 4.5, .15, .004, 'sine', p); note(f * 2.76, t, 2, .035, .004, 'sine', p); } },
      space() { pad([[36, 48, 55, 60], [38, 45, 57, 62]], .6); [[84, 6], [79, 19], [86, 31]].forEach(([m, t]) => note(hz(m), t, 10, .035, 4, 'sine', rnd() - .5)); noise('lowpass', 260, .16, 2, true); },
      waves() { noise('lowpass', 520, .5, 4, true); noise('bandpass', 1500, .018, 4); },
      rain() { noise('highpass', 2500, .022); noise('lowpass', 700, .1, 2, true); for (let t = 0; t < L; t += .06 + rnd() * .2) note(1400 + rnd() * 2600, t, .1, .012 + rnd() * .03, .002, 'sine', rnd() * 1.6 - .8); },
      forest() { noise('lowpass', 450, .16, 3, true); noise('bandpass', 2600, .004, 2); for (let t = 1; t < L; t += 1.6 + rnd() * 2.6) { const n = 2 + Math.floor(rnd() * 4), f = 2200 + rnd() * 1500, p = rnd() * 1.6 - .8, v = .02 + rnd() * .035; for (let k = 0; k < n; k++) { const s = t + k * .17, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f * (1 + rnd() * .15), s); o.frequency.exponentialRampToValueAtTime(f * (.8 + rnd() * .5), s + .11); g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(v, s + .02); g.gain.linearRampToValueAtTime(0, s + .13); o.connect(g).connect(pan(p)); o.start(s); o.stop(s + .14); } } }
    })[kind]();
    const r = await new Promise((ok, no) => { c.oncomplete = e => ok(e.renderedBuffer); const p = c.startRendering(); p?.catch?.(no); });
    // хвост звучания кладётся на начало, поэтому стыка не слышно; громкость всех вариантов выравнивается
    const out = c.createBuffer(2, L * SR, SR); let sum = 0, top = 0;
    for (let h = 0; h < 2; h++) { const a = r.getChannelData(h), d = out.getChannelData(h); d.set(a.subarray(0, L * SR)); for (let i = 0; i < TAIL * SR; i++) d[i] += a[L * SR + i]; for (let i = 0; i < d.length; i++) { sum += d[i] * d[i]; top = Math.max(top, Math.abs(d[i])); } }
    const k = Math.min(.1 / Math.sqrt(sum / (2 * L * SR)), .8 / top); for (let h = 0; h < 2; h++) { const d = out.getChannelData(h); for (let i = 0; i < d.length; i++) d[i] *= k; }
    return out;
  }
  return kind => last.kind === kind ? last.buf : (last = {kind, buf: make(kind).catch(e => { last = {}; throw e; })}).buf;
})();
