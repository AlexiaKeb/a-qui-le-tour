/* À qui le tour ? — les tâches de la maison, sans répéter dix fois.
   Tout est enregistré sur l'appareil (localStorage). Aucune donnée n'est envoyée. */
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
/* Tâches proposées : nom, fréquence, 1 = chaque ado fait la sienne */
const PRESETS = [['Sortir les poubelles', 7], ['Vider le lave-vaisselle', 1], ['Débarrasser la table', 1], ['Ranger sa chambre', 7, 1], ['Descendre son linge sale', 3, 1], ["Passer l'aspirateur", 7], ['Nettoyer la salle de bain', 7], ['Nettoyer les toilettes', 7], ['Faire les courses', 7], ['Préparer le dîner', 7], ['Étendre le linge', 3], ['Sortir le chien', 1], ['Changer la litière', 2], ['Changer ses draps', 14, 1], ['Tondre la pelouse', 14]];
const EXCUSES = ["J'allais le faire", "C'était pas mon tour", "J'avais pas vu", "J'ai trop de devoirs", 'Je finis ma partie', "J'étais fatigué", 'Aucune, silence total'];
const REWARDS = ['La sortie du samedi', "L'argent de poche", 'La console le week-end', 'Le téléphone le soir', 'Inviter des potes', 'Choisir le film et le repas'];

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
  return on(t.due) + (t.hour ? ` avant ${t.hour} h` : '');
}
const freq = t => t.every === 100 ? 'Chaque ' + t.wd.map(i => LONG[i]).join(', ') : FREQ.find(f => f[0] === t.every)?.[1] || '';
/* Nom d'une tâche au milieu d'une phrase */
const low = s => /^[A-ZÀ-Ý][a-zà-ÿ]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s;

/* Données */
const blank = () => ({ v: 1, name: '', people: [], tasks: [], log: [], ready: false });
let S = blank(), tab = 'todo', undo = null, saveFailed = false;
try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.v === 1) S = x; } catch (e) {}
if (S.pick) S.pick = S.pick.filter(x => typeof x === 'string');
S.people.forEach(p => { p.role ||= 'adulte'; });
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; } catch (e) { saveFailed = true; } };
const person = id => S.people.find(p => p.id === id);
const nameOf = id => person(id)?.name || 'Ancien membre';
const colorOf = id => COLORS[(person(id)?.c ?? 7) % COLORS.length];
const task = id => S.tasks.find(t => t.id === id);

/* Présence : cycle de 14 jours (garde alternée), plus des exceptions (vacances) */
const slot = (p, d) => { const w = p.rot.iso ? isoWeek(d) % 2 : Math.abs(Math.floor(Math.round((parse(d) - parse(p.rot.from)) / 864e5) / 7)) % 2; return w * 7 + dow(d); };
function here(p, d) {
  if (!p) return false;
  const x = (p.exc || []).findLast(e => e.from <= d && d <= e.to);
  if (x) return x.here;
  return p.away ? false : p.rot ? !!p.rot.on[slot(p, d)] : true;
}
const varies = p => p.away || p.rot || p.exc?.length;
function back(p) { for (let i = 1; i < 90; i++) if (here(p, plus(today(), i))) return plus(today(), i); return null; }
function presence(p) {
  const n = p.rot && p.rot.on.filter(Boolean).length, x = (p.exc || []).filter(e => e.to >= today()).length;
  return (p.away ? 'Absent pour le moment' : !p.rot ? 'Toujours là' : `Là ${n} jour${n > 1 ? 's' : ''} sur 14`) + (x ? `, ${x} exception${x > 1 ? 's' : ''}` : '');
}
/* Les tours : ordre fixe dans t.who. Seuls ceux qui sont là ce jour-là prennent un tour. */
function after(t, id, d) {
  const l = t.who, i = l.indexOf(id);
  for (let k = 1; k <= l.length; k++) { const n = l[(i + k + l.length) % l.length]; if (here(person(n), d)) return n; }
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
    if (keep && here(person(who), d)) return [d, who];
    const w = after(t, who, d); if (w) return [d, w];
  }
  return null;
}
const note = (t, by, st, ex) => { S.log.push({ name: t.name, by, at: today(), due: t.due, st, ex }); if (S.log.length > 1500) S.log = S.log.slice(-1500); };
/* Remet les tours d'aplomb quand quelqu'un est parti. Partir sans avoir fait sa tâche compte quand même. */
function settle(t) {
  if (!t.every) return false;
  const late = t.due < today(), ref = late ? today() : t.due, p = person(t.turn);
  if (here(p, ref)) return false;
  if (late && here(p, t.due)) { note(t, t.turn, 'miss', 'parti sans le faire'); t.rem = 0; }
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
/* Le deal : une récompense, un nombre de jokers par semaine. Un oubli ou un retard = un joker. */
function deal(p) {
  if (p.role !== 'ado' || !p.reward) return null;
  const mon = monday(today()), all = p.jokers ?? 1;
  const used = S.log.filter(x => x.by === p.id && x.at >= mon && (x.st === 'miss' || x.st === 'late')).length + S.tasks.filter(t => t.turn === p.id && t.due < today()).length;
  return { used, all, left: all - used, lost: used > all };
}
function dealText(p) {
  const k = deal(p); if (!k) return '';
  return `${p.reward} : ` + (k.lost ? 'perdu cette semaine. On remet tout à zéro lundi.' : k.left ? `encore en jeu. Reste ${pl(k.left, 'joker')}.` : 'encore en jeu, mais plus aucun joker.');
}
function addPerson(name, role) {
  const used = S.people.map(p => p.c); let c = COLORS.findIndex((_, i) => !used.includes(i)); if (c < 0) c = S.people.length;
  const p = { id: rid(), name, c, role, away: false }; if (role === 'ado') { p.reward = REWARDS[0]; p.jokers = 1; }
  if (S.ready) S.tasks.forEach(t => { if (t.every && t.who.length > 1 && S.people.every(q => t.who.includes(q.id))) t.who.push(p.id); });
  S.people.push(p);
}
function dropPerson(id) {
  S.tasks.forEach(t => {
    if (!t.who.includes(id)) return;
    if (t.turn === id) t.turn = after(t, id, today());
    t.who = t.who.filter(x => x !== id);
    if (!t.who.includes(t.turn)) t.turn = t.who[0];
  });
  S.tasks = S.tasks.filter(t => t.who.length);
  S.people = S.people.filter(p => p.id !== id);
}
function start(names) {
  S.tasks = [];
  const mk = (name, every, who) => { const i = S.tasks.length; S.tasks.push({ id: rid(), name, every, who, turn: who[i % who.length], due: plus(today(), every < 7 ? 0 : i % 6) }); };
  const kids = S.people.filter(p => p.role === 'ado'), all = S.people.map(p => p.id);
  PRESETS.filter(p => names.includes(p[0])).forEach(([n, e, own]) => own ? (kids.length ? kids : S.people).forEach(p => mk(n, e, [p.id])) : mk(n, e, [...all]));
  delete S.pick; S.ready = true;
}
const sorted = l => [...l].sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : (a.hour || 24) - (b.hour || 24));

