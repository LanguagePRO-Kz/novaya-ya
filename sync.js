// Синхронизация между устройствами. Всё шифруется кодом до отправки.
const SYNC_URL = 'https://novaya-ya.vadim-obrezkov-1999.workers.dev';
const SYNC = (() => {
  const KEY = 'lepestki:sync', ABC = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', enc = new TextEncoder(), dec = new TextDecoder();
  let st = {}, K = null, run = null, again = false, timer = 0, app = null, msg = '';
  try { st = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const b64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const clean = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), show = c => clean(c).replace(/(.{4})(?=.)/g, '$1-');
  const fresh = () => { let s = ''; while (s.length < 20) { const [x] = crypto.getRandomValues(new Uint8Array(1)); if (x < 240) s += ABC[x % 30]; } return s; };
  async function keys(code) {
    const raw = await crypto.subtle.importKey('raw', enc.encode(code), 'HKDF', false, ['deriveBits']);
    const d = i => crypto.subtle.deriveBits({name: 'HKDF', hash: 'SHA-256', salt: enc.encode('novaya-ya'), info: enc.encode(i)}, raw, 256);
    return {token: hex(await d('token')), aes: await crypto.subtle.importKey('raw', await d('data'), 'AES-GCM', false, ['encrypt', 'decrypt']), mac: await crypto.subtle.importKey('raw', await d('name'), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign'])};
  }
  const id = n => crypto.subtle.sign('HMAC', K.mac, enc.encode(n)).then(hex);
  async function seal(bytes, k) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: enc.encode(k)}, K.aes, bytes)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return o; }
  const open = async (b, k) => new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(k)}, K.aes, b.subarray(12)));
  const sealJ = async (j, k) => b64(await seal(enc.encode(JSON.stringify(j)), k)), openJ = async (s, k) => JSON.parse(dec.decode(await open(un64(s), k)));
  async function call(path, o = {}) {
    const r = await fetch(SYNC_URL + path, {...o, headers: {Authorization: 'Bearer ' + K.token, ...o.headers}});
    if (r.status === 409) { again = true; return null; } if (r.status === 404) return null;
    if (!r.ok) throw Object.assign(new Error('sync'), {status: r.status}); return r;
  }

  // ---------- слияние: у каждого поля своё время, побеждает более позднее ----------
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), base = {};
  const copy = v => v === undefined ? v : JSON.parse(JSON.stringify(v));
  function stamp(name, doc) {
    const old = base[name] || {}, t = doc._t || (doc._t = {}), now = Date.now();
    for (const f of new Set([...Object.keys(old), ...Object.keys(doc)])) if (f !== 'at' && f !== '_t' && !same(old[f], doc[f])) t[f] = now;
    base[name] = copy(doc);
  }
  function merge(a, b, floor = 0) {
    a = a || {}; b = b || {}; const o = {}, t = {}, ta = a._t || {}, tb = b._t || {};
    for (const f of [...new Set([...Object.keys(a), ...Object.keys(b), ...Object.keys(ta), ...Object.keys(tb)])].sort()) {
      if (f === 'at' || f === '_t') continue;
      const x = ta[f] || 0, y = tb[f] || 0, m = Math.max(x, y); if (floor && m <= floor) continue;
      const left = x !== y ? x > y : (a.at || 0) !== (b.at || 0) ? ((a.at || 0) > (b.at || 0) ? f in a || !(f in b) : !(f in b)) : JSON.stringify(a[f] ?? null) >= JSON.stringify(b[f] ?? null), v = (left ? a : b)[f];
      if (v !== undefined) o[f] = v; if (m) t[f] = m;
    }
    return Object.keys(o).length ? {...o, _t: t, at: Math.max(a.at || 0, b.at || 0)} : null;
  }
  const norm = d => { if (!d) return ''; const {at, _t, ...f} = d; return JSON.stringify([Object.keys(f).sort().map(k => [k, f[k]]), Object.keys(_t || {}).sort().map(k => [k, _t[k]])]); };

  // ---------- один проход ----------
  async function docs(list) {
    let seen = false; st.d = st.d || {}; st.fl = st.fl || {};
    for (const x of list.filter(x => x.kind === 'd')) {
      if (st.d[x.k]?.v === x.v) continue; const r = await call('/d/' + x.k); if (!r) continue;
      const j = await openJ(await r.text(), x.k), n = j.n; app.flush(n);
      const fl = Math.max(st.fl[n] || 0, j.fl || 0), was = app.S[n], m = merge(was, j.d, fl); if (fl) st.fl[n] = fl;
      if (m && norm(m) !== norm(j.d)) m.at = Math.max(m.at, (j.d?.at || 0) + 1);
      if (norm(m) !== norm(was)) seen = true;
      app.put(n, m); base[n] = copy(m || undefined); st.d[x.k] = {v: x.v, at: j.d?.at || 0, fl: j.fl || 0}; keep();
    }
    for (const n of new Set([...Object.keys(app.S), ...Object.keys(st.fl)])) {
      if (n === 'sound') continue; app.flush(n); const k = await id(n), d = copy(app.S[n]) || null, fl = st.fl[n] || 0, at = d?.at || 0, o = st.d[k];
      if (o && o.at === at && o.fl === fl) continue;
      const r = await call('/d/' + k + '?v=' + (o?.v || 0), {method: 'PUT', body: await sealJ({n, d, fl}, k)}); if (!r) continue;
      st.d[k] = {v: +await r.text(), at, fl}; keep();
    }
    return seen;
  }
  async function voices(list) {
    let seen = false, bad = ''; const mine = Object.fromEntries((await app.recs()).map(r => [r.id, r])), far = {}; st.rd = st.rd || {};
    for (const x of list.filter(x => x.kind === 'r')) { const m = await openJ(x.m, x.k); far[m.id] = {...x, ...m}; }
    for (const i in far) {
      const f = far[i], l = mine[i], at = l ? when(l) : 0;
      if (!f.has) { if (l && at <= f.at) { await app.recDel(l.id); delete mine[i]; seen = true; } continue; }
      if (at >= f.at || (st.rd[i] || 0) >= f.at) continue;
      msg = 'Получаю запись «' + (f.title || 'голос') + '»'; app.show(); const r = await call('/r/' + f.k); if (!r) continue;
      const b = await open(new Uint8Array(await r.arrayBuffer()), f.k), n = new DataView(b.buffer).getUint32(0), {k, kind, v, m, has, size, type, ...rec} = f;
      await app.recPut({...rec, ...JSON.parse(dec.decode(b.subarray(4, 4 + n))), blob: new Blob([b.subarray(4 + n)], {type})}); mine[i] = rec; seen = true;
    }
    for (const i in mine) {
      const l = mine[i], f = far[i]; if (!l.blob || (f && when(l) <= f.at)) continue;
      if (l.blob.size > 25 * 1024 * 1024 - 50000) { bad = 'Одна запись больше 25 МБ, она останется только на этом устройстве'; continue; }
      msg = 'Отправляю запись «' + (l.title || 'голос') + '»'; app.show(); const k = await id('r:' + i), {blob, uid, ...m} = l;
      const h = enc.encode(JSON.stringify({lines: m.lines})), raw = new Uint8Array(4 + h.length + blob.size); new DataView(raw.buffer).setUint32(0, h.length); raw.set(h, 4); raw.set(new Uint8Array(await blob.arrayBuffer()), 4 + h.length);
      const body = await seal(raw, k);
      await call('/r/' + k + '?v=' + (f?.v || 0), {method: 'PUT', body, headers: {'X-Meta': await sealJ({id: m.id, med: m.med, sec: m.sec, title: m.title, at: when(l), type: blob.type}, k)}});
    }
    for (const i in st.rd) { const f = far[i]; if (!f?.has || f.at >= st.rd[i] || mine[i]?.blob) continue; await call('/r/' + f.k + '?v=' + f.v, {method: 'PUT', body: new Uint8Array(0), headers: {'X-Meta': await sealJ({id: f.id, at: st.rd[i]}, f.k)}}); }
    return [seen, bad];
  }
  const when = r => r.at || (typeof r.id === 'number' ? r.id : 1);
  function now() {
    clearTimeout(timer); if (!st.code || !SYNC_URL || !app) return Promise.resolve();
    if (run) { again = true; return run; }
    return run = (async () => {
      let n = 0;
      try { K = K || await keys(st.code);
        do { again = false; msg = msg || 'Обмениваюсь с другими устройствами'; app.show(); const list = await (await call('/list')).json(); const a = await docs(list), [b, bad] = await voices(list); if (b) await app.recLoad(); if (a || b) app.render(); st.last = Date.now(); keep(); msg = bad; } while (again && ++n < 4);
      } catch (e) { msg = !navigator.onLine || e instanceof TypeError ? 'Нет связи. Отправлю, когда появится интернет' : e.status === 507 ? 'В облаке закончилось место' : 'Не получилось синхронизировать, попробую ещё раз'; }
      run = null; app.show();
    })();
  }
  const soon = (ms = 3000) => { if (!st.code) return; clearTimeout(timer); timer = setTimeout(now, ms); };
  setInterval(() => { if (!document.hidden) now(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) now(); }); addEventListener('online', now);
  return {
    ready: !!SYNC_URL, get on() { return !!st.code; }, get code() { return show(st.code); }, get last() { return st.last; }, get msg() { return msg; }, get busy() { return !!run; }, stamp, merge, norm, now, soon,
    start(a) { app = a; for (const n in a.S) base[n] = copy(a.S[n]); now(); },
    rebase(n, d) { base[n] = copy(d); },
    async create() { st = {code: fresh()}; K = null; keep(); await now(); },
    async join(c) {
      c = clean(c); if (c.length !== 20) return 'В коде должно быть 20 букв и цифр.';
      try { K = await keys(c); const l = await (await call('/list')).json(); if (!l.length) { K = null; return 'По этому коду ничего не нашлось. Проверь буквы и дождись, пока первое устройство закончит отправку.'; } } catch { K = null; return 'Не получилось связаться с облаком. Проверь интернет.'; }
      st = {code: c}; keep(); await now(); return '';
    },
    leave() { st = {}; K = null; msg = ''; keep(); },
    gone(names, ids) { names.forEach(n => { delete base[n]; }); if (!st.code) return; const t = Date.now(); st.fl = st.fl || {}; st.rd = st.rd || {}; names.forEach(n => { st.fl[n] = t; }); ids.forEach(i => { st.rd[i] = t; }); keep(); soon(300); }
  };
})();
