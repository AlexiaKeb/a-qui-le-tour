/* À qui le tour ? — les tâches de la maison, sans répéter dix fois.
   Tout est enregistré sur l'appareil (localStorage). Si la maison est partagée, elle passe aussi par Firebase (sync.js). */
{
const KEY = 'a-qui-le-tour-v1';
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rid = () => Math.random().toString(36).slice(2, 10);
const copy = o => JSON.parse(JSON.stringify(o));
const pl = (n, a, b = a + 's') => `${n} ${n > 1 ? b : a}`;

const COLORS = ['#ffcf33', '#ff7a59', '#8fb4ff', '#5fd6a8', '#cda6ff', '#ff9ec7', '#c6e04f', '#d8cfc4'];
/* Fréquence : 0 = une fois, 100 = jours choisis (t.wd), 1000 + n = tous les n mois, sinon nombre de jours */
const FREQ = [[0, 'Une seule fois'], [1, 'Tous les jours'], [100, 'Certains jours de la semaine'], [2, 'Tous les 2 jours'], [3, 'Tous les 3 jours'], [7, 'Chaque semaine'], [14, 'Toutes les 2 semaines'], [28, 'Toutes les 4 semaines'], [1001, 'Tous les mois'], [1003, 'Tous les 3 mois'], [1006, 'Tous les 6 mois'], [1012, 'Tous les ans']];
const DAYS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'], LONG = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
/* Tâches proposées : nom, fréquence, 1 = chacun fait la sienne */
const PRESETS = [['Sortir les poubelles', 7], ['Vider le lave-vaisselle', 1], ['Débarrasser la table', 1], ['Ranger sa chambre', 7, 1], ['Descendre son linge sale', 3, 1], ["Passer l'aspirateur", 7], ['Nettoyer la salle de bain', 7], ['Nettoyer les toilettes', 7], ['Faire les courses', 7], ['Préparer le dîner', 7], ['Étendre le linge', 3], ['Sortir le chien', 1], ['Changer la litière', 2], ['Changer ses draps', 14, 1], ['Tondre la pelouse', 14]];
const EXCUSES = ["J'allais le faire", "C'était pas mon tour", "J'avais pas vu", "J'ai trop de travail", 'Je finis ma partie', "J'étais fatigué", 'Aucune, silence total'];
const REWARDS = ['La voiture samedi', 'La sortie du samedi', "L'argent de poche", 'Inviter des amis', 'Choisir le repas'];

/* Dates locales au format AAAA-MM-JJ */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const plus = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const gap = s => Math.round((parse(s) - parse(today())) / 864e5);
const fmt = (s, o) => parse(s).toLocaleDateString('fr-FR', o);
const dow = s => (parse(s).getDay() + 6) % 7;
const monday = s => plus(s, -dow(s));
const isoWeek = s => { const d = parse(plus(monday(s), 3)); return 1 + Math.round((parse(plus(iso(d), 0)) - parse(monday(`${d.getFullYear()}-01-04`)) - 3 * 864e5) / 6048e5); };
const cap = s => s[0].toUpperCase() + s.slice(1);
const on = d => { const n = gap(d); return n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : n > 0 && n < 7 ? fmt(d, { weekday: 'long' }) : fmt(d, { weekday: 'short', day: 'numeric', month: 'long' }); };
function when(t) {
  const n = gap(t.due);
  if (n < -1) return `en retard de ${-n} jours`;
  if (n === -1) return 'en retard depuis hier';
  return on(t.due) + (t.hour ? ` avant ${t.hour}\u00a0h` : '');
}
const freq = t => t.every === 100 ? 'Chaque ' + t.wd.map(i => LONG[i]).join(', ') : FREQ.find(f => f[0] === t.every)?.[1] || '';
/* Nom d'une tâche au milieu d'une phrase */
const low = s => /^[A-ZÀ-Ý][a-zà-ÿ]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;

/* Données */
const blank = () => ({ v: 1, name: '', people: [], tasks: [], log: [], ready: false });
let fixing = '', S = blank(), tab = 'todo', undo = null, saveFailed = false;
/* Maisons : H.cur = maison partagée affichée, ou '' pour celle de cet appareil */
const HK = 'a-qui-le-tour-maisons';
let H = { cur: '', list: {} };
try { const x = JSON.parse(localStorage.getItem(HK)); if (x?.list) H = x; } catch (e) {}
if (!window.NET || !H.list[H.cur]) H.cur = '';
const saveH = () => { try { localStorage.setItem(HK, JSON.stringify(H)); } catch (e) {} };
const SK = H.cur ? `${KEY}:${H.cur}` : KEY, home = () => H.list[H.cur];
let rev = null, claims = {}, members = {}, bells = {}, uid = '', drops = [], waiting = 0, last = null, queue = Promise.resolve();
const can = () => !H.cur || home().mgr || S.open;
const mine = () => H.cur ? home().me : '';
const claimOf = t => H.cur && claims[t.id]?.due === t.due ? claims[t.id] : null;
try { const x = JSON.parse(localStorage.getItem(SK)); if (x && x.v === 1) S = x; } catch (e) {}
if (S.pick) S.pick = S.pick.filter(x => typeof x === 'string');
/* Un deal, c'est une récompense choisie (p.reward). N'importe qui peut en avoir un. */
S.people.forEach(p => { if (p.role === 'adulte') delete p.reward; delete p.role; });
const cache = () => { try { localStorage.setItem(SK, JSON.stringify(S)); saveFailed = false; } catch (e) { saveFailed = true; } };
const save = () => { cache(); if (H.cur) push(); };
function push() {
  if (!can()) return;
  if (rev === null) return toast('Connexion en cours. Réessayez dans un instant.');
  const s = copy(S), d = drops; drops = []; waiting++;
  queue = queue.then(async () => { rev = await window.NET.push(H.cur, s, rev, d); })
    .catch(e => toast(e.message === 'conflict' ? 'La maison vient de changer sur un autre téléphone. Regardez et recommencez.' : "Pas de connexion : rien n'a été enregistré."))
    .finally(() => { if (!--waiting && last) adopt(last); });
}
/* Les données reçues viennent d'autres téléphones : on ne garde que ce qu'on attend, au bon format */
const str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '', num = x => Number.isFinite(+x) ? +x : 0, ident = x => /^\w{1,40}$/.test(x) ? x : '', day = x => /^\d{4}-\d\d-\d\d$/.test(x) ? x : today();
const arr = x => Array.isArray(x) ? x : [], obj = x => x && typeof x === 'object' ? Object.entries(x) : [];
function tidy(d) {
  const people = arr(d.people).filter(p => ident(p.id)).map(p => ({ id: p.id, name: str(p.name, 20), c: num(p.c), away: !!p.away, ...(p.reward ? { reward: str(p.reward, 50), jokers: num(p.jokers) } : {}), ...(p.rot ? { rot: { on: arr(p.rot.on).slice(0, 14).map(num), ...(num(p.rot.at) ? { at: Math.min(23, num(p.rot.at)) } : {}), ...(p.rot.iso ? { iso: true } : { from: day(p.rot.from) }) } } : {}), ...(p.exc ? { exc: arr(p.exc).map(e => ({ from: day(e.from), to: day(e.to), here: !!e.here })) } : {}) }));
  const has = id => people.some(p => p.id === id);
  const unit = u => typeof u === 'string' && crew(u).length < 9 && crew(u).every(has);
  const tasks = arr(d.tasks).filter(t => ident(t.id) && unit(t.turn)).map(t => ({ id: t.id, name: str(t.name, 40), every: num(t.every), due: day(t.due), turn: t.turn, who: arr(t.who).filter(unit), wd: arr(t.wd).map(num), dom: num(t.dom), hour: num(t.hour), bh: num(t.bh), bd: num(t.bd), nag: !!t.nag, rem: num(t.rem), no: num(t.no) })).filter(t => t.who.includes(t.turn) && (t.every !== 100 || t.wd.some(i => i >= 0 && i < 7)) && t.every >= 0);
  const log = arr(d.log).map(x => ({ name: str(x.name, 40), by: ident(x.by), at: day(x.at), due: day(x.due), st: ['ok', 'late', 'miss'].includes(x.st) ? x.st : 'ok', ...(x.ex ? { ex: str(x.ex, 60) } : {}), ...(x.w ? { w: ident(x.w) } : {}) }));
  return { name: str(d.name, 40), people, tasks, log, open: !!d.open, rev: num(d.rev), members: Object.fromEntries(obj(d.members).map(([u, p]) => [u, ident(p)])), bells: Object.fromEntries(obj(d.bells).map(([u, b]) => [u, !!b])), claims: Object.fromEntries(obj(d.claims).filter(([, c]) => c).map(([k, c]) => [k, { due: day(c.due), at: day(c.at), ...(c.by ? { by: ident(c.by) } : {}), ...(c.ex ? { ex: str(c.ex, 60) } : {}) }])) };
}
function adopt(d) {
  last = d; if (waiting) return; d = tidy(d);
  S = { v: 1, ready: true, name: d.name, people: d.people, tasks: d.tasks, log: d.log, open: d.open };
  claims = d.claims; members = d.members; bells = d.bells; rev = d.rev; last = null;
  if (uid in members) home().me = members[uid]; home().name = d.name; saveH(); cache();
  if (!document.activeElement?.matches('#main input')) stay(draw);
}
function connect() {
  if (!H.cur) return;
  window.NET.watch(H.cur, (d, mgr, u) => {
    if (!d) { delete H.list[H.cur]; try { localStorage.removeItem(SK); } catch (e) {} H.cur = ''; saveH(); location.reload(); return; }
    const first = rev === null; uid = u; home().mgr = mgr; adopt(d); if (first) checkBell();
  }, () => toast('Connexion perdue. La maison affichée date de la dernière visite.')).catch(() => toast('Pas de connexion. La maison affichée date de la dernière visite.'));
}
const person = id => S.people.find(p => p.id === id);
const colorOf = u => { const l = crew(u).map(id => COLORS[(person(id)?.c ?? 7) % COLORS.length]), w = 100 / l.length; return l.length > 1 ? `linear-gradient(90deg,${l.map((c, i) => `${c} ${i * w}% ${(i + 1) * w}%`).join(',')})` : l[0]; };
const task = id => S.tasks.find(t => t.id === id);

/* Présence : cycle de 14 jours (garde alternée), plus des exceptions (vacances) */
const slot = (p, d) => { const w = p.rot.iso ? isoWeek(d) % 2 : Math.abs(Math.floor(Math.round((parse(d) - parse(p.rot.from)) / 864e5) / 7)) % 2; return w * 7 + dow(d); };
/* h : heure de la tâche. Avec rot.at (garde qui change à 17 h, par exemple), la fin de journée compte déjà pour le lendemain. */
function here(p, d, h) {
  if (!p) return false;
  const x = (p.exc || []).findLast(e => e.from <= d && d <= e.to);
  if (x) return x.here;
  return p.away ? false : p.rot ? !!p.rot.on[slot(p, p.rot.at && h > p.rot.at ? plus(d, 1) : d)] : true;
}
const nowH = () => new Date().getHours() + 1;
const varies = p => p.away || p.rot || p.exc?.length;
/* Prochain retour : [jour, heure s'il arrive en cours de journée] */
function back(p) {
  for (let i = 0; i < 90; i++) { const d = plus(today(), i); if (i && here(p, d)) return [d]; if (p.rot?.at && !here(p, d) && here(p, d, 24) && (i || nowH() <= p.rot.at)) return [d, p.rot.at]; }
  return null;
}
function presence(p) {
  const n = p.rot && p.rot.on.filter(Boolean).length, x = (p.exc || []).filter(e => e.to >= today()).length;
  return (p.away ? 'Absent pour le moment' : !p.rot ? 'Toujours là' : `Là ${n} jour${n > 1 ? 's' : ''} sur 14${p.rot.at ? `, change à ${p.rot.at} h` : ''}`) + (x ? `, ${x} exception${x > 1 ? 's' : ''}` : '');
}
/* Un tour revient à une personne ('a') ou à une équipe ('a+b') */
const crew = u => String(u || '').split('+'), isIn = (u, id) => !!id && crew(u).includes(id), duo = u => crew(u).length > 1;
const nameOf = u => { const l = crew(u).map(id => person(id)?.name || 'Ancien membre'); return l.length > 1 ? l.slice(0, -1).join(', ') + ' et ' + l.at(-1) : l[0]; };
const there = (u, d, h) => crew(u).some(id => here(person(id), d, h));
/* Les tours : ordre fixe dans t.who. Seuls ceux qui sont là ce jour-là prennent un tour. */
function after(t, id, d) {
  const l = t.who, i = l.indexOf(id);
  for (let k = 1; k <= l.length; k++) { const n = l[(i + k + l.length) % l.length]; if (there(n, d, t.hour)) return n; }
  return null;
}
function step(t, d) {
  if (t.every === 100) { do d = plus(d, 1); while (!t.wd.includes(dow(d))); return d; }
  if (t.every > 1000) { const a = parse(d), y = a.getFullYear(), m = a.getMonth() + t.every - 1000; return iso(new Date(y, m, Math.min(t.dom || a.getDate(), new Date(y, m + 1, 0).getDate()), 12)); }
  return plus(d, t.every);
}
/* Prochaine date où quelqu'un est là. keep : la même personne garde le tour si elle est là. */
function advance(t, d, who, keep) {
  for (let i = 0; i < 400; i++) {
    d = step(t, d); if (d <= today()) continue;
    if (keep && there(who, d, t.hour)) return [d, who];
    const w = after(t, who, d); if (w) return [d, w];
  }
  return null;
}
const note = (t, by, st, ex) => {
  const d = t.due < today() ? t.due : today(), l = crew(by), h = duo(by) ? l.filter(id => here(person(id), d, t.hour)) : l;
  (h.length ? h : l).forEach(id => S.log.push({ name: t.name, by: id, at: today(), due: t.due, st, ex, ...(H.cur ? { w: mine() || 'x' } : {}) })); if (S.log.length > 600) S.log = S.log.slice(-600);
};
/* Remet les tours d'aplomb quand quelqu'un est parti. Partir sans avoir fait sa tâche compte quand même. */
function settle(t) {
  if (!t.every || claimOf(t)) return false;
  const late = t.due < today(), ref = late ? today() : t.due;
  if (there(t.turn, ref, t.hour)) return false;
  if (late && there(t.turn, t.due, t.hour)) { note(t, t.turn, 'miss', 'parti sans le faire'); t.rem = 0; }
  const w = after(t, t.turn, ref); if (w) { t.turn = w; if (late) t.due = today(); return true; }
  const n = advance(t, t.due, t.turn); if (n) { [t.due, t.turn] = n; return true; }
  return false;
}
function plan(t, days) {
  const end = plus(today(), days - 1), out = [];
  let o = [t.due < today() ? today() : t.due, t.turn], d = t.due;
  while (o && o[0] <= end) { out.push(o); if (!t.every) break; o = advance(t, d, o[1]); d = o?.[0]; }
  return out;
}
/* Le rappel d'une tâche : une fois par passage (t.bh = heure, t.bd = jours d'avance, t.nag = chaque jour tant que ce n'est pas fait) */
function bellFor(t) {
  const lead = t.every === 1 ? 0 : t.bd || 0, end = plus(today(), lead); let d = t.due;
  if (t.every) for (let n = step(t, d); n <= end; n = step(t, d)) d = n;
  const hour = t.bh || (t.hour ? Math.max(8, t.hour - 2) : t.every !== 1 && dow(plus(d, -lead)) > 4 ? 14 : 17);
  return { date: d, day: plus(d, -lead), hour, key: `r:${t.id}:${t.nag && plus(d, -lead) <= today() ? today() : d}` };
}
/* Le deal : une récompense, un nombre de jokers par semaine. Un oubli ou un retard = un joker. */
function deal(p) {
  if (!p.reward) return null;
  const mon = monday(today()), all = p.jokers ?? 1;
  const used = S.log.filter(x => x.by === p.id && x.at >= mon && (x.st === 'miss' || x.st === 'late')).length + S.tasks.filter(t => isIn(t.turn, p.id) && t.due < today() && claimOf(t)?.at !== undefined ? claimOf(t).ex || claimOf(t).at > t.due : isIn(t.turn, p.id) && t.due < today()).length;
  return { used, all, left: all - used, lost: used > all };
}
function dealText(p) {
  const k = deal(p); if (!k) return '';
  return `Récompense : ${low(p.reward)}. ` + (k.lost ? 'Perdue cette semaine, on recommence lundi.' : k.left ? `Encore possible, reste ${pl(k.left, 'joker')}.` : k.all ? 'Encore possible, mais plus aucun oubli permis.' : 'Encore possible si tout est fait.');
}
function addPerson(name) {
  const used = S.people.map(p => p.c); let c = COLORS.findIndex((_, i) => !used.includes(i)); if (c < 0) c = S.people.length;
  const p = { id: rid(), name, c, away: false };
  if (S.ready) S.tasks.forEach(t => { if (t.every && t.who.length > 1 && S.people.every(q => t.who.includes(q.id))) t.who.push(p.id); });
  S.people.push(p);
}
function dropPerson(id) {
  const cutOut = u => crew(u).filter(x => x !== id).join('+');
  S.tasks.forEach(t => {
    if (!t.who.some(u => isIn(u, id))) return;
    const next = cutOut(t.turn) || cutOut(after(t, t.turn, today()));
    t.who = [...new Set(t.who.map(cutOut).filter(Boolean))]; t.turn = t.who.includes(next) ? next : t.who[0];
  });
  S.tasks = S.tasks.filter(t => t.who.length);
  S.people = S.people.filter(p => p.id !== id);
}
function start(names) {
  S.tasks = [];
  const mk = (name, every, who) => { const i = S.tasks.length; S.tasks.push({ id: rid(), name, every, who, turn: who[i % who.length], due: plus(today(), every < 7 ? 0 : i % 6) }); };
  const all = S.people.map(p => p.id);
  PRESETS.filter(p => names.includes(p[0])).forEach(([n, e, own]) => own ? all.forEach(id => mk(n, e, [id])) : mk(n, e, [...all]));
  (S.keep || []).filter(k => !names.includes(k.name)).forEach(k => (PRESETS.find(p => p[0] === k.name)?.[2] ? all.map(id => [id]) : [[...all]]).forEach(who => {
    const t = { ...k, id: rid(), who, turn: who[S.tasks.length % who.length] }; while (t.due < today()) t.due = step(t, t.due); S.tasks.push(t);
  }));
  delete S.pick; delete S.keep; S.ready = true;
}
const sorted = l => [...l].sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : (a.hour || 24) - (b.hour || 24));

