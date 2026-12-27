// The list behind the admin's updates log, read from updates/*.json when the site is built.
// An entry without "at" gets the time its file first reached the branch that is being built, which on main is when it was published.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';

const git = (...a) => { try { return execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return ''; } };
export function list(dir = 'updates') {
  // a shallow copy would give every file the time of its newest commit, so it gives no time at all
  const whole = git('rev-parse', '--is-shallow-repository') === 'false';
  const added = f => (whole && git('log', '--first-parent', '--diff-filter=A', '--format=%cI', '--', f).split('\n').pop()) || null;
  return readdirSync(dir).filter(f => f.endsWith('.json')).flatMap(f => [].concat(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))).map(x => ({ ...x, at: x.at || added(`${dir}/${f}`) })))
    .sort((a, b) => (b.at ? Date.parse(b.at) : Infinity) - (a.at ? Date.parse(a.at) : Infinity));   // newest first
}
export const updates = () => ({ name: 'updates', resolveId: id => id === 'virtual:updates' ? '\0updates' : null, load(id) { if (id === '\0updates') return `export default ${JSON.stringify(list())};`; } });
