// The mouse pointer of each look: [the usual one, the one over a button]. 32 by 32, the largest size browsers show everywhere.
// Every drawing has a dark line and a white line around it, so it is clear on light and dark pages.
const ARROW = 'M3 3V22.500L8 18.200 11.300 25.400 15.300 23.600 12.100 16.600H18.500Z';
const HAND = 'M10.500 3.200c1.500 0 2.400 1.100 2.400 2.500v7.100c.3-.9 1.100-1.400 2-1.400 1.100 0 1.900.7 2.100 1.700.4-.6 1-.9 1.700-.9 1.100 0 1.900.8 2 1.900.4-.4.9-.6 1.400-.6 1.200 0 2.100.9 2.100 2.200v5.200c0 2.100-.8 3.600-2 4.800H11.700c-1.700-1.500-3.400-3.900-5.500-7.400-.7-1.200-.4-2.300.5-2.800.9-.5 1.800-.2 2.500.6V5.700c0-1.400.9-2.500 2.300-2.500z';
const edge = (d, fill, line, extra = '') => `<path d="${d}" fill="#fff" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="${d}" fill="${fill}" stroke="${line}" stroke-width="1.700" stroke-linejoin="round"/>${extra}`;
const FINGERS = c => `<path d="M12.900 12.500v4.500M17 13.500v3.700M20.700 14.800v3" stroke="${c}" stroke-width="1.200" stroke-linecap="round"/>`;
const cuff = (fill, line) => `<rect x="10" y="25" width="14" height="5" rx="1.500" fill="${fill}" stroke="${line}" stroke-width="1.300"/>`;
const hand = (fill, line, band, extra = '') => edge(HAND, fill, line, FINGERS(line) + cuff(band, line) + extra);

// chalk and pen lie on the diagonal, with the tip at 2,2
const stick = s => `<g transform="translate(2 2) rotate(-45)">${s}</g>`;
const spark = c => `<path d="M14 3.500l4-1.500M12.800 8l4.700 1M3.500 14l-1.500 4M8 12.800l1 4.700" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M14 3.500l4-1.500M12.800 8l4.700 1M3.500 14l-1.500 4M8 12.800l1 4.700" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`;
const chalk = stick('<path d="M-1.500 0h3L3.700 2.500V32h-7.400V4z" fill="#f6d860" stroke="#fff" stroke-width="3.400" stroke-linejoin="round"/><path d="M-1.500 0h3L3.700 2.500V32h-7.400V4z" fill="#f6d860" stroke="#3a3208" stroke-width="1.500" stroke-linejoin="round"/><path d="M-3.700 17h7.400v9h-7.400z" fill="#fffdf2" stroke="#3a3208" stroke-width="1.300"/><path d="M-1.300 6v8" stroke="#fffbe0" stroke-width="1.700" stroke-linecap="round"/>');
const pen = stick('<path d="M0 0L4 9v27h-8V9z" fill="#1f3fa8" stroke="#fff" stroke-width="3.400" stroke-linejoin="round"/><path d="M0 0L4 9v27h-8V9z" fill="#1f3fa8" stroke="#0d1c52" stroke-width="1.500" stroke-linejoin="round"/><path d="M0 0L4 9h-8z" fill="#f3d9a8" stroke="#0d1c52" stroke-width="1.300" stroke-linejoin="round"/><path d="M0 0l1.500 3.500h-3z" fill="#0d1c52"/><path d="M-4 27h8v4h-8z" fill="#b9271b"/><path d="M-1.400 11v14" stroke="#8fa6f0" stroke-width="1.500" stroke-linecap="round"/>');