/* Messages : c'est l'appli qui parle, pas le parent */
function remindText(t) {
  const n = nameOf(t.turn), r = t.rem || 0, k = crew(t.turn).map(id => person(id)).filter(p => p && dealText(p)).map(p => (duo(t.turn) ? `${p.name}. ` : '') + dealText(p)).join('\n');
  const a = gap(t.due) < 0 ? `${n}, « ${low(t.name)} » : ${when(t)}. Ça ne s'est toujours pas fait tout seul.` : `${n}, ${r ? `rappel n° ${r + 1}` : `c'est ${duo(t.turn) ? 'votre' : 'ton'} tour`} : ${low(t.name)}, ${when(t)}.`;
  return a + (k ? `\n${k}` : '') + "\n\nMessage de l'appli À qui le tour ? Inutile de négocier avec elle.";
}
const mates = (u, id) => duo(u) ? ` avec ${nameOf(crew(u).filter(x => x !== id).join('+'))}` : '';
function weekOf(p) {
  const l = S.tasks.flatMap(t => plan(t, 7).filter(o => isIn(o[1], p.id)).map(o => [o[0], t, o[1]])).sort((a, b) => a[0] < b[0] ? -1 : 1), k = dealText(p);
  return `${p.name}, ta semaine :\n` + (l.length ? l.map(([d, t, u]) => `- ${cap(fmt(d, { weekday: 'long', day: 'numeric' }))} : ${low(t.name)}${mates(u, p.id)}${t.hour ? ` (avant ${t.hour}\u00a0h)` : ''}`).join('\n') : '- Rien. Profite.') + (k ? `\n\n${k}` : '');
}
function allWeek() {
  const m = occ(7); let s = `À qui le tour ? ${S.name}\n`;
  for (let i = 0; i < 7; i++) { const d = plus(today(), i); if (m[d]) s += `\n*${cap(fmt(d, { weekday: 'long', day: 'numeric' }))}*\n${m[d].map(x => `${x.name} : ${nameOf(x.who)}`).join('\n')}\n`; }
  return s.trim();
}

/* Les objets de la maison ont un avis. Dessins en SVG, regard blasé. */
const INK = '#23124f';
const face = (x, y, skin, m = 'flat', g = 24) => `<g stroke="${INK}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${[x - g, x + g].map(c => `<circle cx="${c}" cy="${y}" r="15" fill="#fff"/><circle cx="${c + 5}" cy="${y + 4}" r="4.5" fill="${INK}" stroke="none"/><path d="M${c - 15} ${y}A15 15 0 0 1 ${c + 15} ${y}Z" fill="${skin}"/>`).join('')}<path d="${m === 'none' ? '' : m === 'flat' ? `M${x - 12} ${y + 30}H${x + 14}` : m === 'sad' ? `M${x - 13} ${y + 34}Q${x} ${y + 24} ${x + 13} ${y + 34}` : `M${x - 14} ${y + 27}Q${x + 4} ${y + 38} ${x + 16} ${y + 24}`}" fill="none"/></g>`;
const o = `stroke="${INK}" stroke-width="6" stroke-linejoin="round" stroke-linecap="round"`;
const PICS = {
  trash: () => `<path d="M62 62Q52 30 78 34Q86 12 108 26Q134 14 138 40Q156 44 146 64Z" fill="#5fd6a8" ${o}/><path d="M124 38Q150 6 168 26Q160 28 152 44Q166 44 170 58Q152 56 140 62" fill="#ffd23f" ${o}/><path d="M44 66H160L148 184H56Z" fill="#8f7bff" ${o}/><rect x="36" y="54" width="132" height="20" rx="8" fill="#b3a5ff" ${o}/>${face(102, 112, '#8f7bff')}<g class="fly" fill="${INK}"><circle cx="40" cy="28" r="4"/><circle cx="178" cy="84" r="4"/><circle cx="60" cy="10" r="3"/></g>`,
  dishes: () => `<path d="M126 14H166V34Q166 50 146 50T126 34Z" fill="#ff6f9c" ${o}/><path d="M166 20Q182 20 180 32T164 40" fill="none" ${o}/><path d="M52 50H156Q150 70 104 70T52 50Z" fill="#8fd0ff" ${o}/><path d="M40 72H150Q144 92 95 92T40 72Z" fill="#ffd23f" ${o}/><path d="M56 94H164Q158 112 110 112T56 94Z" fill="#fff" ${o}/><path d="M34 114H158V160Q158 186 132 186H60Q34 186 34 160Z" fill="#ff8a5c" ${o}/><path d="M158 126H190" ${o} stroke-width="13"/>${face(96, 138, '#ff8a5c', 'sad')}`,
  sock: () => `<path d="M70 14H138V104Q138 118 150 126L172 142Q190 158 176 176Q164 190 144 180L84 146Q70 138 70 120Z" fill="#ff6f9c" ${o}/><path d="M70 14H138V40H70Z" fill="#fff" ${o}/><path d="M172 142Q190 158 176 176Q164 190 144 180Q142 156 172 142Z" fill="#ffd23f" ${o}/>${face(104, 72, '#ff6f9c', 'flat', 18)}<path d="M36 40Q26 50 36 60T36 80M24 104Q14 114 24 124T24 144" fill="none" ${o}/>`,
  room: () => `<path d="M58 40L146 22L156 60L68 78Z" fill="#ffd9a0" ${o}/><circle cx="108" cy="50" r="13" fill="#ff6f5c" ${o}/><path d="M18 184Q10 128 52 116Q60 76 104 78Q150 72 158 114Q198 124 186 184Z" fill="#8fb4ff" ${o}/><path d="M40 128Q60 140 70 126M150 124Q164 138 176 134" fill="none" ${o}/><path d="M14 184Q14 160 40 162L66 174Q74 184 66 184Z" fill="#5fd6a8" ${o}/>${face(108, 118, '#8fb4ff', 'smug')}`,
  roll: () => `<path d="M58 34V166A44 18 0 0 0 146 166V34Z" fill="#d9b48c" ${o}/><ellipse cx="102" cy="34" rx="44" ry="17" fill="#8a5f38" ${o}/><path d="M58 132L78 142L92 134L112 146L128 136L146 144V166A44 18 0 0 1 58 166Z" fill="#fff" ${o}/>${face(102, 84, '#d9b48c', 'sad', 20)}`,
  dust: () => `<path d="M100 26L112 40L130 28L134 46L156 42L152 62L174 66L162 82L182 96L164 106L174 126L154 130L156 152L136 148L128 168L112 156L98 172L86 156L68 166L64 148L42 150L46 130L26 124L38 106L20 94L38 82L28 64L48 62L46 40L66 46L72 28L88 40Z" fill="#c9bfe6" ${o}/>${face(100, 90, '#c9bfe6', 'smug')}<path d="M56 182H150" ${o}/>`,
  pet: () => `<path d="M46 44Q14 40 20 92Q24 112 44 104ZM154 44Q186 40 180 92Q176 112 156 104Z" fill="#a8623a" ${o}/><path d="M42 84Q42 30 100 30T158 84V124Q158 172 100 172T42 124Z" fill="#f0b27a" ${o}/>${face(100, 82, '#f0b27a', 'none')}<ellipse cx="100" cy="122" rx="15" ry="10" fill="${INK}"/><path d="M84 146H118" ${o}/><path d="M104 148V160Q112 172 120 160V148Z" fill="#ff6f9c" ${o}/>`,
  fridge: () => `<rect x="48" y="12" width="104" height="172" rx="14" fill="#7fe0d0" ${o}/><path d="M48 70H152M136 34V54" fill="none" ${o}/><rect x="62" y="28" width="30" height="26" fill="#ffd23f" ${o}/>${face(96, 112, '#7fe0d0', 'sad')}<path d="M62 184V194M138 184V194" ${o}/>`,
  plant: () => `<path d="M100 116Q100 60 56 58Q30 58 26 96M100 116Q104 44 146 52Q172 58 174 100M100 112Q92 60 104 22" fill="none" ${o}/><path d="M26 96Q10 116 26 136Q42 116 26 96ZM174 100Q158 120 174 140Q190 120 174 100Z" fill="#c6d94f" ${o}/><path d="M104 22Q84 10 88 -4Q110 0 104 22Z" fill="#5fd6a8" ${o}/><path d="M50 112H150L138 186H62Z" fill="#ff8a5c" ${o}/>${face(100, 138, '#ff8a5c', 'sad', 22)}`,
  note: () => `<path d="M34 34L160 22L172 148L138 180L46 170Z" fill="#ffe066" ${o}/><path d="M172 148L142 146L138 180Z" fill="#ffb938" ${o}/><path d="M78 14L120 10L122 36L80 40Z" fill="#8fd0ff" ${o}/>${face(102, 90, '#ffe066')}`,
  sofa: () => `<path d="M34 126V60Q34 34 62 34H138Q166 34 166 60V126Z" fill="#ff8fb4" ${o}/><path d="M12 98Q12 78 32 78T52 98V122H148V98Q148 78 168 78T188 98V166H12Z" fill="#ff6f9c" ${o}/><path d="M28 166V184M172 166V184" ${o}/><g ${o}><path d="M54 56H98V66Q98 82 78 82T54 66ZM106 56H150V66Q150 82 128 82T106 66Z" fill="${INK}"/><path d="M98 58H106" fill="none"/></g><path d="M84 138Q104 152 120 134" fill="none" ${o}/>`
};
const KIND = [['trash', /poubelle|tri\b|verre|déchet|ordure/i], ['roll', /toilet|wc|salle de bain|douche/i], ['dishes', /vaissel|table|dîner|repas|cuisin/i], ['sock', /linge|lessive|draps|repass|étend/i], ['room', /chambre|rang/i], ['dust', /aspi|ménage|balai|sol\b|poussi|vitre/i], ['pet', /chien|chat|liti/i], ['fridge', /course|pain|frigo/i], ['plant', /pelouse|jardin|plante|tond/i]];
const kindOf = n => KIND.find(k => k[1].test(n))?.[0] || 'note';
const SAYS = {
  trash: [['Je commence à avoir une odeur.', "J'abrite un écosystème, maintenant.", 'On me voit, ou pas du tout ?'], ['Je sors ce soir. En principe.', "J'ai mis mon plus beau sac."]],
  dishes: [['On attaque le troisième étage.', 'La tour de Pise, amateur.', "J'ai besoin d'un permis de construire."], ["J'ai essayé de me laver seule. Échec.", 'Je trempe. Depuis combien de temps, déjà ?']],
  sock: [['Je tiens debout toute seule. Mauvais signe.', 'Ma jumelle a refait sa vie sans moi.'], ['Le panier est à deux mètres. Courage.', "Je ne suis pas de la déco."]],
  room: [['Des archéologues ont appelé.', 'Il y a un sol, dessous. Rumeur non confirmée.'], ["Je suis un tas. J'ai des ambitions.", 'La chaise, elle, a renoncé.']],
  roll: [['Vide. Et personne n\'a rien vu.', 'Je suis un rouleau de carton, maintenant.'], ["Un jour, quelqu'un me remplacera.", "Dites que c'était déjà vide, tiens."]],
  dust: [["J'ai fondé une famille.", 'On va bientôt demander un loyer.'], ['Ne vous dérangez pas, je m\'installe.', "L'aspirateur, c'est le truc dans le placard."]],
  pet: [["Je me retiens. J'ai ma dignité.", 'Je vais finir par y aller sans vous.'], ["Je suis prêt depuis six heures, moi.", 'On y va ? Et là ? Et là ?']],
  fridge: [['Il me reste une moutarde et des regrets.', "J'éclaire du vide."], ['Un citron. Voilà le menu.', "M'ouvrir dix fois n'y changera rien."]],
  plant: [['Je ne me sens pas très bien.', "Vert, c'était ma couleur."], ["De l'eau ? Non ? D'accord.", 'Je pousse, moi, au moins.']],
  note: [['Je suis collé là depuis un moment.', "J'ai perdu mon collant à attendre."], ["Je ne suis pas une suggestion.", "Lisez-moi. C'est tout ce que je demande."]],
  sofa: [['Profitez. Ça ne va pas durer.', "Tout est fait. J'ai vérifié deux fois.", "Enfin quelqu'un qui me comprend."]]
};
const pic = k => `<svg class="pic" viewBox="0 -8 200 206" aria-hidden="true">${PICS[k]()}</svg>`;
const STAMPS = ['FAIT !', 'MIRACLE', 'HISTORIQUE', 'ON A VU', 'RESPECT'];
function stamp(w) { const d = document.createElement('div'); d.className = 'stamp'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = `<b>${w}</b>`; document.body.append(d); setTimeout(() => d.remove(), 1300); }

