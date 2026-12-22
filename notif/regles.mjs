/* Qui prévenir, et de quoi. Reprend les calculs de app.js pour ne pas avoir deux versions des tours. */
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('repère introuvable dans app.js'); return src.slice(i, j); };
const lib = new Function(`
  let S = { people: [], tasks: [], log: [] }, claims = {};
  const person = id => S.people.find(p => p.id === id), claimOf = t => claims[t.id]?.due === t.due ? claims[t.id] : null;
  ${cut('/* Dates locales', '/* Données */')}
  ${cut('const str = (x, n)', 'function adopt(')}
  ${cut('/* Présence', '/* Le deal')}
  ${cut('const KIND = [[', 'const pic = ')}
  return { load(d) { S = tidy(d); claims = S.claims; S.tasks.forEach(settle); return S; }, claimOf, person, here, gap, when, low, today, kindOf, SAYS };
`)();
const pick = (l, k) => l[[...k].reduce((a, c) => a + c.charCodeAt(0), 0) % l.length];
const pl = (n, a, b) => n > 1 ? `${n} ${b}` : `1 ${a}`;

/* home : document Firestore ; uid : téléphone ; mgr : gère la maison ; sent : déjà envoyé ; hour : heure de Paris */
export function messages(home, uid, mgr, sent, hour) {
  if (hour < 8 || hour > 21) return [];
  const S = lib.load(home), me = S.members[uid], day = lib.today(), out = [];
  const add = (keys, title, body, tag) => { const k = keys.filter(x => !sent[x]); if (k.length) out.push({ keys: k, title, body, tag }); };
  const mine = me ? S.tasks.filter(t => t.turn === me && lib.gap(t.due) <= 0 && lib.here(lib.person(me), day) && (!lib.claimOf(t) || lib.claimOf(t).ex)) : [];
  // Le rappel : 2 h avant l'heure limite, ou à 17 h
  const now = mine.filter(t => hour >= (t.hour ? Math.max(8, t.hour - 2) : 17)), fresh = now.filter(t => !sent[`r:${t.id}:${day}`]);
  if (fresh.length) {
    const t = fresh[0], say = pick(lib.SAYS[lib.kindOf(t.name)][lib.gap(t.due) < 0 ? 0 : 1], day + t.id);
    add(fresh.map(t => `r:${t.id}:${day}`), fresh.length > 1 ? `${fresh.length} tâches t'attendent` : `${t.name}, ${lib.when(t)}`, `« ${say} »${fresh.length > 1 ? '\n' + fresh.map(t => `${t.name}, ${lib.when(t)}`).join('\n') : ''}`, 'rappel');
  }
  // Dernier appel à 20 h, seulement si le premier rappel est déjà parti avant
  const left = mine.filter(t => sent[`r:${t.id}:${day}`]);
  if (hour >= 20 && left.length) add([`d:${day}`], 'Dernier appel', `${left.map(t => t.name).join(', ')}. Il reste la soirée. Tout est possible.`, 'rappel');
  // Refusé
  S.tasks.filter(t => t.turn === me && t.no && !lib.claimOf(t)).forEach(t => add([`n:${t.id}:${t.due}:${t.no}`], 'Refusé. À refaire.', `${t.name} : l'inspection n'est pas passée.`, `n${t.id}`));
  if (mgr && !S.open) {
    const c = S.tasks.filter(t => lib.claimOf(t) && t.turn !== me), key = t => `c:${t.id}:${t.due}:${lib.claimOf(t).ex ? 'x' : 'o'}:${t.no || 0}`, n = c.filter(t => !sent[key(t)]);
    if (n.length) add(n.map(key), n.length > 1 ? `${n.length} réponses à regarder` : lib.claimOf(n[0]).ex ? 'Une excuse est arrivée' : 'À valider', n.map(t => { const x = lib.claimOf(t); return x.ex ? `${lib.person(t.turn).name} : « ${x.ex} » (${lib.low(t.name)})` : `${lib.person(t.turn).name} dit que c'est fait : ${lib.low(t.name)}.`; }).join('\n'), 'valider');
  }
  if (mgr && hour >= 20) {
    const r = S.tasks.filter(t => t.turn !== me && lib.gap(t.due) <= 0 && !lib.claimOf(t));
    if (r.length) add([`b:${day}`], `Le point du soir : ${pl(r.length, 'tâche pas faite', 'tâches pas faites')}`, r.slice(0, 6).map(t => `${lib.person(t.turn).name} : ${lib.low(t.name)}`).join('\n') + '\nPas la peine de crier, c\'est noté.', 'bilan');
  }
  return out;
}
export const today = lib.today;
/* On ne parle qu'aux vrais services de notification des navigateurs */
export const safe = u => { try { const { protocol, hostname: h } = new URL(u); return protocol === 'https:' && (h === 'fcm.googleapis.com' || h === 'updates.push.services.mozilla.com' || h.endsWith('.push.apple.com') || h.endsWith('.notify.windows.com')); } catch (e) { return false; } };
export const prune = (sent, day) => { const min = new Date(Date.parse(day) - 40 * 864e5).toISOString().slice(0, 10); return Object.fromEntries(Object.entries(sent).filter(([, d]) => d >= min).slice(-400)); };
