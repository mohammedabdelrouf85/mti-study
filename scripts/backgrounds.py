# Draws the background of each look into src/bg. Usage: python3 scripts/backgrounds.py
# Every tile repeats without a visible edge: what crosses an edge is drawn again on the other side.
import math, os, random
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'bg')

def save(name, w, h, body, extra=''):
    open(os.path.join(OUT, name + '.svg'), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}"{extra}>{body}</svg>')

def around(x, y, r, w, h):   # the places where a drawing of radius r must appear
    return [(x + a, y + b) for a in (-w, 0, w) for b in (-h, 0, h) if -r < x + a < w + r and -r < y + b < h + r]

def spread(n, w, h, gap, rnd):   # points that keep their distance, also over the edges
    pts = []
    for _ in range(6000):
        x, y = rnd.uniform(0, w), rnd.uniform(0, h)
        if all(math.hypot(min(abs(x - a), w - abs(x - a)), min(abs(y - b), h - abs(y - b))) > gap for a, b in pts): pts.append((x, y))
        if len(pts) == n: break
    return pts

def put(shape, x, y, s, a, r, w, h, more=''):
    return ''.join(f'<use href="#{shape}" transform="translate({p:.0f} {q:.0f}) rotate({a:.0f}) scale({s:.2f})"{more}/>' for p, q in around(x, y, r * s, w, h))

def grass(name, dark, lite):
    rnd, w, d = random.Random(4), 256, {dark: '', lite: ''}
    for i in range(620):
        x, y, l, k = rnd.uniform(0, w), rnd.uniform(0, w), rnd.uniform(6, 13), rnd.uniform(-4, 4)
        for p, q in around(x, y, 13, w, w): d[dark if i % 2 else lite] += f'M{p:.0f} {q:.0f}q0-{l / 2:.0f} {k:.0f}-{l:.0f}'
    save(name, w, w, ''.join(f'<path d="{v}" fill="none" stroke="{c}" stroke-width="1.500" stroke-linecap="round" opacity=".5"/>' for c, v in d.items()))
grass('grass', '#0c3d1c', '#2f8449'); grass('grass-light', '#6fb964', '#b6e8a6')
save('lines', 1600, 900, '<g opacity=".62"><g fill="none" stroke="#fff" stroke-width="7"><path d="M34 34h1532v832H34zM800 34v832M34 210h230v480H34M34 330h90v240H34M1566 210h-230v480h230M1566 330h-90v240h90M264 372a92 92 0 0 1 0 156M1336 372a92 92 0 0 0 0 156M34 64a30 30 0 0 0 30-30M1536 34a30 30 0 0 0 30 30M34 836a30 30 0 0 1 30 30M1566 836a30 30 0 0 0-30 30"/><circle cx="800" cy="450" r="130"/></g><g fill="#fff"><circle cx="800" cy="450" r="9"/><circle cx="184" cy="450" r="8"/><circle cx="1416" cy="450" r="8"/></g></g>', ' preserveAspectRatio="xMidYMid slice"')