/* Le haut de page */
const pickOf = (l, k = '') => l[[...(today() + k)].reduce((a, c) => a + c.charCodeAt(0), 0) % l.length];
function next1(l) { const n = l.filter(t => t.due === l[0].due && t.turn === l[0].turn).length; return `Prochain tour : ${nameOf(l[0].turn)}, ${n > 1 ? `${n} tâches, ${on(l[0].due)}` : `${low(l[0].name)}, ${when(l[0])}`}.`; }
function drawTop() {
  const T = $('top'), bar = S.ready ? `<div class="bar w"><b>À qui le tour ?</b><span>${esc(S.name)}</span></div>` : '';
  const show = (c, k, q, h, s) => { T.className = c; T.innerHTML = bar + `<div class="w hero"><div class="talk">${pic(k)}<p class="bub">${esc(q)}</p></div><h1>${esc(h)}</h1>${s ? `<p>${esc(s)}</p>` : ''}</div>`; };
  if (!S.ready) return show('hot', 'trash', 'Ça fait trois fois qu\'on vous le demande.', 'Arrêtez de répéter.', "Chacun sait ce qu'il a à faire, quand, et ce qu'il y gagne. L'appli tient les comptes, vous gardez votre voix.");
  if (tab !== 'todo') { const x = { week: ['sky', 'note', 'Le calendrier'], stats: ['vio', 'dust', 'Les faits'], home: ['sun', 'sofa', 'La maison'] }[tab]; T.className = x[0]; T.innerHTML = bar + `<div class="w sub"><h1>${x[2]}</h1>${pic(x[1])}</div>`; return; }
  const l = sorted(S.tasks), late = l.filter(t => gap(t.due) < 0), now = l.filter(t => gap(t.due) === 0), a = late[0], b = now[0];
  if (a) { const k = kindOf(a.name); show('hot', k, pickOf(SAYS[k][0], a.id), `${nameOf(a.turn)}, on ${duo(a.turn) ? 'vous' : 't\''}${duo(a.turn) ? ' ' : ''}attend.`, `${a.name}, ${when(a)}.${late.length > 1 ? ` Et ${pl(late.length - 1, 'autre')} en retard.` : ''}`); }
  else if (b) { const k = kindOf(b.name); show('sun', k, pickOf(SAYS[k][1], b.id), now.length > 1 ? `${now.length} tâches. Zéro débat.` : `${nameOf(b.turn)}, plus que ${duo(b.turn) ? 'vous' : 'toi'}.`, `On commence par : ${low(b.name)}, ${nameOf(b.turn)}.`); }
  else show('mint', 'sofa', l.length ? pickOf(SAYS.sofa[0]) : 'Aucune tâche ? Suspect.', l.length ? 'Tout est fait !' : 'Rien à faire', l[0] ? next1(l) : '');
}
const jk = k => `<button class="jk" data-a="rules" aria-label="${pl(Math.max(0, k.left), 'joker')} sur ${k.all}, voir la règle">${Array.from({ length: k.all }, (_, i) => `<i class="${i < k.left ? '' : 'off'}">J</i>`).join('')}</button>`;
function job(t, p) {
  const c = claimOf(t), b = (a, k, x) => `<button class="${k}" data-a="${a}" data-id="${t.id}" aria-label="${esc(t.name)} : ${x.toLowerCase()}">${x}</button>`;
  const sub = `${gap(t.due) < 0 ? `<em>${esc(cap(when(t)))}</em>` : esc(cap(when(t)))}${t.rem ? ` Rappelé ${t.rem} fois.` : ''}${t.no ? ' Refusé, à refaire.' : ''}${c ? c.ex ? ` <q>${esc(c.ex)}</q>` : ` <strong>${p.id === mine() ? 'En attente de validation.' : duo(t.turn) && c.by ? `${esc(nameOf(c.by))} dit que c'est fait.` : 'Dit que c\'est fait.'}</strong>` : ''}`;
  const act = can() ? (c && !c.ex ? b('done', 'ok', 'Valider') + b('refuse', 'no', 'Refuser') : b('done', 'ok', 'Fait') + b('miss', 'no', 'Pas fait'))
    : p.id === mine() ? (c ? b('unclaim', 'no', 'Annuler') : b('claim', 'ok', "C'est fait") + b('plead', 'no', 'Une excuse')) : '';
  return `<div class="job ${gap(t.due) < 0 ? 'late' : ''}"><button class="tx" data-a="open" data-id="${t.id}"><b>${esc(t.name)}${esc(mates(t.turn, p.id))}</b><span>${sub}</span></button>${act}</div>`;
}
/* Les prochaines tâches d'une personne : le premier passage de chacune, regroupé par jour */
let ahead = [];
const did = p => { const l = S.log.filter(x => x.at === today() && x.by === p.id && x.st !== 'miss'); return l.length ? `<div class="did"><p>Fait aujourd'hui</p><ul>${l.map(x => `<li><span>${esc(x.name)}</span>${fixB(x)}</li>`).join('')}</ul></div>` : ''; };
const fixB = x => can() ? `<button class="tx" data-a="fix" data-id="${S.log.indexOf(x)}" aria-label="Corriger : ${esc(x.name)}, ${esc(nameOf(x.by))}">Corriger</button>` : '';
function soon(p) {
  const l = ahead.flatMap(([t, o]) => { const x = o.find(([d, u]) => d > today() && isIn(u, p.id) && here(p, d, t.hour)); return x ? [[x[0], t, x[1]]] : []; }).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : (a[1].hour || 24) - (b[1].hour || 24));
  if (!l.length) return '';
  const near = l.filter(x => gap(x[0]) < 31), list = near.length ? near : l.filter(x => x[0] === l[0][0]), days = [...new Set(list.map(x => x[0]))];
  return `<div class="soon"><h3>À venir</h3>${days.map(d => `<p>${esc(cap(on(d)))}</p><ul>${list.filter(x => x[0] === d).map(([, t, u]) => { const x = `${esc(t.name)}${esc(mates(u, p.id))}${t.hour ? `, avant ${t.hour}\u00a0h` : ''}`; return `<li>${t.due === d && t.turn === u ? `<button data-a="open" data-id="${t.id}">${x}</button>` : x}</li>`; }).join('')}</ul>`).join('')}</div>`;
}
function band(p) {
  const l = sorted(S.tasks.filter(t => isIn(t.turn, p.id))), d = l.filter(t => gap(t.due) <= 0), k = deal(p), inn = here(p, today(), nowH()), b = !inn && back(p);
  return `<section class="band ${inn ? '' : 'out'}" style="--c:${colorOf(p.id)}"><div class="w"><div class="in"><div class="bh"><h2>${esc(p.name)}</h2>${k && inn && k.all ? jk(k) : ''}${inn ? '' : `<span class="gone">Pas là${b ? `, retour ${esc(low(on(b[0])))}${b[1] ? ` à ${b[1]}\u00a0h` : ''}` : ''}</span>`}</div>
    ${!inn ? '' : k ? `<p>${esc(dealText(p))}</p>` : ''}
    ${d.map(t => job(t, p)).join('')}
    ${did(p)}${inn && !d.length && !did(p) ? "<p class=\"free\">Rien à faire aujourd'hui.</p>" : ''}${inn ? soon(p) : soon(p) && `<details><summary>Ses tâches au retour</summary>${soon(p).replace('<h3>À venir</h3>', '')}</details>`}
    ${inn && can() ? `<button class="lk" data-a="send" data-id="${p.id}">Lui envoyer sa semaine</button>` : ''}</div></div></section>`;
}
const chip = id => `<span class="sq" style="background:${colorOf(id)}"></span>`;
const line = (a, b, id, r, c) => `<div class="row">${chip(id)}<span class="n">${esc(a)}<small>${esc(b)}</small></span><span class="mute">${esc(r)}${c ? `<br>${c}` : ''}</span></div>`;
const ST = { ok: 'fait', late: 'fait en retard', miss: 'pas fait' };

const VIEWS = {
  todo() {
    const w = p => { const l = S.tasks.filter(t => isIn(t.turn, p.id) && gap(t.due) <= 0); return !here(p, today(), nowH()) ? 3 : l.some(t => gap(t.due) < 0) ? 0 : l.length ? 1 : 2; };
    const m = mine(); ahead = S.tasks.map(t => [t, plan(t, 60)]);
    return bellCard() + [...S.people].sort((a, b) => (b.id === m) - (a.id === m) || w(a) - w(b)).map(band).join('') + (!can() ? '' : `<div class="w"><div class="acts two"><button class="go full" data-a="draw">Trouver un volontaire au hasard</button><button class="alt full" data-a="edit" data-id="">Ajouter une tâche régulière</button><button class="alt full" data-a="once" data-id="">Ajouter une tâche unique</button><button class="alt full" data-a="share">Envoyer le planning à tous</button>${window.NET && !H.cur ? '<button class="alt full" data-a="share1">Partager la maison</button>' : ''}</div></div>`);
  },
  week() {
    const sw = `<div class="switch" role="group" aria-label="Affichage">${[['week', '7 jours'], ['month', 'Mois'], ['year', 'Année']].map(([k, n]) => `<button data-a="cal" data-id="${k}" aria-pressed="${calMode === k}">${n}</button>`).join('')}</div>`;
    if (calMode !== 'week') return sw + who() + (calMode === 'month' ? month() : year());
    const m = occ(7);
    return sw + Array.from({ length: 7 }, (_, i) => {
      const d = plus(today(), i), l = m[d] || [];
      return `<div class="day"><h2>${i ? cap(fmt(d, { weekday: 'long' })) : "Aujourd'hui"} <small>${fmt(d, { day: 'numeric', month: 'long' })}</small></h2>${l.length ? l.map(x => `<div class="li">${chip(x.who)}<span>${esc(x.name)}</span><b>${esc(nameOf(x.who))}</b></div>`).join('') : '<p class="mute">Rien. Ça existe.</p>'}</div>`;
    }).join('');
  },
  stats() {
    const l = S.log.filter(x => x.at >= plus(today(), -29));
    if (!l.length) return "<p>Aucun fait pour l'instant. Cochez « Fait » ou « Pas fait », et les discussions deviendront beaucoup plus courtes.</p>";
    const ex = S.people.map(p => {
      const c = {}; l.forEach(x => { if (x.by === p.id && EXCUSES.includes(x.ex)) c[x.ex] = (c[x.ex] || 0) + 1; });
      const b = Object.entries(c).sort((a, z) => z[1] - a[1])[0]; return b && [p, ...b];
    }).filter(Boolean).sort((a, b) => b[2] - a[2]);
    return `<div class="key"><span><i class="k1"></i>À l'heure</span><span><i class="k2"></i>En retard</span><span><i class="k3"></i>Pas fait</span></div>${S.people.map(p => {
      const v = ['ok', 'late', 'miss'].map(s => l.filter(x => x.by === p.id && (x.st || 'ok') === s).length), t = v[0] + v[1] + v[2];
      return `<div class="fact"><div><b>${esc(p.name)}</b><span>${t ? `${Math.round(v[0] / t * 100)} % à l'heure` : 'rien de noté'}</span></div>${t ? `<div class="bar3">${v.map((x, i) => x ? `<i class="k${i + 1}" style="flex:${x}">${x}</i>` : '').join('')}</div>` : ''}</div>`;
    }).join('')}
      ${ex.length ? `<h2>Le palmarès des excuses</h2>${ex.map(([p, e, c], i) => `<div class="exq"><p style="background:${colorOf(p.id)}">« ${esc(e)} »</p><span>${esc(p.name)}, ${c} fois${i === 0 && c > 1 ? ', tenant du titre' : ''}</span></div>`).join('')}` : ''}
      <h2>Tout ce qui s'est passé</h2>${[...l].reverse().slice(0, 40).map(x => line(x.name, `${nameOf(x.by)}, ${ST[x.st || 'ok']}${x.ex ? ` : ${low(x.ex)}` : ''}${x.w && x.st !== 'miss' ? x.w === x.by ? '. Coché par la personne elle-même' : `. Validé par ${person(x.w)?.name || 'quelqu\'un qui gère la maison'}` : ''}`, x.by, gap(x.at) === 0 ? "aujourd'hui" : gap(x.at) === -1 ? 'hier' : fmt(x.at, { day: 'numeric', month: 'short' }), fixB(x))).join('')}`;
  },
  home() {
    if (!can()) return `<h2>Vous êtes ${esc(person(mine())?.name || 'en visite')}</h2><p>Quand une tâche est faite, touchez « C'est fait ». Quelqu'un qui gère la maison valide.</p><div class="acts"><button class="alt full" data-a="whoami">Changer de prénom</button>${bellBtn()}<button class="alt full" data-a="rules">La règle des jokers</button></div>${homes()}${LINKS}`;
    return `<h2>Les habitants</h2><p class="mute">La récompense, la garde alternée et les vacances se règlent avec « Régler ».</p>${people()}<button class="lk" data-a="rules">La règle des jokers</button>
      <h2>Les tâches</h2>${taskRows()}
      <div class="acts"><button class="alt full" data-a="edit" data-id="">Ajouter une tâche</button><button class="alt full" data-a="presets">Choisir dans la liste</button></div>
      <h2>Le nom de la maison</h2><input id="hname" maxlength="40" value="${esc(S.name)}" aria-label="Nom de la maison" placeholder="Chez nous, l'hôtel gratuit…">
      ${homes()}${H.cur ? '' : `<p class="mute" style="margin-top:26px">Vos données restent sur cet appareil${window.NET ? ' tant que vous ne partagez pas la maison' : ''}.</p>`+''}<button class="bad" style="padding:0" data-a="reset">Effacer et recommencer</button>${LINKS}`;
  }
};

