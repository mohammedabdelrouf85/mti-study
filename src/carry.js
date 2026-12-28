import { useEffect, useRef, useState } from 'react';
import { rpc } from './api.js';

// Something that is kept on the device and on the account too, so it goes on from any device (the exam-night map and
// the study plan). rev: the saved copy this one is built on. u: when the student last moved in it. dirty: not saved on
// the account yet. The newest move wins.
// kind: fn (the database call), valid, moves (the parts that are a move of the student), legacy (u of a copy from before
// it was saved on the account), show (what the page gets from a kept copy), leave (mark it to be sent when the page is hidden)
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x);

export function carried(kind) {
  let line = Promise.resolve(); const next = {};   // one call at a time. next: a copy that still waits for its turn is not asked for twice
  const sig = x => x ? stable(kind.moves(x)) : '';
  const kept = (read, key) => {
    let x = null; try { x = JSON.parse(read(key, 'null')); } catch { /* start again */ }
    if (!x || !kind.valid(x)) return null;
    return x.u === undefined ? { ...x, u: kind.legacy(x), rev: 0, dirty: 1 } : x;
  };
  const sync = (key, read, write) => next[key] ||= line = line.then(async () => {
    delete next[key];
    const sent = kept(read, key), got = await rpc(kind.fn, { p_subject: key.split(':')[2], p_state: sent?.dirty ? { ...sent, dirty: undefined } : null }), now = kept(read, key);
    if (!got || !kind.valid(got)) return;
    if (sent?.dirty && got.u === sent.u && sig(got) === sig(sent)) write(key, JSON.stringify({ ...now, rev: got.rev, dirty: sig(now) === sig(sent) ? 0 : 1 }));
    else if (sig(now) === sig(sent) && (!now || now.dirty || now.rev !== got.rev)) write(key, JSON.stringify({ ...got, dirty: 0 }));
  }).catch(() => {});   // no net: the device keeps it, and it is sent the next time

  function useCarried(key, read, write) {
    const [r, put] = useState(null), [ready, setReady] = useState(''), ref = useRef(null), at = useRef(key), soon = useRef(0); ref.current = r; at.current = key;
    const view = () => { const x = key && kept(read, key); return x ? kind.show(x) : null; };
    const pull = () => {
      if (!key) return Promise.resolve(); const was = read(key, '');
      return sync(key, read, write).then(() => { if (at.current !== key || read(key, '') === was) return; const x = view(); if (sig(x) !== sig(ref.current)) put(x); });
    };
    const set = f => put(o => {
      let n = typeof f === 'function' ? f(o) : f; if (!n && !o) return o;   // nothing open: what is kept stays
      const s = kept(read, key), x = n || { steps: [], gone: 1 };
      const v = sig(n) !== sig(o) ? { ...x, u: Date.now(), rev: s?.rev ?? 0, dirty: 1 } : s ? { ...x, u: s.u, rev: s.rev, dirty: s.dirty } : x;
      if (sig(n) !== sig(o)) { clearTimeout(soon.current); soon.current = setTimeout(pull, 1000); }
      write(key, JSON.stringify(v)); return n && v;
    });
    useEffect(() => {
      put(view()); if (!key) return;
      const done = () => setReady(key), late = setTimeout(done, 6000); pull().then(done);   // a weak net does not hold the page for long
      const seen = () => { const x = kept(read, key); if (document.hidden && x && kind.leave?.(x)) write(key, JSON.stringify({ ...x, dirty: 1 })); pull(); };
      document.addEventListener('visibilitychange', seen); addEventListener('online', pull); addEventListener('focus', pull);
      return () => { clearTimeout(late); document.removeEventListener('visibilitychange', seen); removeEventListener('online', pull); removeEventListener('focus', pull); };
    }, [key]);
    return [r, set, pull, ready === key];
  }
  // copies that are still only on this device are sent when the site opens
  const send = (key, read, write) => { if (kept(read, key)?.dirty) sync(key, read, write); };
  return { useCarried, send };
}