/* Messages : c'est l'appli qui parle, pas le parent */
function remindText(t) {
  const p = person(t.turn), r = t.rem || 0, k = dealText(p);
  const a = gap(t.due) < 0 ? `${p.name}, « ${low(t.name)} » : ${when(t)}. Ça ne s'est toujours pas fait tout seul.` : `${p.name}, ${r ? `rappel n° ${r + 1}` : "c'est ton tour"} : ${low(t.name)}, ${when(t)}.`;
  return a + (k ? `\n${k}` : '') + "\n\nMessage de l'appli À qui le tour ? Inutile de négocier avec elle.";
}
function weekOf(p) {
  const l = S.tasks.flatMap(t => plan(t, 7).filter(o => o[1] === p.id).map(o => [o[0], t])).sort((a, b) => a[0] < b[0] ? -1 : 1), k = dealText(p);
  return `${p.name}, ta semaine :\n` + (l.length ? l.map(([d, t]) => `- ${cap(fmt(d, { weekday: 'long', day: 'numeric' }))} : ${low(t.name)}${t.hour ? ` (avant ${t.hour} h)` : ''}`).join('\n') : '- Rien. Profite.') + (k ? `\n\nLe deal. ${k}` : '');
}
function allWeek() {
  const m = occ(7); let s = `À qui le tour ? ${S.name}\n`;
  for (let i = 0; i < 7; i++) { const d = plus(today(), i); if (m[d]) s += `\n*${cap(fmt(d, { weekday: 'long', day: 'numeric' }))}*\n${m[d].map(x => `${x.name} : ${nameOf(x.who)}`).join('\n')}\n`; }
  return s.trim();
}