/* Notifications de ce téléphone */
const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const iPhone = /iPhone|iPad/.test(navigator.userAgent) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
const bellOn = () => H.cur && bells[uid] && canPush() && Notification.permission === 'granted';
const sw = async () => { await navigator.serviceWorker.register('sw.js'); return navigator.serviceWorker.ready; };
/* À l'ouverture : on remet à jour ce que voient les autres si les notifications ont été coupées ou renouvelées */
async function checkBell() {
  if (!window.PUSH_ON || !home() || !canPush()) return;
  try {
    const s = Notification.permission === 'granted' ? await (await sw()).pushManager.getSubscription() : null;
    if (s && (bells[uid] || home().bell)) { await window.NET.bell(H.cur, s.toJSON()); home().bell = true; saveH(); }
    else if (!s && bells[uid]) await window.NET.bell(H.cur, null);
  } catch (e) {}
}
const bellCard = () => !window.PUSH_ON || !H.cur || rev === null || bellOn() ? '' : `<section class="bell"><div class="w"><h2>Personne ne vous prévient.</h2><p>Pratique, comme excuse. Mais plus pour longtemps.</p><button class="ok" data-a="bell">Activer les notifications</button></div></section>`;

/* Partage */
const link = x => `${location.origin}${location.pathname}#maison=${x}`;
const bellBtn = () => window.PUSH_ON && H.cur ? `<button class="alt full" data-a="${bellOn() ? 'unbell' : 'bell'}">${bellOn() ? 'Couper les notifications ici' : 'Activer les notifications ici'}</button>` : '';
/* Qui vérifie qu'une tâche est vraiment faite */
const trust = o => `<div class="trust">${[['', 'Je vérifie', 'La personne dit « C\'est fait ». Vous allez voir, puis vous touchez « Valider » ou « Refuser ». Conseillé en famille.', !o], ['1', 'On se fait confiance', 'La personne coche, et c\'est réglé. Tout le monde peut aussi modifier les tâches et les tours. Plutôt pour un couple ou une coloc.', o]].map(([v, t, d, p]) => `<button data-a="so" data-id="${v}" aria-pressed="${!!p}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>`;
/* Tâches que chacun fait pour soi : une par personne, montrées sur une seule ligne */
const alike = t => {
  const l = t && t.who.length === 1 ? S.tasks.filter(x => x.name === t.name && x.who.length === 1 && !x.every === !t.every) : [], ids = l.flatMap(x => crew(x.who[0]));
  return l.length > 1 && new Set(ids).size === ids.length && l.filter(x => duo(x.who[0])).length < 2 ? l : [];
};
function taskRows() {
  const seen = new Set();
  return S.tasks.map(t => {
    if (seen.has(t.id)) return '';
    const l = alike(t); l.forEach(x => seen.add(x.id));
    const f = l.length ? `${l.every(x => freq(x) === freq(t)) ? freq(t) : 'Chacun son rythme'}. Chacun de son côté : ${[...l].sort((a, b) => !!duo(b.who[0]) - !!duo(a.who[0])).map(x => nameOf(x.who[0]) + (duo(x.who[0]) ? ' ensemble' : '')).join(', ')}` : freq(t) + (t.who.length === 1 ? `, ${nameOf(t.who[0])}` : '');
    return `<div class="row"><span class="n">${esc(t.name)}<small>${esc(f)}</small></span><button class="alt" data-a="${l.length ? 'own' : 'edit'}" data-id="${t.id}" aria-label="Modifier ${esc(t.name)}">Modifier</button></div>`;
  }).join('');
}
function homes() {
  if (!window.NET) return '';
  const ids = Object.keys(H.list), h = H.cur && home();
  const g = {}; Object.entries(members).forEach(([u, p]) => (g[person(p) ? p : ''] ||= []).push(u));
  const con = Object.entries(g).map(([p, us]) => { const n = us.length, me = us.includes(uid); return `<div class="row">${p ? chip(p) : ''}<span class="n">${esc(p ? person(p).name : 'En visite')}<small>${me ? n > 1 ? `Ce téléphone, et ${n - 1} autre${n > 2 ? 's' : ''} connexion${n > 2 ? 's' : ''}` : 'Ce téléphone' : n > 1 ? `Connecté à ${n} endroits` : 'Connecté'}${window.PUSH_ON ? us.some(u => bells[u]) ? ', notifications activées' : ', notifications coupées' : ''}</small></span></div>`; }).join('');
  return `<h2>Le partage</h2>${!h ? '<p>Chacun voit ses tâches sur son téléphone et dit quand c\'est fait.</p><div class="acts"><button class="go full" data-a="share1">Partager la maison</button></div>'
    : `${con}<div class="acts"><button class="go full" data-a="invite">Inviter quelqu'un</button>${can() ? bellBtn() : ''}${h.k ? '<button class="alt full" data-a="inviteG">Lien pour gérer la maison</button>' : ''}${h.mgr ? `<button class="alt full" data-a="mode">Qui vérifie ? ${S.open ? 'Personne' : 'Ceux qui gèrent'}</button><button class="bad full" data-a="kill">Supprimer la maison partagée</button>` : '<button class="bad full" data-a="leave">Quitter sur ce téléphone</button>'}</div>`}
    ${ids.length > (h ? 1 : 0) || h ? `<h2>Vos maisons</h2><div class="chips">${ids.map(i => `<button data-a="go" data-id="${i}" aria-pressed="${i === H.cur}">${esc(H.list[i].name || 'Maison partagée')}</button>`).join('')}<button data-a="go" data-id="" aria-pressed="${!H.cur}">${h ? 'Une autre, sur ce téléphone' : 'Celle de ce téléphone'}</button></div>` : ''}
    <button class="lk" data-a="paste">Rejoindre une maison avec un lien</button>`;
}
/* Ouvre un lien d'invitation : #maison=CODE ou #maison=CODE.CLE pour gérer */
async function join(hash) {
  const m = /maison=([a-z0-9]{20})(?:\.([a-z0-9]{24}))?/.exec(hash); if (!m || !window.NET) return false;
  const [, id, k] = m; history.replaceState(null, '', location.pathname + location.search);
  if (id === H.cur && !k) return true;
  open('<h2>On frappe à la porte…</h2>');
  try {
    let d = await window.NET.peek(id); if (d) d = tidy(d); if (!d) { open("<h2>Personne ne répond</h2><p>Cette maison n'existe plus. Demandez un nouveau lien.</p>"); return true; }
    if (k) await window.NET.unlock(id, k);
    joining = { id, k, name: d.name };
    open(`<h2>${d.name ? esc(d.name) : 'Bienvenue'}</h2><p class="lab">Vous êtes qui ?</p><div class="acts" style="margin-top:0">${d.people.map(p => `<button class="alt full" data-a="iam" data-id="${esc(p.id)}">${esc(p.name)}${Object.values(d.members).includes(p.id) ? ' <small style="display:inline">(déjà sur un téléphone)</small>' : ''}</button>`).join('')}<button class="full" data-a="iam" data-id="">Personne de la liste</button></div>`);
  } catch (e) { open('<h2>Ça ne répond pas</h2><p>Vérifiez la connexion internet, puis rouvrez le lien.</p>'); }
  return true;
}
let joining = null;
/* Appareils de l'éditrice : jamais comptés dans les statistiques */
function notMe() { CNT.moi(); history.replaceState(null, '', location.pathname + location.search); open('<h2>C\'est noté</h2><p>Les visites de ce téléphone ne sont plus comptées dans les statistiques.</p>'); }
const go = id => { H.cur = id; saveH(); location.reload(); };

/* Calendrier */
let calMode = 'week', calOff = 0, calWho = '';
function occ(days) { const m = {}; S.tasks.forEach(t => plan(t, days).forEach(([d, w]) => (m[d] ||= []).push({ name: t.name, who: w, rare: !t.every || t.every > 1000 }))); return m; }
const dayList = (d, m) => [...(d <= today() ? S.log.filter(x => x.at === d).map(x => ({ name: x.name, who: x.by, st: ST[x.st || 'ok'] })) : []), ...(d >= today() ? (m || occ(gap(d) + 1))[d] || [] : [])];
function who() {
  if (!person(calWho)) calWho = '';
  return `<div class="chips">${S.people.map(p => `<button data-a="cwho" data-id="${p.id}" aria-pressed="${calWho === p.id}">${chip(p.id)}${esc(p.name)}</button>`).join('')}</div>${calWho ? `<p class="mute" style="margin:-6px 0 14px">En couleur : les jours où ${esc(nameOf(calWho))} est là.</p>` : ''}`;
}
const shade = d => { const p = calWho && person(calWho), a = p && here(p, d), b = p && here(p, d, 24), c = p && colorOf(calWho); return a || b ? `style="background:${a && b ? c : `linear-gradient(90deg,${a ? c : '#fff'} 50%,${b ? c : '#fff'} 50%)`}"` : ''; };
const monthAt = o => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth() + o, 1, 12); };
const monthDays = a => Array.from({ length: new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate() }, (_, i) => iso(new Date(a.getFullYear(), a.getMonth(), i + 1, 12)));
function month() {
  const a = monthAt(calOff), ds = monthDays(a), m = occ(Math.max(0, gap(ds.at(-1)) + 1));
  const cells = ds.map((d, i) => {
    const l = dayList(d, m).filter(x => !calWho || isIn(x.who, calWho));
    return `<button class="cell ${d === today() ? 'is' : d < today() ? 'old' : ''}" ${shade(d)} data-a="day" data-id="${d}" aria-label="${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${pl(l.length, 'tâche')}${calWho ? (here(person(calWho), d) || here(person(calWho), d, 24) ? ', là' : ', pas là') : ''}"><b>${i + 1}${l.some(x => x.rare) ? '<sup>*</sup>' : ''}</b>${l.slice(0, 5).map(x => `<i style="background:${calWho ? 'var(--ink)' : colorOf(x.who)}"></i>`).join('')}</button>`;
  }).join('');
  return `<div class="mhead"><button data-a="move" data-id="-1" aria-label="Mois précédent" ${calOff <= -1 ? 'disabled' : ''}>‹</button><h2>${cap(a.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }))}</h2><button data-a="move" data-id="1" aria-label="Mois suivant" ${calOff >= 12 ? 'disabled' : ''}>›</button></div>
    <div class="cal">${DAYS.map(x => `<small>${x}</small>`).join('')}${'<u></u>'.repeat(dow(ds[0]))}${cells}</div>
    <p class="mute" style="margin-top:14px">Un trait par tâche, à la couleur de la personne. L'étoile signale une date à retenir. Touchez un jour pour le détail ou pour ajouter une tâche.</p>`;
}
function year() {
  const m = occ(gap(monthDays(monthAt(11)).at(-1)) + 1), rare = Object.keys(m).sort().flatMap(d => m[d].filter(x => x.rare && (!calWho || isIn(x.who, calWho))).map(x => ({ ...x, d })));
  return `<div class="year">${Array.from({ length: 12 }, (_, o) => {
    const a = monthAt(o), ds = monthDays(a), n = a.toLocaleDateString('fr-FR', { month: 'long' });
    return `<button data-a="goto" data-id="${o}" aria-label="Ouvrir ${n} ${a.getFullYear()}"><b>${cap(n)}${o === 0 || a.getMonth() === 0 ? ` ${a.getFullYear()}` : ''}</b><span class="mm">${'<i></i>'.repeat(dow(ds[0]))}${ds.map((d, i) => `<i class="${d === today() ? 'is' : ''} ${m[d]?.some(x => x.rare) ? 'ev' : ''}" ${shade(d)}>${i + 1}</i>`).join('')}</span></button>`;
  }).join('')}</div>
  <h2>Les dates à retenir</h2>${rare.length ? rare.map(x => line(x.name, nameOf(x.who), x.who, fmt(x.d, { day: 'numeric', month: 'short', year: x.d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }))).join('') : '<p class="mute">Les tâches uniques, mensuelles et annuelles apparaîtront ici.</p>'}
  ${can() ? '<div class="acts"><button class="alt full" data-a="once" data-id="">Ajouter une tâche unique</button></div>' : ''}`;
}

