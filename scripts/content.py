"""Adds the written card files in content/ to the study kit. Usage: python3 -I content.py kit.json out.json content/*.txt"""
import hashlib, json, re, sys
kit, out, files = sys.argv[1], sys.argv[2], sys.argv[3:]
D = json.load(open(kit)); seen = {c['q'][0].lower() for c in D['cards']}; asked = {(q['q'] + q.get('code', '')).lower() for q in D['qs']}; ids = {c['id'] for c in D['cards']} | {q['id'] for q in D['qs']}
bad, links, n = [], [], 0
for f in files:
    for block in re.split(r'^@', open(f, encoding='utf8').read(), flags=re.M)[1:]:
        L = block.strip().split('\n'); t, page, imp = L[0].split(); q = L[5][1:].split('¶') if len(L) == 6 and L[5][0] == '?' else []
        where = f'{f} "{L[1]}"'
        if len(q) != 6: bad.append(where + ' question parts'); continue
        if len({x.lower() for x in q[1:5]}) != 4: bad.append(where + ' same options')
        for x in L[1:5] + q:
            if x.count('^') % 2 or x.count('`') % 2 or not x.strip(): bad.append(where + ' marks: ' + x[:60])
        if L[1].lower() in seen: bad.append(where + ' card repeated')
        if q[0].lower() in asked: bad.append(where + ' question repeated')
        seen.add(L[1].lower()); asked.add(q[0].lower())
        key = 'bk' + hashlib.sha1(L[1].encode()).hexdigest()[:8]; assert key not in ids; ids.add(key); n += 1
        src = 'tsql' if t == 'ts' else 'erd' if page in ('L1', 'B1') else 'nz' if page == '8-9' else 'book'
        base = {'t': t, 'm': int(imp), 'sl': page.lstrip('LB'), 'src': src}
        D['cards'].append({'id': key, **base, 'q': L[1:3], 'a': [L[3].split('¶'), L[4].split('¶')]})
        D['qs'].append({'id': key + 'q', **base, 'q': q[0], 'o': q[1:5], 'e': q[5]}); links.append([key, key + 'q'])
D['own'] = links
print(n, 'new;', len(D['cards']), 'cards;', len(D['qs']), 'questions'); print('\n'.join(bad))
if bad: sys.exit(1)
json.dump(D, open(out, 'w'), ensure_ascii=False)