def board(name, ink, dust, seed=9):   # what a lecture leaves on the blackboard
    rnd, w, h = random.Random(seed), 760, 640
    shapes = ['<ellipse cx="0" cy="-26" rx="34" ry="11"/><path d="M-34-26v46c0 15 68 15 68 0v-46M-34-3c0 15 68 15 68 0"/>',
      '<path d="M-44 34h92M-44 34v-72M-34 20l22-20 18 10 34-40M28-30h13v13"/>',
      '<path d="M-52-20h40v28h-40zM14-20h40v28H14zM-12-6h26M4-13l10 7-10 7"/>',
      '<path d="M-40 26h80L0-36zM-40 26l40-20 40 20M0 6v-42"/>',
      '<circle r="32"/><path d="M0 0v-32M0 0l27 17M0 0l-29 13"/>',
      '<path d="M-46-26h92v54h-92zM-46-8h92M-16-26v54M16-26v54"/>',
      '<path d="M-20-32c-16 0-4 24-20 32 16 8 4 32 20 32M20-32c16 0 4 24 20 32-16 8-4 32-20 32M-8 14L8-14"/>',
      '<path d="M0-36c-30 0-32 38-14 48v12h28v-12c18-10 16-48-14-48zM-9 32H9"/>']
    words = ['x² + y²', 'Σ xᵢ', 'A = L + E', 'NPV', '∫ f(x) dx', 'P × Q', 'SELECT *', 'n!', '√2', 'i = r + 1', '% 25', 'A → B']
    o = f'<g fill="none" stroke="{ink}" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" opacity=".34">'
    pts = spread(20, w, h, 122, rnd); rnd.shuffle(shapes)
    for i, (x, y) in enumerate(pts[:8]):
        a = rnd.uniform(-10, 10); o += ''.join(f'<g transform="translate({p:.0f} {q:.0f}) rotate({a:.0f})">{shapes[i]}</g>' for p, q in around(x, y, 60, w, h))
    o += f'</g><g fill="{ink}" font-family="Caveat,Segoe Print,Comic Sans MS,cursive" font-size="30" text-anchor="middle" opacity=".34">'
    for i, (x, y) in enumerate(pts[8:]):
        a = rnd.uniform(-9, 9); o += ''.join(f'<text transform="translate({p:.0f} {q:.0f}) rotate({a:.0f})">{words[i % 12]}</text>' for p, q in around(x, y, 80, w, h))
    o += '</g>'
    if dust: o += f'<filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="16"/></filter><g stroke="{dust}" stroke-width="34" stroke-linecap="round" opacity=".08" filter="url(#b)"><path d="M120 150l210-40M420 330l220-50M140 500l240-30M480 540l130-26"/></g>'
    save(name, w, h, o)
board('board', '#e9f3ee', '#fff'); board('board-light', '#3b5fc4', '')

def maze(name, wall, dot, big, spr):
    rnd, c, n = random.Random(12), 40, 12; w = c * n
    seen, st, open_ = {(0, 0)}, [(0, 0)], set()
    while st:   # a maze that goes on over the edges
        x, y = st[-1]; nx = [((x + a) % n, (y + b) % n, a, b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)) if ((x + a) % n, (y + b) % n) not in seen]
        if not nx: st.pop(); continue
        X, Y, a, b = rnd.choice(nx); seen.add((X, Y)); st.append((X, Y)); open_.add((x, y, a, b)); open_.add((X, Y, -a, -b))
    d = ''
    for x in range(n):
        for y in range(n):
            if (x, y, 1, 0) not in open_ and rnd.random() < .72: d += f'M{(x + 1) * c} {y * c}v{c}'; d += '' if x < n - 1 else f'M0 {y * c}v{c}'
            if (x, y, 0, 1) not in open_ and rnd.random() < .72: d += f'M{x * c} {(y + 1) * c}h{c}'; d += '' if y < n - 1 else f'M{x * c} 0h{c}'
    o = f'<path d="{d}" fill="none" stroke="{wall}" stroke-width="4" stroke-linecap="square" shape-rendering="crispEdges" opacity=".5"/><path d="' + ''.join(f'M{x * c + 18} {y * c + 18}h4v4h-4z' for x in range(n) for y in range(n)) + f'" fill="{dot}" opacity=".45"/>'
    art = {'heart': ['.11.11.', '1111111', '1111111', '.11111.', '..111..', '...1...'], 'bug': ['..1..1..', '.111111.', '11.11.11', '11111111', '1.1111.1', '..1..1..'], 'key': ['.111....', '1...1111', '1...1..1', '.111....'], 'gem': ['.11111.', '1111111', '.11111.', '..111..', '...1...']}
    for i, (x, y) in enumerate([(1, 2), (6, 1), (10, 4), (3, 6), (8, 8), (1, 10), (5, 10), (11, 11)]):
        a = art[list(art)[i % 4]]; k = 4; ox, oy = x * c + 20 - len(a[0]) * k // 2, y * c + 20 - len(a) * k // 2
        o += f'<path fill="{spr[i % len(spr)]}" opacity=".6" shape-rendering="crispEdges" d="' + ''.join(f'M{ox + p * k} {oy + q * k}h{k}v{k}h-{k}z' for q, row in enumerate(a) for p, z in enumerate(row) if z == '1') + '"/>'
    save(name, w, w, o)
