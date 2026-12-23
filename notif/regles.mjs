/* Qui prévenir, et de quoi. Reprend les calculs de app.js pour ne pas avoir deux versions des tours. */
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); if (i < 0 || j < 0) throw new Error('repère introuvable dans app.js'); return src.slice(i, j); };
const lib = new Function(`
  let S = { people: [], tasks: [], log: [] }, claims = {}; const H = { cur: '' }, mine = () => '';
  const person = id => S.people.find(p => p.id === id), claimOf = t => claims[t.id]?.due === t.due ? claims[t.id] : null;
  ${cut('/* Dates locales', '/* Données */')}
  ${cut('const str = (x, n)', 'function adopt(')}
  ${cut('/* Présence', '/* Le deal')}
  ${cut('const KIND = [[', 'const pic = ')}
  return { load(d) { S = tidy(d); claims = S.claims; S.tasks.forEach(settle); return S; }, claimOf, bellFor, isIn, nameOf, person, here, gap, when, low, today, kindOf, SAYS };
`)();
const pick = (l, k) => l[[...k].reduce((a, c) => a + c.charCodeAt(0), 0) % l.length];
const pl = (n, a, b) => n > 1 ? `${n} ${b}` : `1 ${a}`;

/* home : document Firestore ; uid : téléphone ; mgr : gère la maison ; sent : déjà envoyé ; hour : heure de Paris */
export function messages(home, uid, mgr, sent, hour) {
  if (hour < 8 || hour > 21) return [];
  const S = lib.load(home), me = S.members[uid], day = lib.today(), out = [];
  const add = (keys, title, body, tag) => { const k = keys.filter(x => !sent[x]); if (k.length) out.push({ keys: k, title, body, tag }); };
  // Le rappel : une fois par passage de la tâche, au jour et à l'heure choisis dans l'appli
  const fresh = me ? S.tasks.map(t => ({ t, b: lib.bellFor(t) })).filter(({ t, b }) => lib.isIn(t.turn, me) && b.day <= day && hour >= b.hour && lib.here(lib.person(me), b.date < day ? day : b.date, t.hour) && (!lib.claimOf(t) || lib.claimOf(t).ex) && !sent[b.key]) : [];
  if (fresh.length) {
    const { t } = fresh[0], say = pick(lib.SAYS[lib.kindOf(t.name)][lib.gap(t.due) < 0 ? 0 : 1], day + t.id), l = fresh.map(({ t }) => `${t.name}, ${lib.when(t)}`);
    add(fresh.map(x => x.b.key), l.length > 1 ? `${l.length} tâches t'attendent` : l[0], `« ${say} »${l.length > 1 ? '\n' + l.join('\n') : ''}`, 'rappel');
  }
  // Refusé
  S.tasks.filter(t => lib.isIn(t.turn, me) && t.no && !lib.claimOf(t)).forEach(t => add([`n:${t.id}:${t.due}:${t.no}`], 'Refusé. À refaire.', `${t.name} : l'inspection n'est pas passée.`, `n${t.id}`));
  if (mgr && !S.open) {
    const c = S.tasks.filter(t => lib.claimOf(t) && !lib.isIn(t.turn, me)), key = t => `c:${t.id}:${t.due}:${lib.claimOf(t).ex ? 'x' : 'o'}:${t.no || 0}`, n = c.filter(t => !sent[key(t)]);
    if (n.length) add(n.map(key), n.length > 1 ? `${n.length} réponses à regarder` : lib.claimOf(n[0]).ex ? 'Une excuse est arrivée' : 'À valider', n.map(t => { const x = lib.claimOf(t); const w = lib.nameOf(x.by || t.turn); return x.ex ? `${w} : « ${x.ex} » (${lib.low(t.name)})` : `${w} dit que c'est fait : ${lib.low(t.name)}.`; }).join('\n'), 'valider');
  }
  if (mgr && hour >= 20) {
    const r = S.tasks.filter(t => !lib.isIn(t.turn, me) && lib.gap(t.due) <= 0 && !lib.claimOf(t));
    if (r.length) add([`b:${day}`], `Le point du soir : ${pl(r.length, 'tâche pas faite', 'tâches pas faites')}`, r.slice(0, 6).map(t => `${lib.nameOf(t.turn)} : ${lib.low(t.name)}`).join('\n') + '\nPas la peine de crier, c\'est noté.', 'bilan');
  }
  return out;
}
export const today = lib.today;
/* On ne parle qu'aux vrais services de notification des navigateurs */
export const safe = u => { try { const { protocol, hostname: h } = new URL(u); return protocol === 'https:' && (h === 'fcm.googleapis.com' || h === 'updates.push.services.mozilla.com' || h.endsWith('.push.apple.com') || h.endsWith('.notify.windows.com')); } catch (e) { return false; } };
export const prune = (sent, day) => { const min = new Date(Date.parse(day) - 40 * 864e5).toISOString().slice(0, 10); return Object.fromEntries(Object.entries(sent).filter(([, d]) => d >= min).slice(-400)); };