/* Le grand titre */
const JOKES = [
  (n, t) => `${n}, ${low(t)}. Toujours pas.`, (n, t) => `${t}. ${n} allait le faire.`,
  (n, t) => `${t}. ${n} mène l'enquête.`, (n, t) => `${t} : 1. ${n} : 0.`
];
const CALM = ['Tout est fait. On ne touche à rien.', 'Rien à faire. Personne à disputer.', 'Tout est fait. Oui, vraiment.'];
const pickOf = (l, k = '') => l[[...(today() + k)].reduce((a, c) => a + c.charCodeAt(0), 0) % l.length];
function drawTop() {
  const T = $('top'), bar = `<div class="bar w"><b>À qui le tour ?</b><span>${esc(S.name)}</span></div>`;
  if (!S.ready) { T.innerHTML = `<div class="w big"><h1>Arrêtez de répéter.</h1><p>Chacun sait ce qu'il a à faire, quand, et ce qu'il y gagne. L'appli tient les comptes, vous gardez votre voix.</p></div>`; return; }
  if (tab !== 'todo') { T.innerHTML = bar + `<div class="w big"><h1>${{ week: 'Le calendrier', stats: 'Les faits', home: 'La maison' }[tab]}</h1>${tab === 'stats' ? '<p>Qui fait quoi, pour de vrai, sur 30 jours.</p>' : ''}</div>`; return; }
  const l = sorted(S.tasks), late = l.filter(t => gap(t.due) < 0), now = l.filter(t => gap(t.due) === 0), a = late[0];
  const h = a ? pickOf(JOKES, a.id)(nameOf(a.turn), a.name) : now.length > 1 ? `${now.length} tâches aujourd'hui. Zéro débat.` : now.length ? `Plus qu'une. ${nameOf(now[0].turn)}, au hasard.` : l.length ? pickOf(CALM) : 'Aucune tâche. Suspect.';
  const s = a ? `${cap(when(a))}${late.length > 1 ? `, et ${pl(late.length - 1, 'autre')} en retard` : ''}.` : !now.length && l[0] ? `Prochain tour : ${nameOf(l[0].turn)}, ${low(l[0].name)}, ${when(l[0])}.` : '';
  T.innerHTML = bar + `<div class="w big"><h1>${esc(h)}</h1><p>${esc(s)}</p></div>`;
}
const jk = k => `<span class="jk" role="img" aria-label="${pl(Math.max(0, k.left), 'joker')} sur ${k.all}">${Array.from({ length: k.all }, (_, i) => `<i class="${i < k.left ? '' : 'off'}">J</i>`).join('')}</span>`;
function band(p) {
  const l = sorted(S.tasks.filter(t => t.turn === p.id)), d = l.filter(t => gap(t.due) <= 0), nx = l.find(t => gap(t.due) > 0), k = deal(p), inn = here(p, today()), b = !inn && back(p);
  return `<section class="band ${inn ? '' : 'out'}" style="--c:${colorOf(p.id)}"><div class="w"><div class="bh"><h2>${esc(p.name)}</h2>${k && inn && k.all ? jk(k) : ''}</div>
    ${!inn ? `<p>Pas là${b ? `, retour ${esc(on(b))}` : ''}. Aucun tour en attendant.</p>` : k ? `<p>${esc(dealText(p))}</p>` : ''}
    ${d.map(t => `<div class="job ${gap(t.due) < 0 ? 'late' : ''}"><button class="tx" data-a="open" data-id="${t.id}"><b>${esc(t.name)}</b><span>${esc(when(t))}${t.rem ? `, rappelé ${t.rem} fois` : ''}</span></button><button class="ok" data-a="done" data-id="${t.id}" aria-label="${esc(t.name)} : fait">Fait</button><button class="no" data-a="miss" data-id="${t.id}" aria-label="${esc(t.name)} : pas fait">Pas fait</button></div>`).join('')}
    ${inn && !d.length ? `<p class="free">Rien aujourd'hui.${nx ? ` Prochain tour : ${esc(low(nx.name))}, ${esc(when(nx))}.` : ''}</p>` : ''}
    ${inn ? `<button class="lk" data-a="send" data-id="${p.id}">Lui envoyer sa semaine</button>` : ''}</div></section>`;
}
const chip = id => `<span class="sq" style="background:${colorOf(id)}"></span>`;
const line = (a, b, id, r) => `<div class="row">${chip(id)}<span class="n">${esc(a)}<small>${esc(b)}</small></span><span class="mute">${esc(r)}</span></div>`;
const ST = { ok: 'fait', late: 'fait en retard', miss: 'pas fait' };

const VIEWS = {
  todo() {
    const w = p => { const l = S.tasks.filter(t => t.turn === p.id && gap(t.due) <= 0); return !here(p, today()) ? 3 : l.some(t => gap(t.due) < 0) ? 0 : l.length ? 1 : 2; };
    return [...S.people].sort((a, b) => w(a) - w(b)).map(band).join('') + `<div class="w"><div class="acts two"><button class="go full" data-a="draw">Qui s'y colle ? Tirer au sort</button><button class="alt full" data-a="edit" data-id="">Ajouter une tâche régulière</button><button class="alt full" data-a="once" data-id="">Ajouter une tâche unique</button><button class="alt full" data-a="share">Envoyer le planning à tous</button></div></div>`;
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
      <h2>Tout ce qui s'est passé</h2>${[...l].reverse().slice(0, 40).map(x => line(x.name, `${nameOf(x.by)}, ${ST[x.st || 'ok']}${x.ex ? ` : ${low(x.ex)}` : ''}`, x.by, gap(x.at) === 0 ? "aujourd'hui" : gap(x.at) === -1 ? 'hier' : fmt(x.at, { day: 'numeric', month: 'short' }))).join('')}`;
  },
  home() {
    return `<h2>Les habitants</h2><p class="mute">Le deal, la garde alternée et les vacances se règlent ici.</p>${people()}
      <h2>Les tâches</h2>${S.tasks.map(t => `<div class="row"><span class="n">${esc(t.name)}<small>${esc(freq(t))}${t.who.length === 1 ? `, ${esc(nameOf(t.who[0]))}` : ''}</small></span><button class="alt" data-a="edit" data-id="${t.id}" aria-label="Modifier ${esc(t.name)}">Modifier</button></div>`).join('')}
      <div class="acts"><button class="alt full" data-a="edit" data-id="">Ajouter une tâche</button></div>
      <h2>Le nom de la maison</h2><input id="hname" maxlength="40" value="${esc(S.name)}" aria-label="Nom de la maison" placeholder="Chez nous, l'hôtel gratuit…">
      <p class="mute" style="margin-top:26px">Vos données restent sur cet appareil. Elles ne sont envoyées nulle part.</p><button class="bad" style="padding:0" data-a="reset">Tout effacer et recommencer</button>`;
  }
};

