// One popup per visit, the most important first. One exception (Raouf): support follows the update as soon as it is closed.
// A new popup is one more line in POPUPS, at the place its importance gives it,
// and one more kind in the Modal of pages.jsx. It must never open by itself from anywhere else.
// due: gets the student, answers with the kind of the modal to open, or nothing.
import { rpc } from './api.js';
import { toured } from './intro.jsx';
import { allOver } from './closing.jsx';
import { donateDue } from './donate.jsx';
import { newsDue } from './whatsnew.jsx';

const once = (key, value) => { try { if (localStorage.getItem(key) === value) return false; localStorage.setItem(key, value); return true; } catch { return false; } };
// "not seen it yet" on the result question: not again today
const later = (id, s) => { try { return localStorage.getItem(`result-later:${id}:${s}`) === new Date().toDateString(); } catch { return false; } };
// the questions of the server are asked for together, once the first one is needed
let asked = {};
const ask = name => { if (!asked[name]) for (const f of ['exam_ask', 'result_ask', 'hour_ask', 'source_ask']) { asked[f] = rpc(f); asked[f].catch(() => {}); } return asked[name]; };
const POPUPS = [
  me => !toured(me.id) && 'intro',                                                             // the tour of the site
  async me => await newsDue(me) && 'news',                                                     // the big update, once per student
  me => donateDue(me),                                                                         // support the site: once for each account, straight after the update (pages.jsx)
  async () => allOver() && await rpc('closing_ask') === 'new' && 'closing',                    // all finals are over: the closing page
  async () => { const s = await ask('exam_ask'); return s && `after:${s}`; },                  // how did the exam go
  async me => { const s = await ask('result_ask'); return s && !later(me.id, s) && `result:${s}`; },   // the result is out: what did you get
  async () => { const h = await ask('hour_ask'); return h && `hours:${h}`; },                 // 10, 50 or 100 study hours: what helps you study
  async () => await ask('source_ask') && 'source',                                           // where they heard about the site, once
  async me => !await rpc('my_code') && once(`code:${me.id}`, new Date().toDateString()) && 'code',   // a password account without a recovery code: once a day
  me => once(`tip:${me.id}`, new Date().toDateString()) && 'tip',                                 // the tip of the day, the least important
];

// A visit is one tab, until it is left for half an hour. A refresh is the same visit.
const K = id => `popup:${id}`, GAP = 30 * 60e3;
const shown = id => { try { const t = +sessionStorage.getItem(K(id)); return !!t && Date.now() - t < GAP; } catch { return false; } };
export const stillHere = id => { if (shown(id)) mark(id); };
const mark = id => { try { sessionStorage.setItem(K(id), Date.now()); } catch { /* private window */ } };

// the popup to open now, or ''. free() says whether the page can still take one when the answer arrives
export async function popup(me, free) {
  asked = {};
  for (const due of POPUPS) {
    if (shown(me.id) || !free()) return '';
    let kind; try { kind = await due(me); } catch { continue; /* the net, or a database that does not have it yet */ }
    if (kind && !shown(me.id) && free()) { mark(me.id); return kind; }
  }
  return '';
}
