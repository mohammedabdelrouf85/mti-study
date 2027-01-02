import { isWritten } from './only.js';
// Finance and Money go chapter by chapter: some cards of a chapter, then written questions of the same chapter (asked by Raouf, 2026-12-30 and 31).
// plan: the six chapters of the revision file, the most important for the exam first. more: the rest of the course, which starts switched off.
export const CHAPTERS = { fin: { plan: ['coc', 'lev', 'tvm', 'wc', 'cb', 'cf'], more: ['ov', 'div', 'hyb'] }, money: { plan: ['ms', 'mc', 'cb', 'comm', 'em', 'debt'], more: ['nat', 'dem', 'fin', 'egy'] } };
// the chapter of each written question. Only places here, no course text. What comes first is the order of the list on the server, not the one here
const OF = {
  fin: {
    tvm: 'e3c4a57f49a0 cd7ee16d7361 a6db770f8a09 d400bcb5d0a1 7039cf3267ed eebd02cf14a9 8ae24893706c db473f5c95c3 31048f60981e 878712edca02 df9bf51f68c8 d673c8a114a6 c2837301e1c5 cf171813dd83 78e4256c5491 fb2a4a4c1f45 cd0a61b702ba 5f5c03d83f49 d7e453d8ce17 ee2957aa6223 9adfc3d3fafb b6034a1dfc1f 8fbf182a8d8a d7538222c7be 70f73345a937 71b92963dd92 2973acb3da76 0d196cc8b55a 410683b4a1c1 ff6f3104bac9 b4d0f94e57fd ec85b55d187c 208552a6a10d ec45f6fc5a30 145e4ef568e6 628a057a1345 ae656c71c91a d530d93bd8c9 92fd35caaa23 b26425a6cda2 aa25a34dec87 874b05f6b03a 861eeff614ef bffed342f65c',
    coc: 'fb85b43960b4 bbecf83f6cb3 0237aaa8c4de bdf0bf87e581 23f5f20ae587 9eead1263314 cdc51547019b ad70969e3817 629bf78f5362 ed84e28eb7a2 55c00bbce6ed 83bb8ba33f1d 93bf5344111d fc8fd54e9cd8 24549336152e 6313272dacd7 2a4e9a560d21 2ed0d7950689 79d9f001f027 ac20654e952a d04f711c6cef 514b7c8aa889 0b974582b027 c802e5725c6e ea418c707819 fcb53d35ea8d 02fbb2eeb917 c68dde9030e7 fafcd852d221',
    wc: '773ee434e92d 676f9faa3124 cb3d18b15d6e 4cf2d7a8a9b0 420443973e06 e6e67504e7db 05c1aa4a734f 836ee9b47baf 2934f29b1c7e 3dcf4117fb9f 9490401f1e62 320c6f1042c1 a4b82eeb5b43 8a39b73f6400 e6375175c0b3 3127b91456c4 48222525f8aa 759735b844f6 c23879efc259 fbdadba396c0 047893c7a71d fe6e2c0d2565 67630f9b570c',
    cb: '7a9329cbd000 4bf7f83f91bd 66df4d609fc4 5ad34979167e 586c0261595c e413b2280771 ec9b6c6c1c0f fd31fa0642d6 71a16841d0ef c2948b5a0f76 26131b473540 5fa62cf6247f 90321a92d8aa 0e636b5bba0a 211c8a8e7b66 03f8b11ef398 b4c49e653ba0 4e1562d8b44c 3e6d2388c155 ce3509879d93 0fe5a6fb8fd8 659527bb12fc 26f4e3ef246c 68529242f6b1 71ae102d1272 0e7fb8880f53 f3bc17d5bba2 344ec9da6b48 6b2cc458b11c',
    cf: '976334b5889c 17143e39e45b 77b6fa8cdf61 e299efe2c60e 422d2ee271de c9217e4c377e e0249fd2f37c ce3a984e302d bfcbf4f17015 9856c1f49580 5cbe5b4b23e1 a98321107b23 799af69887b5 616e50ba0fc9 a2a887f3a030 027f591bacc9 aa1fa7d18137 fe509d5fd9fe 31a52fc9f525 299169b125c8 0308ac2e40b4 b19e112f3b87 06ac433e6a2c 8c1324df2667 e2284ccd3da7 0b93a5d16fec 00bfeaa15143 1c89e30a482c 241d4d088298 be13e769fc93 578ed25e7fb5',
    lev: '1a4311cb7fff 0efcb053f03e da183155189e 5789909ddcd2 29b5ffdb1d8a 73856a873afa aa3ff3f91ef6 68cb6b9b00e4 588f4c21b5c6 624322f88344 a5bf588dab82 22c6475773a1 ad2d97939e8e b9904db814e8 053e0a20b9a2 5bc93a32339f d1e213468c93 5f2f0abec9a0 604d087419ad 0d5ae9370a0c acb1e086a8d2 e1f8aaa06425 ba9e64bace6a 04b6a92b51f1 db39ed3c9146',
    ov: '07c53827f41e 4c38044c65ad 4b34cabe9ca1 aee0488b6901 394dcb352a7d 67cb5e32e498 ebebd8739579 05479437a131 1b542778d5a7 935aeebd8499 9099501209ae 25c0e14ac212 a26fe8a679ae 89ddb606d964 36d80a0b0e04 7fdddfa58191 237428ccbe21 aa03077330af c954bc951c10',
  },
  money: {
    ms: '7ecb6c52c352 fda737663524 6ced65736e55 079590c80b34 af4de75415ec fb293019b1d1 c8cf11552a12 0e6849b98a4d 502c30f3704e 604234e0c75f 72d338a49f8e 2d50cd9c11d8 7cb571049e6c 0f8efc427ca2 f322c04e667f 8b374a1253fc f5532a2b9757 8930610ea819 6bae56cf2995 03d657284295 773202af2dad f2dde1d7e703 6bf08b3cf42d',
    mc: 'f0151180be51 c1054bebc855 4e8a79df35a2 838b68f378f9 376a429af168 9053d6c290cb c109223d39b3 de941df065d9 1ac033d36188 314464932837 600b171422c4 7caa8249e0da f1d586ce2340 2e0e0cad4b0a 51b3b89a96a8',
    cb: '52fe0d6bcfe5 86a2b18f48a6 871a98c7545d 4d42a76116bc 01b9bc9efbc6 4ef5594bbd93 56a4f371e93f 4615afd3e0ae a76ab83b709b 1330e18fef5c 5cd98f150792 6d8b0c7bd28f cf88fa452b49 f38255c369f3 99a5e2662bb3 6a37fabe569e faa17a1ed752 f5c2b05a7b1f fa77b6dc6b9a',
    comm: '008e717799d0 17f9e77ca01a 01c702f0ccd6 d85bbf92cc30 b1378296bf81 65e180ea6750 2014481cc50b c5dd98d8db03 ac42f51030bc d6bc8eed6aa7 69605b0ecfc1 186e4148d82e 366fce215d2f b369c272f0be 9b71ddc9c43a 5afd1e9bed63 2c6bab894ef7 4f162ffe2437 0a008602b3b4 d3a03daa360b',
    em: '820a4dc9153c 01274f6aedb4 dbe1caeccb6a 2e156d004c8e f91792168015 db5898fa6d30 b59e02c38407 8fa60b41ff02 a4aa8305106a 392f74ad66e1',
    debt: '22a6fe8adebe a3649bde2b5d 0496ded5b4d9 2e826d64578c cd769d66ce5d 42b5be1b558a b89c81cf0061 4281587786b0',
    nat: '81c8fdd8aa96 3da146fc2580',
  },
};
const WHERE = new Map(Object.entries(OF).flatMap(([s, o]) => Object.entries(o).flatMap(([t, l]) => l.split(' ').map(id => [`${s}:${id}`, t]))));
export const chapter = id => WHERE.get(id);
export const written = (s, t) => OF[s]?.[t]?.split(' ').length || 0;
// after this many cards comes one written question, outside a plan
export const EVERY = 10;
// subjects where a written question stands in place of the quiz after the cards (the database has the same list: app.card_stop, migration 0096)
export const cardEssay = isWritten;
// the next question to solve in a chapter: a new one first, then the one with the lowest mark. t missing or without questions: from the whole subject
export const nextEssay = (list, t, not = []) => { const free = list.filter(x => !not.includes(x.id)), own = free.filter(x => chapter(x.id) === t), l = own.length ? own : free; return l.find(x => !x.tries && !x.done) || [...l].sort((a, b) => a.best - b.best)[0]; };
// The films as the study plan and the exam night use them (asked by Raouf, 2026-12-30: both start with the films). One item for each problem: the full film
// (files under v3/) and the earlier short one, which are the same problem when they share a written question, or when the new id starts with the old one.
// A problem that has only one of the two shows that one, so a new film takes its place in a plan that is already running. id: the short one's, so it stays the same
export const full = f => f.path.startsWith('v3/');
const T_OF = { npv: 'cb', lawk: 'coc', lawn: 'cb', lawt: 'tvm', lawl: 'lev', lawms: 'ms', lawmc: 'mc' };   // the chapter of a film without a written question (law..: the formulas of one chapter side by side)
// (the database has the same rule: app.film_twins, migration 0098)
export const same = (a, b) => a.id === b.id || a.essays.some(e => b.essays.includes(e)) || !a.essays.length && !b.essays.length && (a.id.startsWith(b.id) || b.id.startsWith(a.id));
export const road = l => {
  const olds = l.filter(f => !full(f)), news = l.filter(full), used = new Set(), out = [];
  for (const f of l) {
    if (used.has(f.id)) continue;
    const old = full(f) ? olds.find(o => !used.has(o.id) && same(f, o)) : f, now = full(f) ? f : news.find(x => !used.has(x.id) && same(x, f));
    [old, now].forEach(x => x && used.add(x.id));
    out.push({ id: (old || f).id, t: f.essays.map(chapter).find(Boolean) || Object.keys(T_OF).filter(k => f.id.startsWith(k)).map(k => T_OF[k])[0] || '', now, old });
  }
  return out;
};
// a problem is done when either of its films is
export const isDone = x => !!(x.now?.done || x.old?.done);