/* Calendrier */
let calMode = 'week', calOff = 0, calWho = '';
function occ(days) { const m = {}; S.tasks.forEach(t => plan(t, days).forEach(([d, w]) => (m[d] ||= []).push({ name: t.name, who: w, rare: !t.every || t.every > 1000 }))); return m; }
const dayList = (d, m) => [...(d <= today() ? S.log.filter(x => x.at === d).map(x => ({ name: x.name, who: x.by, st: ST[x.st || 'ok'] })) : []), ...(d >= today() ? (m || occ(gap(d) + 1))[d] || [] : [])];
function who() {
  if (!person(calWho)) calWho = '';
  return `<div class="chips">${S.people.map(p => `<button data-a="cwho" data-id="${p.id}" aria-pressed="${calWho === p.id}">${chip(p.id)}${esc(p.name)}</button>`).join('')}</div>${calWho ? `<p class="mute" style="margin:-6px 0 14px">En couleur : les jours où ${esc(nameOf(calWho))} est là.</p>` : ''}`;
}
const shade = d => calWho && here(person(calWho), d) ? `style="background:${colorOf(calWho)}"` : '';
const monthAt = o => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth() + o, 1, 12); };
const monthDays = a => Array.from({ length: new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate() }, (_, i) => iso(new Date(a.getFullYear(), a.getMonth(), i + 1, 12)));
function month() {
  const a = monthAt(calOff), ds = monthDays(a), m = occ(Math.max(0, gap(ds.at(-1)) + 1));
  const cells = ds.map((d, i) => {
    const l = dayList(d, m).filter(x => !calWho || x.who === calWho);
    return `<button class="cell ${d === today() ? 'is' : d < today() ? 'old' : ''}" ${shade(d)} data-a="day" data-id="${d}" aria-label="${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${pl(l.length, 'tâche')}${calWho ? (here(person(calWho), d) ? ', là' : ', pas là') : ''}"><b>${i + 1}${l.some(x => x.rare) ? '<sup>*</sup>' : ''}</b>${l.slice(0, 5).map(x => `<i style="background:${calWho ? 'var(--ink)' : colorOf(x.who)}"></i>`).join('')}</button>`;
  }).join('');
  return `<div class="mhead"><button data-a="move" data-id="-1" aria-label="Mois précédent" ${calOff <= -1 ? 'disabled' : ''}>‹</button><h2>${cap(a.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }))}</h2><button data-a="move" data-id="1" aria-label="Mois suivant" ${calOff >= 12 ? 'disabled' : ''}>›</button></div>
    <div class="cal">${DAYS.map(x => `<small>${x}</small>`).join('')}${'<u></u>'.repeat(dow(ds[0]))}${cells}</div>
    <p class="mute" style="margin-top:14px">Un trait par tâche, à la couleur de la personne. L'étoile signale une date à retenir. Touchez un jour pour le détail ou pour ajouter une tâche.</p>`;
}
function year() {
  const m = occ(gap(monthDays(monthAt(11)).at(-1)) + 1), rare = Object.keys(m).sort().flatMap(d => m[d].filter(x => x.rare && (!calWho || x.who === calWho)).map(x => ({ ...x, d })));
  return `<div class="year">${Array.from({ length: 12 }, (_, o) => {
    const a = monthAt(o), ds = monthDays(a), n = a.toLocaleDateString('fr-FR', { month: 'long' });
    return `<button data-a="goto" data-id="${o}" aria-label="Ouvrir ${n} ${a.getFullYear()}"><b>${cap(n)}${o === 0 || a.getMonth() === 0 ? ` ${a.getFullYear()}` : ''}</b><span class="mm">${'<i></i>'.repeat(dow(ds[0]))}${ds.map((d, i) => `<i class="${d === today() ? 'is' : ''} ${m[d]?.some(x => x.rare) ? 'ev' : ''}" ${shade(d)}>${i + 1}</i>`).join('')}</span></button>`;
  }).join('')}</div>
  <h2>Les dates à retenir</h2>${rare.length ? rare.map(x => line(x.name, nameOf(x.who), x.who, fmt(x.d, { day: 'numeric', month: 'short', year: x.d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }))).join('') : '<p class="mute">Les tâches uniques, mensuelles et annuelles apparaîtront ici.</p>'}
  <div class="acts"><button class="alt full" data-a="once" data-id="">Ajouter une tâche unique</button></div>`;
}