const ball = '<g transform="translate(23.500 23.500)"><circle r="7" fill="#fff" stroke="#17202a" stroke-width="1.500"/><path d="M0-3l2.900 2.100-1.100 3.400h-3.600L-2.900-.9z" fill="#17202a"/><path d="M0-3v-3.500M2.900-.9L6.200-2M1.800 2.500L4 5.500M-1.800 2.500L-4 5.500M-2.900-.9L-6.200-2" stroke="#17202a" stroke-width="1.200"/></g>';
const flower = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><g fill="#ff8fae" stroke="#8a1f45" stroke-width="1.200">${[0, 72, 144, 216, 288].map(a => `<circle cx="0" cy="-4" r="3.300" transform="rotate(${a})"/>`).join('')}</g><circle r="2.600" fill="#ffd98a" stroke="#8a1f45" stroke-width=".8"/></g>`;
const bow = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="#ff9cc0" stroke="#7a2450" stroke-width="1.400" stroke-linejoin="round"><path d="M0 0C-3-6-9-6.500-9-1.500S-3 5 0 0zM0 0C3-6 9-6.500 9-1.500S3 5 0 0zM-1 1.500L-4.500 7M1 1.500L4.500 7"/><circle r="2.300" fill="#e85f95"/></g>`;
const star = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0-6L1.700-1.900 6-1.600 2.700 1.200 3.700 5.500 0 3.200-3.700 5.500-2.700 1.200-6-1.600-1.700-1.900z" fill="#ffe291" stroke="#2a2355" stroke-width="1.300" stroke-linejoin="round"/>`;
const flag = '<g transform="translate(16 18)"><path d="M0 0h14v10H0z" fill="#fff" stroke="#111" stroke-width="1.400"/><path d="M0 0h3.500v3.300H0zM7 0h3.500v3.300H7zM3.500 3.300H7v3.400H3.500zM10.500 3.300H14v3.400h-3.500zM0 6.700h3.500V10H0zM7 6.700h3.500V10H7z" fill="#111"/></g>';
// a cat's paw: the pointing spot is the top of the two middle toes
const paw = edge('M12 2.600c1.700 0 3 1 3.700 2.500.7-1.500 2-2.500 3.700-2.500 2.700 0 4.300 2.400 4.100 5.300 2.900-.1 4.900 1.800 4.700 4.600-.1 2-1.200 3.500-2.700 4.300.9 1.500 1.400 3.200 1.400 5 0 4.600-4.200 7.200-11.200 7.200S4.500 26.400 4.500 21.800c0-1.800.5-3.500 1.400-5C4.400 16 3.300 14.500 3.200 12.500 3 9.700 5 7.800 7.900 7.900 7.700 5 9.300 2.600 12 2.600z', '#f5b16b', '#4b2a12', '<g fill="#ff8db5"><ellipse cx="12" cy="7.600" rx="2" ry="2.700"/><ellipse cx="19.400" cy="7.600" rx="2" ry="2.700"/><ellipse cx="7" cy="12.600" rx="1.800" ry="2.400"/><ellipse cx="24.400" cy="12.600" rx="1.800" ry="2.400"/><path d="M15.700 14.200c3.700 0 6.300 3.300 6.300 6.200 0 2.400-1.900 3.600-3.700 3.200-1.700-.4-3.500-.4-5.200 0-1.800.4-3.700-.8-3.700-3.200 0-2.900 2.600-6.200 6.300-6.200z"/></g>');

// letters to squares of 2: k line, the others are colours. The white line around the shape is added here
const INK = { k: '#120b33', w: '#fff', c: '#3fe5d0', p: '#ff4f9a' };
const pixels = rows => {
  const at = (x, y) => /[kcp]/.test(rows[y]?.[x] || ''), near = (x, y) => [-1, 0, 1].some(i => [-1, 0, 1].some(j => at(x + i, y + j))); let out = '';
  for (let y = -1; y < 15; y++) for (let x = -1; x < 15; x++) { const p = at(x, y) ? rows[y][x] : near(x, y) ? 'w' : ''; if (p) out += `<path d="M${x * 2 + 2} ${y * 2 + 2}h2v2h-2z" fill="${INK[p]}"/>`; }
  return `<g shape-rendering="crispEdges">${out}</g>`;
};
const pixArrow = pixels(['k', 'kk', 'kck', 'kcck', 'kccck', 'kcccck', 'kccccck', 'kcccccck', 'kccccccck', 'kccccckkkk', 'kcckppk', 'kck.kppk', 'kk..kppk', '.....kk']);
const pixHand = pixels(['..kk', '.kcck', '.kcck', '.kcck', '.kcckkk', '.kcckcckkk', '.kcckcckcckk', 'kkcckcckcckck', 'kckccccccccck', 'kccccccccccck', '.kccccccccck', '..kccccccck', '..kpppppppk', '..kkkkkkkkk']);

const DRAWN = {
  def: [chalk, 2, 2, chalk + spark('#e0a800'), 2, 2],
  note: [pen, 2, 2, pen + spark('#b9271b'), 2, 2],   // the blackboard look in light mode is a notebook
  pitch: [edge(ARROW, '#2b9150', '#0c2b16', ball), 3, 3, hand('#ffe04a', '#17301c', '#2b9150', '<circle cx="16.500" cy="21" r="1.800" fill="#2b9150"/>'), 10, 3],
  arcade: [pixArrow, 2, 2, pixHand, 7, 2],
  race: [edge(ARROW, '#ff7a1f', '#2b1200', flag), 3, 3, hand('#ff8a35', '#2b1200', '#fff', '<path d="M11 25.700h3v1.900h-3zM17 25.700h3v1.900h-3zM14 27.600h3v1.800h-3zM20 27.600h3v1.800h-3z" fill="#111"/>'), 10, 3],
  ward: [edge(ARROW, '#ffb3c6', '#8a1f45', flower(22.500, 23, 1)), 3, 3, hand('#ffe3ea', '#8a1f45', '#7fa37c', flower(24, 24, .85)), 10, 3],
  bow: [edge(ARROW, '#d3b8ff', '#3d2470', bow(21, 23, 1)), 3, 3, paw, 16, 5],
  moon: [edge(ARROW, '#443d99', '#15184a', '<path d="M26.500 16.500A6.500 6.500 0 1 0 30 26.300 5.600 5.600 0 0 1 26.500 16.500z" fill="#ffe291" stroke="#15184a" stroke-width="1.400" stroke-linejoin="round"/>'), 3, 3, hand('#fff6df', '#2a2355', '#443d99', star(24, 9, .95)), 10, 3],
};
const css = (art, x, y, spare) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none">${art}</svg>`)}") ${x} ${y}, ${spare}`;
export function cursors(look, light) {
  const [a, ax, ay, b, bx, by] = DRAWN[look === 'def' && light ? 'note' : look];
  return [css(a, ax, ay, 'default'), css(b, bx, by, 'pointer')];
}