maze('maze', '#4a3bb0', '#ffe14d', '#fff', ['#ff4f9a', '#3fe5d0', '#ffe14d', '#b98bff']); maze('maze-light', '#a9a48f', '#6b6652', '#000', ['#a8123c', '#5a2a9c', '#306230', '#8c5a0c'])

def road(name, a, b):
    rnd, w = random.Random(7), 220; o = ''
    for c, n in ((a, 420), (b, 420)):
        o += f'<path fill="{c}" opacity=".55" d="' + ''.join('M%.0f %.0fh%d v%dh-%dz' % (rnd.uniform(0, w - 3), rnd.uniform(0, w - 3), s, s, s) for s in (rnd.choice((1, 1, 2, 2, 3)) for _ in range(n))) + '"/>'
    save(name, w, w, o)
road('road', '#3b3d42', '#0c0d0f'); road('road-light', '#ffffff', '#a9b4ba')

def flowers(name, cols, leaf, mid, op):
    rnd, w, h = random.Random(21), 560, 560
    o = '<defs><g id="f">' + ''.join(f'<ellipse cy="-17" rx="11" ry="16" transform="rotate({a})"/>' for a in range(0, 360, 72)) + f'<circle r="8" fill="{mid}"/></g><g id="d">' + ''.join(f'<ellipse cy="-15" rx="5" ry="14" transform="rotate({a})"/>' for a in range(0, 360, 36)) + f'<circle r="7" fill="{mid}"/></g><path id="l" d="M0 0C-12-10-12-26 0-38 12-26 12-10 0 0zM0 0v-30"/><circle id="b" r="4"/></defs><g opacity="{op}">'
    pts = spread(58, w, h, 58, rnd)
    for i, (x, y) in enumerate(pts):
        a, s = rnd.uniform(0, 360), rnd.choice((.8, 1, 1.25, 1.5)) if i < 34 else rnd.uniform(.7, 1)
        if i < 34:
            for t in (40, 165): o += put('l', x + 24 * s * math.sin(math.radians(a + t)), y - 24 * s * math.cos(math.radians(a + t)), s * .7, a + t, 40, w, h, f' fill="{leaf}"')
        o += put('fd'[i % 2] if i < 48 else 'b', x, y, s, a, 36, w, h, f' fill="{cols[i % len(cols)]}"')
    save(name, w, h, o + '</g>')
flowers('flowers', ['#a8486c', '#8c3a63', '#c06a72', '#7d3f70'], '#4c6b4d', '#e8b77c', .4); flowers('flowers-light', ['#f3a5b8', '#f7bfa9', '#eb93b4', '#f9c8d3'], '#a9cda2', '#ffe3a0', .55)

def bows(name, a, b, knot, op):
    rnd, w = random.Random(3), 432
    o = f'<defs><g id="b"><path d="M-3 0C-16-20-34-22-34-13v26c0 9 18 7 31-13zM3 0c13-20 31-22 31-13v26c0 9-18 7-31-13zM-5 5l-13 25 10-3 4 9 6-29zM5 5l13 25-10-3-4 9-6-29z"/><circle r="7" fill="{knot}"/></g><g id="p"><ellipse cy="7" rx="11" ry="9"/><ellipse cx="-13" cy="-4" rx="4.500" ry="6"/><ellipse cx="-5" cy="-12" rx="4.500" ry="6"/><ellipse cx="5" cy="-12" rx="4.500" ry="6"/><ellipse cx="13" cy="-4" rx="4.500" ry="6"/></g><path id="h" d="M0 12C-20-2-12-16 0-6 12-16 20-2 0 12z"/></defs><g opacity="{op}">'
    for i, (x, y) in enumerate(spread(22, w, w, 78, rnd)): o += put('bph'[i % 3], x, y, rnd.uniform(.9, 1.2), rnd.uniform(-24, 24), 40, w, w, f' fill="{(a, b)[i % 2]}"')
    save(name, w, w, o + '</g>')
bows('bows', '#e08fb4', '#a58be0', '#ffd0e2', .4); bows('bows-light', '#f29bbd', '#b79cec', '#d9568c', .5)