/* Les habitants */
function people() {
  return S.people.map(p => `<div class="row">${chip(p.id)}<span class="n">${esc(p.name)}<small>${presence(p)}${p.reward ? `, récompense : ${esc(low(p.reward))}` : ''}</small></span><button class="alt" data-a="pers" data-id="${p.id}" aria-label="Régler ${esc(p.name)}">Régler</button></div>`).join('')
    + `<form data-f="person" class="add"><input id="pname" maxlength="20" autocomplete="off" placeholder="${S.people.length ? 'Un autre prénom' : 'Votre prénom'}" aria-label="Prénom"><button class="alt">Ajouter</button></form>`;
}
let ed = null;
const PRE = { on: () => null, w1: () => [1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], we: at => [0, 0, 0, 0, at ? 0 : 1, 1, 1, 0, 0, 0, 0, 0, 0, 0] };
/* Quel bouton correspond aux jours cochés, dans un sens ou dans l'autre */
function rhythm(p) {
  if (p.away) return 'off'; if (!p.rot) return 'on';
  const l = p.rot.on.map(x => x ? 1 : 0), a = l.join(''), b = [...l.slice(7), ...l.slice(0, 7)].join('');
  return ['w1', 'we'].find(k => [a, b].includes(PRE[k](p.rot.at).join(''))) || 'own';
}
/* Gagné ou perdu : les deux cas, sous les yeux pendant qu'on remplit */
function sumUp(p) {
  const n = p.jokers ?? 1, w = p.reward ? esc(low(p.reward)) : 'sa récompense', a = n > 1 ? `Jusqu'à ${n} tâches oubliées` : n ? 'Tout est fait, ou 1 seule tâche oubliée' : 'Toutes ses tâches sont faites';
  return `<span class="win1"><small>${a}</small>Gagné : ${w}</span><span class="lost1"><small>${n + 1} tâche${n ? 's oubliées' : ' oubliée'} ou plus</small>Perdu : pas de récompense cette semaine</span><small>Chaque lundi, on recommence à zéro.</small>`;
}
function showSum() {
  const w = $('rw').value.trim(); $('rsum').innerHTML = sumUp({ name: $('en').value.trim(), reward: w, jokers: +$('jn').value });
  D.querySelectorAll('[data-a=idea]').forEach(b => b.setAttribute('aria-pressed', REWARDS[b.dataset.id] === w));
}
/* Dit en clair quand la personne arrive et repart */
function swaps(r) {
  if (!r.at) return ''; const i = r.on.findIndex((x, n) => x && !r.on[(n + 13) % 14]); if (i < 0) return '';
  let j = i; while (r.on[(j + 1) % 14]) j++;
  return `<p class="msg" style="margin-top:8px">Arrive le ${LONG[(i + 6) % 7]} à ${r.at} h.\nRepart le ${LONG[j % 7]}${(i + 6) % 7 === j % 7 ? ' suivant' : ''} à ${r.at} h.</p>`;
}
function persSheet() {
  const p = ed, mon = monday(today()), r = p.rot, k = rhythm(p), y = D.open ? D.scrollTop : 0;
  const lab = i => r.iso ? `Semaines ${i ? 'impaires' : 'paires'}` : i ? 'Semaine prochaine' : 'Cette semaine';
  const range = i => r.iso ? (isoWeek(mon) % 2 === i ? 'en ce moment' : '') : `du ${fmt(plus(mon, i * 7), { day: 'numeric' })} au ${fmt(plus(mon, i * 7 + 6), { day: 'numeric', month: 'short' })}`;
  open(`<h2>${esc(p.name)}</h2><form data-f="pers"><label for="en">Prénom</label><input id="en" maxlength="20" required value="${esc(p.name)}">
    ${p.reward != null ? `<div class="deal"><h3>La récompense</h3><label for="rw">Si ${esc(p.name)} fait ses tâches cette semaine, il ou elle a :</label><input id="rw" maxlength="50" autocomplete="off" value="${esc(p.reward)}" placeholder="Par exemple : la voiture samedi">
      <div class="chips ideas">${REWARDS.map((x, i) => `<button type="button" data-a="idea" data-id="${i}" aria-pressed="${x === p.reward}">${esc(x)}</button>`).join('')}</div>
      <label for="jn">Combien d'oublis on pardonne ?</label><select id="jn">${['Aucun oubli', '1 oubli (1 joker)', '2 oublis (2 jokers)', '3 oublis (3 jokers)'].map((x, n) => `<option value="${n}" ${n === (p.jokers ?? 1) ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <div class="sum" id="rsum" aria-live="polite">${sumUp(p)}</div><button type="button" class="nodeal" data-a="nodeal">Enlever la récompense</button></div>`
    : `<div class="deal"><h3>Une récompense ?</h3><p>Si ${esc(p.name)} fait ses tâches dans la semaine, il ou elle a quelque chose. Par exemple : la voiture samedi. C'est facultatif.</p><button type="button" class="nodeal" data-a="newdeal">Ajouter une récompense</button></div>`}
    <p class="lab">Quand est-il ou elle à la maison ?</p><div class="chips">${[['on', 'Toujours'], ['w1', '1 semaine sur 2'], ['we', '1 week-end sur 2'], ...(k === 'own' ? [['own', 'Jours au choix']] : []), ['off', 'Absent pour le moment']].map(([i, n]) => `<button type="button" data-a="pre" data-id="${i}" aria-pressed="${k === i}">${n}</button>`).join('')}</div>
    ${r && !p.away ? `<p class="mute">Touchez les jours pour les changer. Le rythme se répète toutes les 2 semaines.</p>${[0, 1].map(w => `<div class="fort"><b>${lab(w)} <small>${range(w)}</small></b><div>${DAYS.map((n, j) => `<button type="button" data-a="slot" data-id="${w * 7 + j}" aria-pressed="${!!r.on[w * 7 + j]}">${n}</button>`).join('')}</div></div>`).join('')}
      <label for="rat">À quelle heure change-t-il ou elle de maison ?</label><select id="rat"><option value="">Le matin, journées entières</option>${[12, 13, 14, 15, 16, 17, 18, 19, 20, 21].map(h => `<option value="${h}" ${h === r.at ? 'selected' : ''}>À ${h} h</option>`).join('')}</select>${swaps(r)}
      <div class="chips" style="margin-top:12px"><button type="button" data-a="flip">Inverser les 2 semaines</button><button type="button" data-a="par" aria-pressed="${!!r.iso}">Semaines paires et impaires</button></div>
      <p class="mute">${r.iso ? "Suit le numéro des semaines. Attention : après une année à 53 semaines, comme 2026, deux semaines impaires se suivent début janvier." : 'À choisir si votre organisation suit les semaines paires et impaires.'}</p>` : ''}
    <p class="lab">Vacances et exceptions</p>${(p.exc || []).map((e, i) => `<div class="row"><span class="n">${e.here ? 'Là' : 'Pas là'}<small>du ${fmt(e.from, { day: 'numeric', month: 'short' })} au ${fmt(e.to, { day: 'numeric', month: 'short', year: 'numeric' })}</small></span><button type="button" class="mute" data-a="exdel" data-id="${i}">Retirer</button></div>`).join('')}
    <div class="ex"><select id="xh" aria-label="Présence"><option value="0">Pas là</option><option value="1">Là</option></select><label for="xf">du<input id="xf" type="date"></label><label for="xt">au<input id="xt" type="date"></label><button type="button" class="alt" data-a="exadd">Ajouter ces dates</button></div>
    <p id="terr" class="bad" role="alert"></p><div class="acts"><button class="go full">Enregistrer</button><button type="button" class="bad full" data-a="drop" data-id="${p.id}">Retirer ${esc(p.name)} de la maison</button></div></form>`);
  D.scrollTop = y;
}
const grab = () => { ed.name = $('en').value.trim(); if ($('rw')) { ed.reward = $('rw').value.trim(); ed.jokers = +$('jn').value; } };
const redo = f => { grab(); f(ed); persSheet(); };

const LINKS = `<p class="links"><a href="presentation/">À propos</a> · <a href="mentions-legales/">Mentions légales</a> · <a href="confidentialite/">Confidentialité</a> · <a href="cgu/">CGU</a> · <a href="mailto:contact@chacunsapart-app.fr?subject=%C3%80%20QUI%20LE%20TOUR%20-%20Demande%20d%E2%80%99informations">Contact</a></p>`;
function setup() {
  const pick = S.pick || (S.pick = []);
  return `<h2>Qui participe ?</h2><p class="mute">Mettez-vous dans la liste, ou pas : l'appli marche dans les deux cas. Garde alternée et récompense se règlent ensuite.</p>${people()}
    ${S.keep?.length ? `<h2>Vos tâches sont gardées</h2><p>${esc(S.keep.map(t => t.name).join(', '))}.</p><h2>En ajouter d'autres ?</h2>` : '<h2>Ce qui ne se fait pas tout seul</h2>'}<div class="chips">${PRESETS.filter(p => !S.keep?.some(t => t.name === p[0])).map(p => `<button data-a="pick" data-id="${esc(p[0])}" aria-pressed="${pick.includes(p[0])}">${esc(p[0])}</button>`).join('')}</div>
    <div class="acts"><button class="go full" data-a="start">C'est écrit, on y va</button><button class="full" data-a="demo">Voir un exemple</button>${window.NET ? '<button class="full" data-a="paste">Rejoindre une maison avec un lien</button>' : ''}</div>${LINKS}`;
}
const NAV = [['todo', "Aujourd'hui", 'M4 12l5 5L20 6'], ['week', 'Calendrier', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'], ['stats', 'Les faits', 'M4 6h10M4 12h16M4 18h6'], ['home', 'Maison', 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6']];
function draw() {
  if (S.ready && (!H.cur || rev !== null) && S.tasks.map(settle).some(Boolean) && can()) save();
  drawTop();
  $('nav').hidden = !S.ready;
  $('nav').innerHTML = NAV.map(n => `<button data-a="tab" data-id="${n[0]}" ${tab === n[0] ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${n[2]}"/></svg>${n[1]}</button>`).join('');
  const b = S.ready && tab === 'todo'; $('main').className = b ? 'bands' : '';
  $('main').innerHTML = b ? VIEWS.todo() : `<div class="w">${S.ready ? VIEWS[tab]() : setup()}</div>`;
}
const commit = () => { save(); draw(); if (saveFailed) toast("Impossible d'enregistrer sur cet appareil."); };
const keepY = f => { const y = D.scrollTop; f(); D.scrollTop = y; };
const stay = f => { const y = scrollY; f(); scrollTo(0, y); };
let tt;
function toast(m, u) {
  undo = u || null; clearTimeout(tt);
  $('toast').innerHTML = `<span>${esc(m)}</span>${u ? '<button data-a="undo">Annuler</button>' : ''}`;
  $('toast').hidden = false; tt = setTimeout(() => { $('toast').hidden = true; undo = null; }, 7000);
}
const D = $('dlg');
const open = h => { D.innerHTML = `<button class="shut" data-a="close" aria-label="Fermer">×</button>` + h; if (!D.open) { D.tabIndex = -1; D.showModal(); D.focus({ preventScroll: true }); } D.scrollTop = 0; };
const close = () => D.open && D.close();
D.addEventListener('click', e => { if (e.target === D) close(); });