/* Les habitants */
function people() {
  return S.people.map(p => `<div class="row">${chip(p.id)}<span class="n">${esc(p.name)}<small>${p.role === 'ado' ? 'Ado' : 'Adulte'}, ${low(presence(p))}</small></span><button class="alt" data-a="pers" data-id="${p.id}" aria-label="Régler ${esc(p.name)}">Régler</button></div>`).join('')
    + `<form data-f="person" class="add"><input id="pname" maxlength="20" autocomplete="off" placeholder="${S.people.length ? 'Un autre prénom' : 'Votre prénom'}" aria-label="Prénom"><button class="alt" value="adulte">+ Adulte</button><button class="alt" value="ado">+ Ado</button></form>`;
}
let ed = null;
const PRE = { on: () => null, w1: () => [1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], we: () => [0, 0, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0] };
function persSheet() {
  const p = ed, mon = monday(today()), r = p.rot, k = p.away ? 'off' : !r ? 'on' : '', y = D.open ? D.scrollTop : 0;
  const lab = i => r.iso ? `Semaines ${i ? 'impaires' : 'paires'}` : i ? 'Semaine prochaine' : 'Cette semaine';
  const range = i => r.iso ? (isoWeek(mon) % 2 === i ? 'en ce moment' : '') : `du ${fmt(plus(mon, i * 7), { day: 'numeric' })} au ${fmt(plus(mon, i * 7 + 6), { day: 'numeric', month: 'short' })}`;
  open(`<h2>${esc(p.name)}</h2><form data-f="pers"><label for="en">Prénom</label><input id="en" maxlength="20" required value="${esc(p.name)}">
    <div class="chips" style="margin:12px 0 0">${[['ado', 'Ado'], ['adulte', 'Adulte']].map(([i, n]) => `<button type="button" data-a="role" data-id="${i}" aria-pressed="${p.role === i}">${n}</button>`).join('')}</div>
    ${p.role === 'ado' ? `<div class="deal"><h3>Le deal</h3><label for="rw">Si la semaine est tenue, il ou elle garde</label><input id="rw" maxlength="50" list="rws" value="${esc(p.reward)}" placeholder="La sortie du samedi"><datalist id="rws">${REWARDS.map(x => `<option value="${esc(x)}">`).join('')}</datalist><label for="jn">Jokers par semaine</label><select id="jn">${[0, 1, 2, 3].map(n => `<option value="${n}" ${n === (p.jokers ?? 1) ? 'selected' : ''}>${n || 'Aucun'}</option>`).join('')}</select><p>Un oubli ou un retard coûte un joker. Sans joker, l'oubli suivant fait perdre la semaine. On repart à zéro le lundi. Décidez-le ensemble avant : c'est ce qui évite la dispute après.</p></div>` : ''}
    <p class="lab">Quand est-il ou elle à la maison ?</p><div class="chips">${[['on', 'Toujours'], ['w1', '1 semaine sur 2'], ['we', '1 week-end sur 2'], ['off', 'Absent pour le moment']].map(([i, n]) => `<button type="button" data-a="pre" data-id="${i}" aria-pressed="${k === i}">${n}</button>`).join('')}</div>
    ${r && !p.away ? `<p class="mute">Touchez les jours pour les changer. Le rythme se répète toutes les 2 semaines.</p>${[0, 1].map(w => `<div class="fort"><b>${lab(w)} <small>${range(w)}</small></b><div>${DAYS.map((n, j) => `<button type="button" data-a="slot" data-id="${w * 7 + j}" aria-pressed="${!!r.on[w * 7 + j]}">${n}</button>`).join('')}</div></div>`).join('')}
      <div class="chips" style="margin-top:12px"><button type="button" data-a="flip">Inverser les 2 semaines</button><button type="button" data-a="par" aria-pressed="${!!r.iso}">Semaines paires et impaires</button></div>
      <p class="mute">${r.iso ? "Suit le numéro des semaines. Attention : après une année à 53 semaines, comme 2026, deux semaines impaires se suivent début janvier." : 'À choisir si votre organisation suit les semaines paires et impaires.'}</p>` : ''}
    <p class="lab">Vacances et exceptions</p>${(p.exc || []).map((e, i) => `<div class="row"><span class="n">${e.here ? 'Là' : 'Pas là'}<small>du ${fmt(e.from, { day: 'numeric', month: 'short' })} au ${fmt(e.to, { day: 'numeric', month: 'short', year: 'numeric' })}</small></span><button type="button" class="mute" data-a="exdel" data-id="${i}">Retirer</button></div>`).join('')}
    <div class="ex"><select id="xh" aria-label="Présence"><option value="0">Pas là</option><option value="1">Là</option></select><label for="xf">du<input id="xf" type="date"></label><label for="xt">au<input id="xt" type="date"></label><button type="button" class="alt" data-a="exadd">Ajouter ces dates</button></div>
    <p id="terr" class="bad" role="alert"></p><div class="acts"><button class="go full">Enregistrer</button><button type="button" class="bad full" data-a="drop" data-id="${p.id}">Retirer ${esc(p.name)} de la maison</button></div></form>`);
  D.scrollTop = y;
}
const grab = () => { ed.name = $('en').value.trim(); if ($('rw')) { ed.reward = $('rw').value.trim(); ed.jokers = +$('jn').value; } };
const redo = f => { grab(); f(ed); persSheet(); };

function setup() {
  const pick = S.pick || (S.pick = []);
  return `<h2>Qui vit là ?</h2>${people()}
    <h2>Ce qui ne se fait pas tout seul</h2><div class="chips">${PRESETS.map(p => `<button data-a="pick" data-id="${esc(p[0])}" aria-pressed="${pick.includes(p[0])}">${esc(p[0])}</button>`).join('')}</div>
    <div class="acts"><button class="go full" data-a="start">C'est écrit, on y va</button><button class="full" data-a="demo">Voir un exemple</button></div>`;
}
const NAV = [['todo', "Aujourd'hui", 'M4 12l5 5L20 6'], ['week', 'Calendrier', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'], ['stats', 'Les faits', 'M4 6h10M4 12h16M4 18h6'], ['home', 'Maison', 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6']];
function draw() {
  if (S.ready && S.tasks.map(settle).some(Boolean)) save();
  drawTop();
  $('nav').hidden = !S.ready;
  $('nav').innerHTML = NAV.map(n => `<button data-a="tab" data-id="${n[0]}" ${tab === n[0] ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${n[2]}"/></svg>${n[1]}</button>`).join('');
  const b = S.ready && tab === 'todo'; $('main').className = b ? 'bands' : '';
  $('main').innerHTML = b ? VIEWS.todo() : `<div class="w">${S.ready ? VIEWS[tab]() : setup()}</div>`;
}
const commit = () => { save(); draw(); if (saveFailed) toast("Impossible d'enregistrer sur cet appareil."); };
const stay = f => { const y = scrollY; f(); scrollTo(0, y); };
let tt;
function toast(m, u) {
  undo = u || null; clearTimeout(tt);
  $('toast').innerHTML = `<span>${esc(m)}</span>${u ? '<button data-a="undo">Annuler</button>' : ''}`;
  $('toast').hidden = false; tt = setTimeout(() => { $('toast').hidden = true; undo = null; }, 7000);
}
const D = $('dlg');
const open = h => { D.innerHTML = `<button class="shut" data-a="close" aria-label="Fermer">×</button>` + h; if (!D.open) D.showModal(); D.scrollTop = 0; };
const close = () => D.open && D.close();
D.addEventListener('click', e => { if (e.target === D) close(); });