/* Fait, pas fait */
const YES = ['Fait. On garde une trace, on ne sait jamais.', 'Fait. Sans même le demander dix fois.', 'Fait. Comme quoi.', "Fait. Et personne n'a crié."];
function finish(t, keep) {
  const n = t.every ? advance(t, t.due, t.turn, keep) : null; t.rem = 0; t.no = 0;
  if (n) [t.due, t.turn] = n;
  else if (t.every) t.due = step(t, today());
  else if (keep) t.due = plus(today(), 1);
  else S.tasks = S.tasks.filter(x => x !== t);
  return n;
}
function markDone(t, by) {
  const old = copy(S), c = claimOf(t), rest = crew(t.turn).filter(id => !isIn(by, id)), other = !crew(by).some(id => isIn(t.turn, id));
  if (rest.length) note(t, rest.join('+'), 'miss', `fait par ${nameOf(by)}`);
  note(t, by, !other && (c && !c.ex ? c.at : today()) > t.due ? 'late' : 'ok');
  CNT.add(['t']); const n = finish(t); close(); commit(); stamp(STAMPS[S.log.length % STAMPS.length]);
  toast((other ? `Noté. Merci ${nameOf(by)}.` : YES[S.log.length % YES.length]) + (n ? ` Ensuite : ${nameOf(n[1])}, ${on(n[0])}.` : ''), old);
}
function markMiss(t, ex) {
  const old = copy(S), u = t.turn; note(t, u, 'miss', ex);
  const n = finish(t, true); close(); commit();
  const k = crew(u).map(id => person(id)).filter(p => p && deal(p)).map(p => { const d = deal(p), w = duo(u) ? `${p.name} : ` : ''; return w + (d.lost ? `${p.reward} : perdu cette semaine.` : d.left ? `reste ${pl(d.left, 'joker')}.` : 'plus aucun joker.'); }).join(' ');
  toast(['Noté.', k, !t.every ? "C'est reporté à demain." : n?.[1] === u ? `Le prochain tour est encore pour ${nameOf(u)}.` : ''].filter(Boolean).join(' '), old);
}
function shareSheet(title, text, id = '') {
  open(`<h2>${esc(title)}</h2><div class="msg" id="msg">${esc(text)}</div><div class="acts"><a class="btn wa" target="_blank" rel="noopener" data-a="sent" data-id="${id}" href="https://wa.me/?text=${encodeURIComponent(text)}">Envoyer sur WhatsApp</a><button class="alt full" data-a="copy" data-id="${id}">Copier le message</button></div>`);
}
/* Tours d'une tâche en cours de réglage : F.ind = chacun son tour, F.eq = par équipes */
let F = null;
const units = () => F.eq ? F.eq.filter(l => l.length).map(l => S.people.map(p => p.id).filter(id => l.includes(id)).join('+')) : F.ind;
function turns() {
  const e = +$('te').value, b = (a, id, on, x = '') => `<button type="button" data-a="${a}" data-id="${id}" ${x} aria-pressed="${on}">${esc(nameOf(id))}</button>`;
  $('whw').innerHTML = !e ? '' : `<p class="lab">Les tours</p><div class="switch two3"><button type="button" data-a="tmode" data-id="" aria-pressed="${!F.eq}">Chacun son tour</button><button type="button" data-a="tmode" data-id="1" aria-pressed="${!!F.eq}">Par équipes</button></div>`
    + (F.eq ? F.eq.map((l, i) => `<div class="tour"><p><b>Tour ${i + 1}</b>${F.eq.length > 2 ? `<button type="button" class="mute" data-a="tdel" data-id="${i}">Retirer</button>` : ''}</p><div class="chips">${S.people.map(p => b('tin', p.id, l.includes(p.id), `data-i="${i}"`)).join('')}</div></div>`).join('') + '<button type="button" class="alt full" data-a="tadd">Ajouter un tour</button>'
      : `<div class="chips" style="margin:0">${S.people.map(p => b('part', p.id, F.ind.includes(p.id))).join('')}</div>`);
  const l = e ? units() : [...S.people.map(p => p.id), ...(duo(F.turn) ? [F.turn] : [])]; if (!l.includes(F.turn)) F.turn = l[0];
  $('tw').innerHTML = l.map(u => `<option value="${u}" ${u === F.turn ? 'selected' : ''}>${esc(nameOf(u))}</option>`).join('');
  const oth = S.tasks.filter(t => t.every && t.id !== F.id);
  $('tsm').innerHTML = e && F.eq && oth.length ? `<p class="lab">Mêmes jours et mêmes tours aussi pour</p><div class="chips" style="margin:0">${oth.map(t => `<button type="button" data-a="toggle" data-same="${t.id}" aria-pressed="${!!F.same?.includes(t.id)}">${esc(t.name)}</button>`).join('')}</div>` : '';
  preview();
}
/* Montre les prochains passages, pour vérifier d'un coup d'œil */
function preview() {
  const e = +$('te').value, who = units(), wd = [...D.querySelectorAll('[data-wd][aria-pressed=true]')].map(b => +b.dataset.wd), z = $('tpv'); let due = $('td').value;
  if (z.hidden = !e || !due || who.length < 2 || e === 100 && !wd.length) return;
  if (e === 100) while (!wd.includes(dow(due))) due = plus(due, 1);
  const t = { every: e, wd, dom: +due.slice(8), due, who, turn: F.turn, hour: +$('th').value || 0 }, out = []; let o = [due, there(F.turn, due, t.hour) ? F.turn : after(t, F.turn, due) || F.turn];
  while (o && out.length < 4) { out.push(o); o = advance(t, o[0], o[1]); }
  const w = e * who.length / 7;
  z.textContent = out.map(([d, u]) => `${cap(fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }))} : ${nameOf(u)}`).join('\n') + (e < 100 && e % 7 === 0 ? `\nChaque tour revient toutes les ${w} semaines.` : '');
}
function editSheet(t, pre) {
  const x = t || { name: '', every: 7, due: today(), who: S.people.map(p => p.id), turn: S.people[0]?.id, ...pre }, wd = x.wd?.length ? x.wd : [dow(x.due)];
  F = { id: t?.id, ind: x.who.filter(u => !duo(u)), eq: x.who.some(duo) ? x.who.map(crew) : null, turn: x.turn };
  open(`<h2>${t ? 'Modifier la tâche' : 'Nouvelle tâche'}</h2><form data-f="task" data-id="${t ? t.id : ''}">
    <label for="tn">Quoi</label><input id="tn" required maxlength="40" value="${esc(x.name)}" placeholder="Vider le lave-vaisselle">
    <label for="te">Fréquence</label><select id="te">${FREQ.map(f => `<option value="${f[0]}" ${f[0] === x.every ? 'selected' : ''}>${f[1]}</option>`).join('')}</select>
    <div id="wdw" class="fort"><div>${DAYS.map((n, i) => `<button type="button" data-a="toggle" data-wd="${i}" aria-pressed="${wd.includes(i)}">${n}</button>`).join('')}</div></div>
    <div id="dyw" class="fort"><p class="lab">Quel jour de la semaine</p><div>${DAYS.map((n, i) => `<button type="button" data-a="weekday" data-id="${i}" aria-pressed="${dow(x.due) === i}">${n}</button>`).join('')}</div></div>
    <label for="td" id="tdl">Prochaine fois</label><input id="td" type="date" required value="${x.due}">
    <label for="th">Avant quelle heure</label><select id="th"><option value="">Dans la journée</option>${[8, 12, 14, 18, 19, 20, 21, 22].map(h => `<option value="${h}" ${h === x.hour ? 'selected' : ''}>${h} h</option>`).join('')}</select>
    ${window.PUSH_ON ? `<label for="tb">Le rappel sur le téléphone</label><div class="two2"><select id="tbd" aria-label="Quel jour">${[[0, 'Le jour même'], [1, 'La veille'], [2, '2 jours avant'], [7, 'Une semaine avant']].map(([v, n]) => `<option value="${v}" ${v === (x.bd || 0) ? 'selected' : ''}>${n}</option>`).join('')}</select><select id="tb"><option value="">Heure conseillée</option>${Array.from({ length: 14 }, (_, i) => i + 8).map(h => `<option value="${h}" ${h === x.bh ? 'selected' : ''}>à ${h} h</option>`).join('')}</select></div><label class="tick" id="tnl"><input id="tnag" type="checkbox" ${x.nag ? 'checked' : ''}>Relancer chaque jour tant que ce n'est pas fait</label><p class="mute" id="tbi"></p>` : ''}
    <div id="whw"></div>
    <label for="tw" id="twl">Prochain tour</label><select id="tw"></select><p id="tpv" class="msg"></p><div id="tsm"></div>
    <p id="terr" class="bad" role="alert"></p>
    <div class="acts"><button class="go full">Enregistrer</button>${t ? `<button type="button" class="bad full" data-a="del" data-id="${t.id}">Supprimer la tâche</button>` : ''}</div></form>`);
  kind();
}
function bellHint() {
  if (!$('tb')) return; const e = +$('te').value, due = $('td').value; if (!due) return;
  const t = { id: '', every: e === 100 ? 7 : e, due, hour: +$('th').value || 0, bh: +$('tb').value || 0, bd: +$('tbd').value || 0 }, b = bellFor(t);
  $('tbi').textContent = `Un rappel ${e === 1 ? 'par jour' : e === 100 ? 'chaque jour choisi' : e === 7 ? `par semaine, le ${LONG[dow(b.day)]}` : e ? `à chaque fois, le prochain ${on(b.day)}` : on(b.day)} à ${b.hour} h.`;
}
function kind() { const e = +$('te').value; $('dyw').hidden = ![7, 14, 28].includes(e); if ($('tb')) { $('tbd').hidden = $('tnl').hidden = e === 1; $('tbd').parentElement.classList.toggle('one', e === 1); } bellHint(); turns(); $('wdw').hidden = e !== 100; $('whw').hidden = !e; $('tdl').textContent = e ? 'Prochaine fois' : 'Quel jour'; $('twl').textContent = e ? 'Prochain tour' : 'Pour qui'; }

const ACT = {
  tab(id) { tab = id; draw(); scrollTo(0, 0); },
  done(id) { const t = task(id); if (t) markDone(t, t.turn); },
  by(id, b) { const t = task(b.dataset.t); if (t) markDone(t, id); },
  miss(id) {
    const t = task(id), c = claimOf(t);
    if (c?.ex) return markMiss(t, c.ex);
    open(`<h2>Et l'excuse, cette fois ?</h2><p class="mute">${esc(nameOf(t.turn))}, ${esc(low(t.name))}</p><div class="excs">${EXCUSES.map((e, i) => `<button data-a="excuse" data-id="${i}" data-t="${id}">${esc(e)}</button>`).join('')}</div>`);
  },
  refuse(id) { const t = task(id), old = copy(S); t.no = (t.no || 0) + 1; drops.push(id); delete claims[id]; commit(); toast(`Refusé. ${nameOf(t.turn)} ${duo(t.turn) ? 'sont priés de revoir leur' : 'est prié de revoir sa'} copie.`, old); },
  async claim(id) { const t = task(id); await ACT.say(t, { due: t.due, at: today(), by: mine() }) && toast("Noté. Quelqu'un va venir vérifier."); },
  plead(id) { open(`<h2>On vous écoute.</h2><div class="excs">${EXCUSES.map((e, i) => `<button data-a="pleaded" data-id="${i}" data-t="${id}">${esc(e)}</button>`).join('')}</div>`); },
  async pleaded(i, b) { const t = task(b.dataset.t); close(); await ACT.say(t, { due: t.due, at: today(), by: mine(), ex: EXCUSES[i] }) && toast('Excuse transmise. Sans garantie.'); },
  unclaim(id) { ACT.say(task(id), null); },
  async say(t, v) { try { await window.NET.claim(H.cur, t.id, v); return true; } catch (e) { toast("Pas de connexion : rien n'a été envoyé."); } },
  share1() {
    if (!S.people.length) return toast("Ajoutez d'abord les prénoms.");
    open(`<h2>Partager la maison</h2><p>Chacun verra ses tâches sur son propre téléphone. Vous lui envoyez un lien, il n'y a pas de compte à créer.</p><label for="sm">Qui êtes-vous ?</label><select id="sm">${S.people.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}<option value="">Je ne suis pas dans la liste</option></select>
      <p class="lab">Quand quelqu'un dit « C'est fait »</p>${trust(false)}
      <p class="mute" style="margin-top:14px">Les prénoms, les tâches et l'historique seront enregistrés en ligne. Toute personne qui a le lien peut les voir.</p><div class="acts"><button class="go full" data-a="share2">Créer le lien</button></div>`);
  },
  async share2(_, b) {
    const me = $('sm').value; S.open = D.querySelector('[data-a=so][aria-pressed=true]').dataset.id === '1'; b.disabled = true; b.textContent = 'Un instant…';
    try {
      const { id, k } = await window.NET.create(S, me); CNT.add(['g']); H.list[id] = { k, me, mgr: true, name: S.name }; H.cur = id; H.fresh = true; saveH();
      localStorage.setItem(`${KEY}:${id}`, JSON.stringify(S)); localStorage.removeItem(KEY); location.reload();
    } catch (e) { b.disabled = false; b.textContent = 'Réessayer'; toast('Le partage n\'a pas marché. Vérifiez la connexion.'); }
  },
  invite() { shareSheet('Inviter dans la maison', `Voilà nos tâches à la maison. Ouvre le lien et choisis ton prénom, c'est tout :\n${link(H.cur)}`); },
  inviteG() { open(`<h2>Lien pour gérer</h2><p>Il permet de tout modifier et de valider. À garder pour vous, ou à envoyer à l'autre adulte de confiance. Il sert aussi à retrouver la maison sur un nouveau téléphone.</p><div class="msg" id="msg">${esc(link(`${H.cur}.${home().k}`))}</div><div class="acts"><button class="go full" data-a="copy">Copier le lien</button></div>`); },
  so(id) { D.querySelectorAll('[data-a=so]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); },
  mode() { open(`<h2>Qui vérifie ?</h2><p class="lab">Quand quelqu'un dit « C'est fait »</p>${trust(S.open)}<div class="acts"><button class="go full" data-a="mode2">Enregistrer</button></div>`); },
  mode2() { S.open = D.querySelector('[data-a=so][aria-pressed=true]').dataset.id === '1'; close(); commit(); toast(S.open ? 'On se fait confiance. Chacun coche soi-même.' : "C'est vous qui vérifiez."); },
  async iam(pid) {
    const { id, k, name } = joining;
    try { await window.NET.member(id, pid); } catch (e) { return toast('Ça n\'a pas marché. Réessayez.'); }
    if (!H.list[id]) CNT.add(['j']);
    H.list[id] = { ...H.list[id], me: pid, name, ...(k ? { k, mgr: true } : {}) }; go(id);
  },
  async whoami() { joining = { id: H.cur, name: S.name }; open(`<h2>Vous êtes qui ?</h2><div class="acts">${S.people.map(p => `<button class="alt full" data-a="iam" data-id="${p.id}">${esc(p.name)}</button>`).join('')}</div>`); },
  paste() { open(`<h2>Rejoindre une maison</h2><label for="pl">Collez le lien reçu</label><input id="pl" autocomplete="off" placeholder="https://…"><div class="acts"><button class="go full" data-a="pasted">Rejoindre</button></div>`); },
  async pasted() { if (/#moi$/.test($('pl').value.trim())) return notMe(); if (!/maison=[a-z0-9]{20}/.test($('pl').value)) return toast('Ce lien ne mène à aucune maison.'); join($('pl').value); },
  go(id) { if (id !== H.cur) go(id); else close(); },
  async bell(_, b) {
    if (!canPush()) return open(iPhone ? '<h2>Une étape avant</h2><p>Sur iPhone, les notifications ne marchent que depuis l\'écran d\'accueil.</p><ol class="how"><li>Touchez « Copier le lien » ci-dessous.</li><li>Touchez le bouton Partager du navigateur (le carré avec une flèche), puis « Sur l\'écran d\'accueil ».</li><li>Ouvrez l\'appli depuis sa nouvelle icône et touchez « Rejoindre une maison avec un lien », tout en bas, et collez-le.</li><li>Touchez à nouveau « Activer les notifications ».</li></ol><div class="msg" id="msg">' + esc(link(home().k ? `${H.cur}.${home().k}` : H.cur)) + '</div><div class="acts"><button class="go full" data-a="copy">Copier le lien</button></div>' : "<h2>Pas sur ce navigateur</h2><p>Ouvrez l'appli dans Chrome, Edge, Firefox ou Safari, hors navigation privée.</p>");
    const p = await Notification.requestPermission();
    if (p !== 'granted') return open("<h2>C'est bloqué</h2><p>Les notifications sont refusées pour cette appli. Autorisez-les dans les réglages du téléphone ou du navigateur, puis réessayez.</p>");
    b.disabled = true; b.textContent = 'Un instant…';
    try {
      const k = await window.NET.pushKey(), r = await sw(); if (!k) throw 0;
      const s = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
      await window.NET.bell(H.cur, s.toJSON()); home().bell = true; saveH(); bells[uid] = true; stay(draw); CNT.once('b');
      r.showNotification("C'est branché.", { body: "À partir de maintenant, « j'avais pas vu » ne marche plus.", icon: 'icon-192.png', badge: 'badge.png' });
    } catch (e) { stay(draw); toast("Ça n'a pas marché. Vérifiez la connexion et réessayez."); }
  },
  async unbell() { try { await window.NET.bell(H.cur, null); home().bell = false; saveH(); delete bells[uid]; stay(draw); toast('Notifications coupées ici. Les autres peuvent le voir.'); } catch (e) { toast('Pas de connexion. Réessayez.'); } },
  leave() { open(`<h2>Quitter la maison ?</h2><p>Elle disparaît de ce téléphone. Les autres la gardent, et vos tours aussi.</p><div class="acts"><button class="go full" data-a="left">Quitter</button><button class="alt full" data-a="close">Rester</button></div>`); },
  async left() { try { if (bells[uid]) await window.NET.bell(H.cur, null); await window.NET.member(H.cur, null); } catch (e) {} delete H.list[H.cur]; try { localStorage.removeItem(SK); } catch (e) {} go(''); },
  kill() { open(`<h2>Supprimer pour tout le monde ?</h2><p>La maison, les tâches et l'historique seront effacés de tous les téléphones. C'est définitif.</p><div class="acts"><button class="go full" data-a="killed">Oui, supprimer</button><button class="alt full" data-a="close">Garder la maison</button></div>`); },
  async killed() { try { await window.NET.remove(H.cur); } catch (e) { return toast("Pas de connexion : rien n'a été supprimé."); } },
  excuse(i, b) { markMiss(task(b.dataset.t), EXCUSES[i]); },
  open(id) {
    if (!can()) { const t = task(id); return open(`<h2>${esc(t.name)}</h2><p>${esc(nameOf(t.turn))}, ${esc(when(t))}</p><p class="mute">${esc(freq(t))}.</p>${job(t, person(isIn(t.turn, mine()) ? mine() : crew(t.turn)[0])).replace(/<button class="tx".*?<\/button>/s, '').replace('class="job', 'class="acts two') }`); }
    const t = task(id), o = S.people.filter(p => !isIn(t.turn, p.id)), nx = t.every ? advance(t, t.due, t.turn) : null, sw = t.every ? after(t, t.turn, t.due < today() ? today() : t.due) : null;
    open(`<h2>${esc(t.name)}</h2><p>${esc(nameOf(t.turn))}, ${esc(when(t))}</p><p class="mute">${esc(freq(t))}.${nx ? ` Ensuite : ${esc(nameOf(nx[1]))}, ${esc(on(nx[0]))}.` : ''}</p>
      <div class="acts"><button class="go full" data-a="remind" data-id="${id}">Laisser l'appli faire le rappel</button><button class="alt full" data-a="done" data-id="${id}">Fait</button><button class="alt full" data-a="miss" data-id="${id}">Pas fait</button>
      ${sw && sw !== t.turn ? `<button class="alt full" data-a="skip" data-id="${id}">Échanger avec ${esc(nameOf(sw))}</button>` : ''}<button class="alt full" data-a="edit" data-id="${id}">Modifier</button></div>
      ${duo(t.turn) ? `<p class="lab">Un seul a travaillé ?</p><div class="chips">${crew(t.turn).map(x => `<button data-a="by" data-id="${x}" data-t="${id}">Seulement ${esc(nameOf(x))}</button>`).join('')}</div>` : ''}
      ${o.length ? `<p class="lab">Quelqu'un l'a fait à ${duo(t.turn) ? 'leur' : 'sa'} place ?</p><div class="chips">${o.map(p => `<button data-a="by" data-id="${p.id}" data-t="${id}">${esc(p.name)}</button>`).join('')}</div>` : ''}`);
  },
  skip(id) {
    const t = task(id), old = copy(S), a = t.turn, b = after(t, a, t.due < today() ? today() : t.due), i = t.who.indexOf(a), j = t.who.indexOf(b);
    t.who[i] = b; t.who[j] = a; t.turn = b; close(); commit(); toast(`Marché conclu : ${nameOf(b)} prend ce tour, ${nameOf(a)} fera le suivant.`, old);
  },
  remind(id) { shareSheet('Le rappel', remindText(task(id)), id); },
  send(id) { shareSheet('Sa semaine', weekOf(person(id))); },
  share() { shareSheet('Le planning de la semaine', allWeek()); },
  sent(id) { const t = task(id); if (t) { t.rem = (t.rem || 0) + 1; save(); } setTimeout(() => { close(); draw(); }, 300); },
  async copy(id) { try { await navigator.clipboard.writeText($('msg').textContent); ACT.sent(id); toast('Message copié.'); } catch (e) { const r = document.createRange(); r.selectNodeContents($('msg')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } },
  /* Tirage au sort parmi les présents */
  draw() {
    const l = S.people.filter(p => here(p, today(), nowH())), abs = S.people.filter(p => !l.includes(p));
    open(`<h2>Un volontaire ?</h2><p>Besoin d'un coup de main, et personne ne bouge ? L'appli en choisit un au hasard.</p><label for="dn">De quoi avez-vous besoin ?</label><input id="dn" maxlength="40" autocomplete="off" placeholder="Par exemple : aller chercher le pain"><p class="lab">Qui peut être choisi ?</p><div class="chips" style="margin:0">${l.map(p => `<button data-a="toggle" data-id="${p.id}" aria-pressed="true">${esc(p.name)}</button>`).join('')}</div>${abs.length ? `<p class="mute" style="margin-top:8px">Pas à la maison aujourd'hui : ${esc(abs.map(p => p.name).join(', '))}.</p>` : ''}<p id="terr" class="bad" role="alert"></p><div id="slot" class="slot" role="status" hidden></div><div id="dact" class="acts"><button class="go full" data-a="roll">Tirer au sort</button></div>`);
  },
  roll() {
    const l = [...D.querySelectorAll('[data-a=toggle][aria-pressed=true]')].map(b => b.dataset.id), z = $('slot');
    if (!$('dn').value.trim()) { $('terr').textContent = 'Écrivez d\'abord ce qu\'il faut faire.'; return $('dn').focus(); }
    if (l.length < 2) return $('terr').textContent = 'Choisissez au moins deux personnes.';
    $('terr').textContent = ''; z.hidden = false; z.classList.remove('win');
    const w = l[Math.floor(Math.random() * l.length)], n = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 20; let k = 0;
    $('dact').innerHTML = '';
    const go = () => {
      if (!z.isConnected) return;
      const id = k < n ? l[k % l.length] : w; z.textContent = nameOf(id); z.style.background = colorOf(id);
      if (k++ < n) return setTimeout(go, 50 + k * k * .7);
      z.classList.add('win'); $('dact').innerHTML = `<p style="text-align:center">Merci ${esc(nameOf(w))}, volontaire du jour ! Applaudissements.</p><button class="go full" data-a="drawn" data-id="${w}">Ajouter à ses tâches du jour</button><button class="alt full" data-a="close">Ne pas l'ajouter</button>`;
    }; go();
  },
  drawn(id) { const n = $('dn').value.trim() || 'Un coup de main'; S.tasks.push({ id: rid(), name: n, every: 0, due: today(), who: [id], turn: id }); close(); tab = 'todo'; commit(); toast(`${nameOf(id)} : ${low(n)}. C'est écrit.`); },
  edit(id) { if (!S.people.length) return toast("Ajoutez d'abord une personne."); editSheet(task(id)); },
  once(d) { editSheet(null, { every: 0, due: d || today() }); },
  tmode(v) { F.eq = v ? (F.eq || [duo(F.turn) ? crew(F.turn) : [], []]) : null; if (!v && !F.ind.length) F.ind = S.people.map(p => p.id); keepY(turns); },
  part(id) { F.ind = F.ind.includes(id) ? F.ind.filter(x => x !== id) : [...F.ind, id]; keepY(turns); },
  tin(id, b) { const i = +b.dataset.i, l = F.eq[i]; F.eq[i] = l.includes(id) ? l.filter(x => x !== id) : [...l, id]; keepY(turns); },
  tadd() { F.eq.push([]); keepY(turns); },
  tdel(i) { F.eq.splice(+i, 1); keepY(turns); },
  weekday(i) { let d = today(); while (dow(d) !== +i) d = plus(d, 1); $('td').value = d; $('dyw').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.id === i)); bellHint(); preview(); },
  own(id) {
    const t = task(id); if (!t || !can()) return; const l = alike(t).length ? alike(t) : [t], has = p => l.some(x => isIn(x.who[0], p.id)), tm = l.map(x => x.who[0]).find(duo), c = (k, p, on) => `<button data-a="ownt" data-${k}="${p.id}" aria-pressed="${!!on}">${esc(p.name)}</button>`;
    open(`<h2>${esc(t.name)}</h2><p>Chacun le fait de son côté, quand c'est son jour.</p><p class="lab">Pour qui ?</p><div class="chips" style="margin:0">${S.people.map(p => c('own', p, has(p))).join('')}</div>
      ${S.people.length > 1 ? `<p class="lab">Qui le fait en équipe ?</p><p class="mute" style="margin:-4px 0 8px">Facultatif. Par exemple, deux personnes qui dorment dans le même lit.</p><div class="chips" style="margin:0">${S.people.map(p => c('team', p, tm && isIn(tm, p.id))).join('')}</div>` : ''}<p class="bad" id="terr" role="alert"></p><div class="acts"><button class="go full" data-a="own2" data-id="${id}">Enregistrer</button></div>
      <p class="lab">Changer le jour ou l'heure</p>${l.map(x => `<div class="row">${chip(x.who[0])}<span class="n">${esc(nameOf(x.who[0]))}<small>${esc(cap(when(x)))}</small></span><button class="alt" data-a="edit" data-id="${x.id}" aria-label="Modifier pour ${esc(nameOf(x.who[0]))}">Modifier</button></div>`).join('')}
      <div class="acts">${S.people.length > 1 ? `<button class="alt full" data-a="ownr" data-id="${id}">Le faire plutôt à tour de rôle</button>` : ''}<button class="bad full" data-a="own0" data-id="${id}">Supprimer pour tout le monde</button></div>`);
  },
  ownt(_, b) {
    const on = b.getAttribute('aria-pressed') !== 'true', p = b.dataset.own || b.dataset.team; $('terr').textContent = ''; b.setAttribute('aria-pressed', on);
    if (b.dataset.team && on) D.querySelector(`[data-own="${p}"]`).setAttribute('aria-pressed', true);
    if (b.dataset.own && !on) D.querySelector(`[data-team="${p}"]`)?.setAttribute('aria-pressed', false);
  },
  own2(id) {
    const t = task(id); if (!t || !can()) return close(); const l = alike(t).length ? alike(t) : [t], got = k => [...D.querySelectorAll(`[data-${k}][aria-pressed=true]`)].map(b => b.dataset[k]), on = got('own'), tm = got('team');
    if (!on.length) return $('terr').textContent = 'Choisissez au moins une personne.';
    if (tm.length === 1) return $('terr').textContent = 'Une équipe, c\'est au moins deux personnes.';
    const want = [...(tm.length ? [tm.join('+')] : []), ...on.filter(p => !tm.includes(p))], old = copy(S), gone = l.filter(x => !want.includes(x.who[0])), fresh1 = want.filter(u => !l.some(x => x.who[0] === u));
    const add = fresh1.map(u => { const n = { ...copy(l.find(x => crew(x.who[0]).some(p => isIn(u, p))) || t), id: rid(), who: [u], turn: u }; delete n.rem; delete n.no; while (n.every && n.due < today()) n.due = step(n, n.due); return n; });
    S.tasks.splice(S.tasks.indexOf(l.at(-1)) + 1, 0, ...add); S.tasks = S.tasks.filter(x => !gone.includes(x));
    close(); stay(commit); toast(gone.length || add.length ? `C'est noté : ${want.map(u => nameOf(u) + (duo(u) ? ' ensemble' : '')).join(', ')}.` : 'Rien à changer.', gone.length || add.length ? old : null);
  },
  ownr(id) {
    const t = task(id); if (!t || !can()) return close(); const l = alike(t).length ? alike(t) : [t], who = l.map(x => x.who[0]);
    editSheet({ ...copy(t), who: who.length > 1 ? who : S.people.map(p => p.id), turn: t.turn }); F.merge = l.filter(x => x !== t).map(x => x.id);
  },
  own0(id) { const t = task(id); if (!t || !can()) return close(); const old = copy(S), l = alike(t).length ? alike(t) : [t]; S.tasks = S.tasks.filter(x => !l.includes(x)); close(); stay(commit); toast(`« ${t.name} » supprimé pour tout le monde.`, old); },
  toggle(id, b) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); if (b.dataset.same) F.same = [...D.querySelectorAll('[data-same][aria-pressed=true]')].map(x => x.dataset.same); if (b.dataset.wd) preview(); },
  fix(i) {
    const x = S.log[i]; if (!x || !can()) return; fixing = JSON.stringify(x);
    open(`<h2>Corriger</h2><p>${esc(x.name)} : noté « ${ST[x.st || 'ok']} » pour ${esc(nameOf(x.by))}.</p>${S.people.length > 1 ? `<p class="lab">En fait, c'était :</p><div class="chips">${S.people.filter(p => p.id !== x.by).map(p => `<button data-a="fixed" data-id="${p.id}">${chip(p.id)}${esc(p.name)}</button>`).join('')}</div>` : ''}<div class="acts"><button class="bad full" data-a="fixed" data-id="">Effacer cette ligne</button><button class="alt full" data-a="close">Ne rien changer</button></div><p class="mute">Cela corrige l'historique, pas les prochains tours.</p>`);
  },
  fixed(id) {
    const i = S.log.findIndex(x => JSON.stringify(x) === fixing); close(); if (i < 0 || !can()) return toast('Cette ligne a déjà changé.');
    const old = copy(S), x = S.log[i];
    if (id) x.by = id; else S.log.splice(i, 1);
    stay(commit); toast(id ? `C'est corrigé : c'était ${nameOf(id)}.` : 'Ligne effacée.', old);
  },
  del(id) { const old = copy(S), t = task(id); S.tasks = S.tasks.filter(x => x !== t); close(); commit(); toast(`« ${t.name} » supprimé.`, old); },
  pers(id) { ed = copy(person(id)); if (ed.rot && !ed.rot.iso) { const m = monday(today()); ed.rot = { ...(ed.rot.at ? { at: ed.rot.at } : {}), from: m, on: Array.from({ length: 14 }, (_, i) => ed.rot.on[slot(ed, plus(m, i))]) }; } close(); persSheet(); },
  newdeal() { redo(p => { p.reward = ''; p.jokers ??= 1; }); },
  idea(i) { $('rw').value = REWARDS[i]; showSum(); },
  nodeal() { redo(p => { delete p.reward; }); },
  pre(id) { if (id === 'own') return; redo(p => { p.away = id === 'off'; if (p.away) return; const at = p.rot?.at, on = PRE[id](at); if (!on) { delete p.rot; return; } p.rot = { ...(at ? { at } : {}), ...(p.rot?.iso ? { iso: true, on } : { from: monday(today()), on }) }; }); },
  /* Un week-end qui commence le vendredi soir : le vendredi en journée ne compte plus */
  rat(h) { redo(p => { const we = rhythm(p) === 'we', o = p.rot.on, second = o.indexOf(1) > 6; if (h) p.rot.at = h; else delete p.rot.at; if (we) { const on = PRE.we(h); p.rot.on = second ? [...on.slice(7), ...on.slice(0, 7)] : on; } }); },
  slot(i) { redo(p => { p.rot.on[i] = p.rot.on[i] ? 0 : 1; }); },
  flip() { redo(p => { p.rot.on = [...p.rot.on.slice(7), ...p.rot.on.slice(0, 7)]; }); },
  par() { redo(p => { const o = p.rot.on, on = isoWeek(today()) % 2 ? [...o.slice(7), ...o.slice(0, 7)] : o; p.rot = { ...(p.rot.at ? { at: p.rot.at } : {}), ...(p.rot.iso ? { from: monday(today()), on } : { iso: true, on }) }; }); },
  exadd() {
    const f = $('xf').value, t = $('xt').value, h = $('xh').value === '1';
    if (!f || !t || t < f) return $('terr').textContent = 'Indiquez une date de début et une date de fin.';
    redo(p => (p.exc ||= []).push({ from: f, to: t, here: h }));
  },
  exdel(i) { redo(p => p.exc.splice(+i, 1)); },
  drop(id) {
    if (S.ready && S.people.length < 2) return $('terr').textContent = 'Il faut au moins une personne dans la maison.';
    const old = copy(S), n = nameOf(id); dropPerson(id); close(); commit(); toast(`${n} ne fait plus partie des tours.`, old);
  },
  cal(id) { calMode = id; calOff = 0; draw(); },
  move(id) { calOff += +id; stay(draw); },
  cwho(id) { calWho = calWho === id ? '' : id; stay(draw); },
  goto(o) { calMode = 'month'; calOff = +o; draw(); scrollTo(0, 0); },
  day(d) {
    const l = dayList(d), h = S.people.map(p => { const a = here(p, d), b = here(p, d, 24); return a || b ? esc(p.name) + (a && b ? '' : a ? ` (jusqu'à ${p.rot.at} h)` : ` (dès ${p.rot.at} h)`) : ''; }).filter(Boolean);
    open(`<h2>${cap(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>${S.people.some(varies) ? `<p class="mute">${h.length ? 'À la maison : ' + h.join(', ') : 'Personne à la maison'}</p>` : ''}${l.length ? l.map(x => line(x.name, nameOf(x.who), x.who, x.st || 'prévu')).join('') : `<p style="margin-top:12px">${d < today() ? "Rien n'a été noté ce jour-là." : 'Rien. Ça existe.'}</p>`}${d >= today() && can() ? `<div class="acts"><button class="alt full" data-a="once" data-id="${d}">Ajouter une tâche ce jour-là</button></div>` : ''}`);
  },
  pick(id) { const k = S.pick.indexOf(id); k < 0 ? S.pick.push(id) : S.pick.splice(k, 1); stay(commit); },
  start() {
    if (!S.people.length) return toast('Ajoutez au moins un prénom. Les tâches ne vont pas se choisir quelqu\'un.');
    if (!S.pick.length && !S.keep?.length) return toast('Choisissez au moins une tâche.');
    start(S.pick); tab = 'todo'; commit(); scrollTo(0, 0); CNT.once('c');
  },
  demo() {
    S = blank(); S.name = 'Exemple'; ['Sophie', 'Marc', 'Hugo', 'Inès'].forEach(addPerson);
    const [so, ma, hu, ine] = S.people, V = 'Vider le lave-vaisselle', T = 'Débarrasser la table', C = 'Ranger sa chambre';
    start(['Sortir les poubelles', V, T, C, "Passer l'aspirateur", 'Nettoyer la salle de bain', 'Faire les courses']);
    ine.rot = { from: monday(today()), on: PRE.w1() }; ine.reward = "L'argent de poche"; ine.jokers = 2; hu.reward = 'La voiture le week-end'; hu.jokers = 1;
    S.tasks = S.tasks.filter(t => t.name !== C || t.turn === hu.id || t.turn === ine.id);
    Object.assign(S.tasks[0], { turn: hu.id, due: plus(today(), -1), rem: 2 }); Object.assign(S.tasks[1], { turn: ine.id, hour: 20 }); Object.assign(S.tasks[2], { turn: ma.id, hour: 21 });
    S.tasks.push({ id: rid(), name: 'Changer le pneu du scooter', every: 0, due: plus(today(), 11), who: [hu.id], turn: hu.id }, { id: rid(), name: 'Entretien de la chaudière', every: 1012, dom: +plus(today(), 40).slice(8), due: plus(today(), 40), who: [so.id, ma.id], turn: ma.id });
    [[hu, 'Sortir les poubelles', 'miss', 22, 0], [hu, C, 'miss', 19, 0], [ine, V, 'ok', 18], [so, 'Faire les courses', 'ok', 17], [hu, V, 'late', 16], [ma, T, 'ok', 15], [ine, C, 'miss', 14, 3], [hu, "Passer l'aspirateur", 'miss', 13, 4], [so, 'Nettoyer la salle de bain', 'ok', 12], [hu, T, 'ok', 11], [ma, V, 'late', 10], [ine, T, 'ok', 9], [hu, C, 'miss', 9, 0], [so, V, 'ok', 8]]
      .forEach(([p, name, st, n, e]) => S.log.push({ name, by: p.id, at: plus(today(), -n), due: plus(today(), -n), st, ex: EXCUSES[e] }));
    tab = 'todo'; commit(); scrollTo(0, 0); toast('Une famille totalement imaginaire. Pour créer la vôtre : Maison, puis « Effacer et recommencer ».');
  },
  /* La règle, visible par tout le monde. À garder en accord avec deal(), markDone() et settle(). */
  rules() {
    const l = S.people.filter(p => deal(p)), ul = a => `<ul class="how">${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
    open(`<h2>La règle des jokers</h2><p>Un joker, c'est le droit à un oubli dans la semaine sans perdre sa récompense. Seuls ceux qui ont une récompense en jeu ont des jokers.</p>
      ${l.length ? `<p class="lab">En ce moment</p><ul class="how">${l.map(p => `<li><b>${esc(p.name)}</b> : ${pl(deal(p).all, 'joker')} par semaine. ${esc(dealText(p))}</li>`).join('')}</ul>` : ''}
      <p class="lab">Ce qui coûte un joker</p>${ul(['Une tâche marquée « Pas fait », même avec une excellente excuse.', 'Une tâche en retard, dès le lendemain du jour prévu, même si elle est faite ensuite.', "Une tâche faite par quelqu'un d'autre à sa place.", 'Partir de la maison sans avoir fait sa tâche en retard.', "À plusieurs, si ce n'est pas fait : un joker chacun. Si un seul a travaillé, seuls les autres le perdent."])}
      <p class="lab">Ce qui ne coûte rien</p>${ul(["Échanger son tour avant.", "Être absent, si c'est noté dans l'appli.", "Attendre la validation, quand on a dit « C'est fait » à temps.", "Dépasser l'heure limite, si c'est fait le jour même."])}
      <p class="lab">Et après ?</p><p>Sans joker, l'oubli suivant fait perdre la semaine. Tout repart à zéro le lundi, mais une tâche encore en retard ce jour-là compte dans la nouvelle semaine.</p><div class="acts"><button class="go full" data-a="close">Compris</button></div>`);
  },
  reset() {
    const b = (k, t, d) => `<button class="alt full pick" data-a="wipe" data-id="${k}"><b>${t}</b><small>${d}</small></button>`;
    open(`<h2>Effacer quoi ?</h2><div class="acts">${S.tasks.length ? b('tasks', 'Seulement les tâches', 'On garde les personnes, les absences, les récompenses et l\'historique.') : ''}${H.cur ? '' : b('people', 'Seulement les personnes', 'On garde les tâches et leurs jours. L\'historique est effacé.') + b('all', 'Tout', 'Les personnes, les tâches et l\'historique. Même les excuses.')}<button class="go full" data-a="close">Ne rien effacer</button></div>${H.cur ? '<p class="mute" style="margin-top:14px">La maison est partagée. Pour retirer une personne, touchez « Régler » à côté de son prénom. Pour tout effacer, utilisez « Supprimer la maison partagée ».</p>' : ''}`);
  },
  wipe(k) {
    const old = copy(S);
    if (k === 'tasks') { S.tasks = []; close(); commit(); ACT.presets(); toast('Les tâches sont effacées.', old); return; }
    if (k === 'people') {
      const seen = {}; S.keep = S.tasks.filter(t => t.every && !seen[t.name] && (seen[t.name] = 1)).map(({ id, who, turn, rem, no, ...t }) => t);
      Object.assign(S, { people: [], tasks: [], log: [], ready: false });
    } else S = blank();
    tab = 'todo'; close(); commit(); scrollTo(0, 0); toast(k === 'people' ? 'Les personnes sont effacées, vos tâches sont gardées.' : 'Tout est effacé.', old);
  },
  /* Ajouter des tâches depuis la liste toute prête */
  presets() {
    const l = PRESETS.filter(p => !S.tasks.some(t => t.name === p[0]));
    open(`<h2>Choisir des tâches</h2><div class="chips" style="margin-top:12px">${l.map(p => `<button data-a="toggle" data-pre="${esc(p[0])}" aria-pressed="false">${esc(p[0])}</button>`).join('')}</div><div class="acts"><button class="go full" data-a="preset2">Ajouter</button><button class="alt full" data-a="edit" data-id="">Créer la mienne</button></div>`);
  },
  preset2() {
    const l = [...D.querySelectorAll('[data-pre][aria-pressed=true]')].map(b => b.dataset.pre); if (!l.length) return close();
    const before = copy(S), old = S.tasks; start(l); S.tasks = [...old, ...S.tasks]; close(); commit(); toast(`${pl(l.length, 'tâche ajoutée', 'tâches ajoutées')}. Touchez « Modifier » pour choisir les jours et les tours.`, before); tab = 'home'; draw();
    const mine1 = l.length === 1 && PRESETS.find(p => p[0] === l[0])?.[2] && S.tasks.find(t => t.name === l[0]); if (mine1 && S.people.length > 1) ACT.own(mine1.id);
  },
  undo() { if (undo && can()) { S = undo; undo = null; $('toast').hidden = true; commit(); } },
  close
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ACT[b.dataset.a](b.dataset.id, b); });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, err = m => { $('terr').textContent = m; };
  if (f.dataset.f === 'person') { const v = $('pname').value.trim(); if (!v) return $('pname').focus(); addPerson(v); stay(commit); $('pname').focus({ preventScroll: true }); }
  if (f.dataset.f === 'pers') {
    grab(); if (!ed.name) return err('Donnez un prénom.');
    if (ed.reward === '') return err('Écrivez la récompense, ou touchez « Enlever la récompense ».');
    if (ed.rot && !ed.rot.on.some(Boolean)) return err('Cochez au moins un jour de présence.');
    if ($('xf').value || $('xt').value) return err("Touchez « Ajouter ces dates » avant d'enregistrer.");
    S.people[S.people.findIndex(p => p.id === ed.id)] = ed; close(); stay(commit);
  }
  if (f.dataset.f === 'task') {
    const every = +$('te').value, turn = $('tw').value, name = $('tn').value.trim(), dom = +$('td').value.slice(8), hour = +$('th').value || 0; let due = $('td').value;
    const wd = [...f.querySelectorAll('[data-wd][aria-pressed=true]')].map(b => +b.dataset.wd), on = every ? units() : [turn];
    if (!name) return err('Donnez un nom à la tâche.');
    if (every === 100 && !wd.length) return err('Choisissez au moins un jour.');
    if (!on.length) return err('Choisissez au moins une personne.');
    if (every && F.eq?.some(l => !l.length)) return err('Un tour est vide : choisissez qui le fait, ou retirez-le.');
    if (new Set(on).size < on.length) return err('Deux tours sont identiques : gardez-en un seul.');
    if (!on.includes(turn)) return err('Le prochain tour doit revenir à une personne qui participe.');
    if (every === 100) while (!wd.includes(dow(due))) due = plus(due, 1);
    const old = task(f.dataset.id), keep = old ? old.who.filter(x => on.includes(x)) : [], v = { name, every, wd, dom, hour, ...($('tb') ? { bh: +$('tb').value || 0, bd: every === 1 ? 0 : +$('tbd').value, nag: every !== 1 && $('tnag').checked } : {}), due, turn, who: F.eq ? on : [...keep, ...on.filter(x => !keep.includes(x))] };
    if (every && F.eq) (F.same || []).forEach(id => { const o = task(id); if (o) { const { name: _, ...z } = copy(v); Object.assign(o, z); } });
    old ? Object.assign(old, v) : S.tasks.push({ id: rid(), ...v }); if (F.merge?.length) S.tasks = S.tasks.filter(x => !F.merge.includes(x.id)); close(); stay(commit);
  }
});
document.addEventListener('input', e => { if (/^(rw|jn|en)$/.test(e.target.id) && $('rsum')) showSum(); });
document.addEventListener('change', e => { if (e.target.id === 'te') kind(); if (e.target.id === 'td' && e.target.value) $('dyw').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', +x.dataset.id === dow(e.target.value))); if (/^(td|th|tbd?)$/.test(e.target.id)) bellHint(); if (e.target.id === 'tw' && F) F.turn = e.target.value; if (/^(td|tw|th)$/.test(e.target.id) && F) preview(); if (e.target.id === 'rat') ACT.rat(+e.target.value); if (e.target.id === 'hname') { S.name = e.target.value.trim(); save(); drawTop(); } });
const moment = () => today() + nowH(); let shown = moment();
document.addEventListener('visibilitychange', () => { if (!document.hidden && shown !== moment() && !D.open) { shown = moment(); draw(); } });
/* Nouvelle version en ligne : on recharge, sauf si une fenêtre est ouverte ou un champ en cours */
const V = document.documentElement.dataset.v;
async function fresh() {
  if (!V || D.open || waiting || document.activeElement?.matches('input,select')) return;
  try {
    const { v } = await (await fetch(`version.json?${Date.now()}`, { cache: 'no-store' })).json();
    if (!/^[a-z0-9]{10}$/.test(v) || v === V || sessionStorage.getItem('maj') === v || D.open) return;
    sessionStorage.setItem('maj', v); const u = new URL(location.href); u.searchParams.set('v', v); location.replace(u);
  } catch (e) {}
}
setTimeout(fresh, 1500); setInterval(() => document.hidden || fresh(), 3e5);
document.addEventListener('visibilitychange', () => document.hidden || fresh()); addEventListener('pageshow', e => e.persisted && fresh());
CNT.visit(/maison=/.test(location.hash)); draw(); connect(); if (location.hash === '#moi') notMe();
if (H.fresh) { delete H.fresh; saveH(); ACT.invite(); }
join(location.hash); addEventListener('hashchange', () => join(location.hash));
}