/* Fait, pas fait */
const YES = ['Fait. On garde une trace, on ne sait jamais.', 'Fait. Sans même le demander dix fois.', 'Fait. Comme quoi.', "Fait. Et personne n'a crié."];
function finish(t, keep) {
  const n = t.every ? advance(t, t.due, t.turn, keep) : null; t.rem = 0;
  if (n) [t.due, t.turn] = n;
  else if (t.every) t.due = step(t, today());
  else if (keep) t.due = plus(today(), 1);
  else S.tasks = S.tasks.filter(x => x !== t);
  return n;
}
function markDone(t, by) {
  const old = copy(S), other = by !== t.turn;
  if (other) { note(t, t.turn, 'miss', `fait par ${nameOf(by)}`); note(t, by, 'ok'); } else note(t, by, t.due < today() ? 'late' : 'ok');
  const n = finish(t); close(); commit();
  toast((other ? `Noté. Merci ${nameOf(by)}.` : YES[S.log.length % YES.length]) + (n ? ` Ensuite : ${nameOf(n[1])}, ${on(n[0])}.` : ''), old);
}
function markMiss(t, ex) {
  const old = copy(S), p = person(t.turn); note(t, t.turn, 'miss', ex);
  const n = finish(t, true); close(); commit(); const k = deal(p);
  toast(['Noté.', k && (k.lost ? `${p.reward} : perdu cette semaine.` : k.left ? `Reste ${pl(k.left, 'joker')}.` : 'Plus aucun joker.'), !t.every ? "C'est reporté à demain." : n?.[1] === p.id ? `Le prochain tour est encore pour ${p.name}.` : ''].filter(Boolean).join(' '), old);
}
function shareSheet(title, text, id = '') {
  open(`<h2>${esc(title)}</h2><div class="msg" id="msg">${esc(text)}</div><div class="acts"><a class="btn wa" target="_blank" rel="noopener" data-a="sent" data-id="${id}" href="https://wa.me/?text=${encodeURIComponent(text)}">Envoyer sur WhatsApp</a><button class="alt full" data-a="copy" data-id="${id}">Copier le message</button></div>`);
}
function editSheet(t, pre) {
  const x = t || { name: '', every: 7, due: today(), who: S.people.map(p => p.id), turn: S.people[0]?.id, ...pre }, wd = x.wd || [dow(x.due)];
  open(`<h2>${t ? 'Modifier la tâche' : 'Nouvelle tâche'}</h2><form data-f="task" data-id="${t ? t.id : ''}">
    <label for="tn">Quoi</label><input id="tn" required maxlength="40" value="${esc(x.name)}" placeholder="Vider le lave-vaisselle">
    <label for="te">Fréquence</label><select id="te">${FREQ.map(f => `<option value="${f[0]}" ${f[0] === x.every ? 'selected' : ''}>${f[1]}</option>`).join('')}</select>
    <div id="wdw" class="fort"><div>${DAYS.map((n, i) => `<button type="button" data-a="toggle" data-wd="${i}" aria-pressed="${wd.includes(i)}">${n}</button>`).join('')}</div></div>
    <label for="td" id="tdl">Prochaine fois</label><input id="td" type="date" required value="${x.due}">
    <label for="th">Avant quelle heure</label><select id="th"><option value="">Dans la journée</option>${[8, 12, 14, 18, 19, 20, 21, 22].map(h => `<option value="${h}" ${h === x.hour ? 'selected' : ''}>${h} h</option>`).join('')}</select>
    <div id="whw"><p class="lab">Qui participe</p><div class="chips" style="margin:0">${S.people.map(p => `<button type="button" data-a="toggle" data-id="${p.id}" aria-pressed="${x.who.includes(p.id)}">${esc(p.name)}</button>`).join('')}</div></div>
    <label for="tw" id="twl">Prochain tour</label><select id="tw">${S.people.map(p => `<option value="${p.id}" ${p.id === x.turn ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
    <p id="terr" class="bad" role="alert"></p>
    <div class="acts"><button class="go full">Enregistrer</button>${t ? `<button type="button" class="bad full" data-a="del" data-id="${t.id}">Supprimer la tâche</button>` : ''}</div></form>`);
  kind();
}
function kind() { const e = +$('te').value; $('wdw').hidden = e !== 100; $('whw').hidden = !e; $('tdl').textContent = e ? 'Prochaine fois' : 'Quel jour'; $('twl').textContent = e ? 'Prochain tour' : 'Pour qui'; }

const ACT = {
  tab(id) { tab = id; draw(); scrollTo(0, 0); },
  done(id) { const t = task(id); if (t) markDone(t, t.turn); },
  by(id, b) { const t = task(b.dataset.t); if (t) markDone(t, id); },
  miss(id) {
    const t = task(id), p = person(t.turn); if (p.role !== 'ado') return markMiss(t);
    open(`<h2>Et l'excuse, cette fois ?</h2><p class="mute">${esc(p.name)}, ${esc(low(t.name))}</p><div class="excs">${EXCUSES.map((e, i) => `<button data-a="excuse" data-id="${i}" data-t="${id}">${esc(e)}</button>`).join('')}</div>`);
  },
  excuse(i, b) { markMiss(task(b.dataset.t), EXCUSES[i]); },
  open(id) {
    const t = task(id), o = S.people.filter(p => p.id !== t.turn), nx = t.every ? advance(t, t.due, t.turn) : null, sw = t.every ? after(t, t.turn, t.due < today() ? today() : t.due) : null;
    open(`<h2>${esc(t.name)}</h2><p>${esc(nameOf(t.turn))}, ${esc(when(t))}</p><p class="mute">${esc(freq(t))}.${nx ? ` Ensuite : ${esc(nameOf(nx[1]))}, ${esc(on(nx[0]))}.` : ''}</p>
      <div class="acts"><button class="go full" data-a="remind" data-id="${id}">Laisser l'appli faire le rappel</button><button class="alt full" data-a="done" data-id="${id}">Fait</button><button class="alt full" data-a="miss" data-id="${id}">Pas fait</button>
      ${sw && sw !== t.turn ? `<button class="alt full" data-a="skip" data-id="${id}">Échanger avec ${esc(nameOf(sw))}</button>` : ''}<button class="alt full" data-a="edit" data-id="${id}">Modifier</button></div>
      ${o.length ? `<p class="lab">Quelqu'un l'a fait à sa place ?</p><div class="chips">${o.map(p => `<button data-a="by" data-id="${p.id}" data-t="${id}">${esc(p.name)}</button>`).join('')}</div>` : ''}`);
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
    const l = S.people.filter(p => here(p, today()));
    open(`<h2>Qui s'y colle ?</h2><label for="dn">Pour quoi faire</label><input id="dn" maxlength="40" placeholder="Aller chercher le pain"><p class="lab">Qui joue</p><div class="chips">${l.map(p => `<button data-a="toggle" data-id="${p.id}" aria-pressed="true">${esc(p.name)}</button>`).join('')}</div><div id="slot" class="slot" role="status">?</div><div id="dact" class="acts"><button class="go full" data-a="roll">Lancer</button></div>`);
  },
  roll() {
    const l = [...D.querySelectorAll('[data-a=toggle][aria-pressed=true]')].map(b => b.dataset.id), z = $('slot');
    if (l.length < 2) { z.textContent = 'Il faut être deux'; return; }
    const w = l[Math.floor(Math.random() * l.length)], n = matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 20; let k = 0;
    $('dact').innerHTML = '';
    const go = () => {
      if (!z.isConnected) return;
      const id = k < n ? l[k % l.length] : w; z.textContent = nameOf(id); z.style.background = colorOf(id);
      if (k++ < n) return setTimeout(go, 50 + k * k * .7);
      z.classList.add('win'); $('dact').innerHTML = `<p style="text-align:center">Le sort a parlé. Il ne prend pas les réclamations.</p><button class="go full" data-a="drawn" data-id="${w}">Noter la tâche pour ${esc(nameOf(w))}</button>`;
    }; go();
  },
  drawn(id) { const n = $('dn').value.trim() || 'Corvée tirée au sort'; S.tasks.push({ id: rid(), name: n, every: 0, due: today(), who: [id], turn: id }); close(); tab = 'todo'; commit(); toast(`${nameOf(id)} : ${low(n)}. C'est écrit.`); },
  edit(id) { if (!S.people.length) return toast("Ajoutez d'abord une personne."); editSheet(task(id)); },
  once(d) { editSheet(null, { every: 0, due: d || today() }); },
  toggle(id, b) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); },
  del(id) { const old = copy(S), t = task(id); S.tasks = S.tasks.filter(x => x !== t); close(); commit(); toast(`« ${t.name} » supprimé.`, old); },
  pers(id) { ed = copy(person(id)); if (ed.rot && !ed.rot.iso) { const m = monday(today()); ed.rot = { from: m, on: Array.from({ length: 14 }, (_, i) => ed.rot.on[slot(ed, plus(m, i))]) }; } close(); persSheet(); },
  role(id) { redo(p => { p.role = id; if (id === 'ado') { p.reward ||= REWARDS[0]; p.jokers ??= 1; } }); },
  pre(id) { redo(p => { p.away = id === 'off'; if (p.away) return; const on = PRE[id](); if (!on) { delete p.rot; return; } p.rot = p.rot?.iso ? { iso: true, on } : { from: monday(today()), on }; }); },
  slot(i) { redo(p => { p.rot.on[i] = p.rot.on[i] ? 0 : 1; }); },
  flip() { redo(p => { p.rot.on = [...p.rot.on.slice(7), ...p.rot.on.slice(0, 7)]; }); },
  par() { redo(p => { const o = p.rot.on, on = isoWeek(today()) % 2 ? [...o.slice(7), ...o.slice(0, 7)] : o; p.rot = p.rot.iso ? { from: monday(today()), on } : { iso: true, on }; }); },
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
    const l = dayList(d), h = S.people.filter(p => here(p, d));
    open(`<h2>${cap(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>${S.people.some(varies) ? `<p class="mute">${h.length ? 'À la maison : ' + h.map(p => esc(p.name)).join(', ') : 'Personne à la maison'}</p>` : ''}${l.length ? l.map(x => line(x.name, nameOf(x.who), x.who, x.st || 'prévu')).join('') : `<p style="margin-top:12px">${d < today() ? "Rien n'a été noté ce jour-là." : 'Rien. Ça existe.'}</p>`}${d >= today() ? `<div class="acts"><button class="alt full" data-a="once" data-id="${d}">Ajouter une tâche ce jour-là</button></div>` : ''}`);
  },
  pick(id) { const k = S.pick.indexOf(id); k < 0 ? S.pick.push(id) : S.pick.splice(k, 1); stay(commit); },
  start() {
    if (S.people.length < 2) return toast('Ajoutez au moins deux prénoms. Seul, le débat est vite réglé.');
    if (!S.pick.length) return toast('Choisissez au moins une tâche.');
    start(S.pick); tab = 'todo'; commit(); scrollTo(0, 0);
  },
  demo() {
    S = blank(); S.name = 'Exemple'; [['Sophie', 'adulte'], ['Marc', 'adulte'], ['Hugo', 'ado'], ['Inès', 'ado']].forEach(x => addPerson(...x));
    const [so, ma, hu, ine] = S.people, V = 'Vider le lave-vaisselle', T = 'Débarrasser la table', C = 'Ranger sa chambre';
    start(['Sortir les poubelles', V, T, C, "Passer l'aspirateur", 'Nettoyer la salle de bain', 'Faire les courses']);
    ine.rot = { from: monday(today()), on: PRE.w1() }; ine.reward = "L'argent de poche"; ine.jokers = 2;
    Object.assign(S.tasks[0], { turn: hu.id, due: plus(today(), -1), rem: 2 }); Object.assign(S.tasks[1], { turn: ine.id, hour: 20 }); Object.assign(S.tasks[2], { turn: ma.id, hour: 21 });
    S.tasks.push({ id: rid(), name: 'Changer le pneu du scooter', every: 0, due: plus(today(), 11), who: [hu.id], turn: hu.id }, { id: rid(), name: 'Entretien de la chaudière', every: 1012, dom: +plus(today(), 40).slice(8), due: plus(today(), 40), who: [so.id, ma.id], turn: ma.id });
    [[hu, 'Sortir les poubelles', 'miss', 22, 0], [hu, C, 'miss', 19, 0], [ine, V, 'ok', 18], [so, 'Faire les courses', 'ok', 17], [hu, V, 'late', 16], [ma, T, 'ok', 15], [ine, C, 'miss', 14, 3], [hu, "Passer l'aspirateur", 'miss', 13, 4], [so, 'Nettoyer la salle de bain', 'ok', 12], [hu, T, 'ok', 11], [ma, V, 'late', 10], [ine, T, 'ok', 9], [hu, C, 'miss', 9, 0], [so, V, 'ok', 8]]
      .forEach(([p, name, st, n, e]) => S.log.push({ name, by: p.id, at: plus(today(), -n), due: plus(today(), -n), st, ex: EXCUSES[e] }));
    tab = 'todo'; commit(); scrollTo(0, 0); toast('Une famille totalement imaginaire. Pour créer la vôtre : Maison, puis « Tout effacer ».');
  },
  reset() { open(`<h2>Tout effacer ?</h2><p>Les personnes, les tâches et les faits seront supprimés de cet appareil. Même les excuses.</p><div class="acts"><button class="go full" data-a="wipe">Oui, tout effacer</button><button class="alt full" data-a="close">Tout garder</button></div>`); },
  wipe() { S = blank(); tab = 'todo'; close(); commit(); scrollTo(0, 0); },
  undo() { if (undo) { S = undo; undo = null; $('toast').hidden = true; commit(); } },
  close
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ACT[b.dataset.a](b.dataset.id, b); });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, err = m => { $('terr').textContent = m; };
  if (f.dataset.f === 'person') { const v = $('pname').value.trim(); if (!v) return $('pname').focus(); addPerson(v, e.submitter?.value || 'ado'); stay(commit); }
  if (f.dataset.f === 'pers') {
    grab(); if (!ed.name) return err('Donnez un prénom.');
    if (ed.rot && !ed.rot.on.some(Boolean)) return err('Cochez au moins un jour de présence.');
    if ($('xf').value || $('xt').value) return err("Touchez « Ajouter ces dates » avant d'enregistrer.");
    S.people[S.people.findIndex(p => p.id === ed.id)] = ed; close(); stay(commit);
  }
  if (f.dataset.f === 'task') {
    const every = +$('te').value, turn = $('tw').value, name = $('tn').value.trim(), dom = +$('td').value.slice(8), hour = +$('th').value || 0; let due = $('td').value;
    const wd = [...f.querySelectorAll('[data-wd][aria-pressed=true]')].map(b => +b.dataset.wd), on = every ? [...f.querySelectorAll('[data-a=toggle][data-id][aria-pressed=true]')].map(b => b.dataset.id) : [turn];
    if (!name) return err('Donnez un nom à la tâche.');
    if (every === 100 && !wd.length) return err('Choisissez au moins un jour.');
    if (!on.length) return err('Choisissez au moins une personne.');
    if (!on.includes(turn)) return err('Le prochain tour doit revenir à une personne qui participe.');
    if (every === 100) while (!wd.includes(dow(due))) due = plus(due, 1);
    const old = task(f.dataset.id), keep = old ? old.who.filter(x => on.includes(x)) : [], v = { name, every, wd, dom, hour, due, turn, who: [...keep, ...on.filter(x => !keep.includes(x))] };
    old ? Object.assign(old, v) : S.tasks.push({ id: rid(), ...v }); close(); stay(commit);
  }
});
document.addEventListener('change', e => { if (e.target.id === 'te') kind(); if (e.target.id === 'hname') { S.name = e.target.value.trim(); save(); drawTop(); } });
let shown = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && shown !== today() && !D.open) { shown = today(); draw(); } });
draw();
}
