/* À qui le tour ? — les tâches de la maison, chacun son tour.
   Tout est enregistré sur l'appareil (localStorage). Aucune donnée n'est envoyée. */
{
const KEY = 'a-qui-le-tour-v1';
const $ = i => document.getElementById(i);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rid = () => Math.random().toString(36).slice(2, 10);
const copy = o => JSON.parse(JSON.stringify(o));

const COLORS = ['#ffc93c', '#7cc8f2', '#ff9fb5', '#8fd9b6', '#c3a6f5', '#ffa862', '#b9d65c', '#d9c2ad'];
const FREQ = [[1, 'Tous les jours'], [2, 'Tous les 2 jours'], [3, 'Tous les 3 jours'], [7, 'Chaque semaine'], [14, 'Toutes les 2 semaines'], [28, 'Toutes les 4 semaines']];
const PRESETS = [
  ['🗑️', 'Sortir les poubelles', 7], ['🍽️', 'Vaisselle', 1], ['🍳', 'Préparer le dîner', 1],
  ['🛒', 'Courses', 7], ['🧹', 'Aspirateur', 7], ['🚿', 'Salle de bain', 7], ['🚽', 'Toilettes', 7],
  ['👕', 'Lessive', 3], ['🧽', 'Cuisine', 3], ['🪟', 'Vitres', 28], ['🛏️', 'Changer les draps', 14],
  ['🐕', 'Sortir le chien', 1], ['🐈', 'Litière du chat', 2], ['🪴', 'Arroser les plantes', 7], ['♻️', 'Tri et verre', 14]
];
const ICONS = ['🗑️', '🍽️', '🍳', '🛒', '🧹', '🚿', '🚽', '👕', '🧽', '🪟', '🛏️', '🐕', '🐈', '🪴', '♻️', '🚗', '🧺', '🏡', '👶', '✨'];

/* Dates locales au format AAAA-MM-JJ */
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const plus = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const gap = s => Math.round((parse(s) - parse(today())) / 864e5);
const fmt = (s, o) => parse(s).toLocaleDateString('fr-FR', o);
const cap = s => s[0].toUpperCase() + s.slice(1);
function when(s) {
  const n = gap(s);
  if (n < -1) return `en retard de ${-n} jours`;
  if (n === -1) return 'à faire depuis hier';
  if (n === 0) return "aujourd'hui";
  if (n === 1) return 'demain';
  return n < 7 ? fmt(s, { weekday: 'long' }) : fmt(s, { weekday: 'short', day: 'numeric', month: 'long' });
}

/* Données */
const blank = () => ({ v: 1, name: '', people: [], tasks: [], log: [], ready: false });
let S = blank(), tab = 'todo', filter = '', undo = null;
try { const x = JSON.parse(localStorage.getItem(KEY)); if (x && x.v === 1) S = x; } catch (e) {}
let saveFailed = false;
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; } catch (e) { saveFailed = true; } };
const person = id => S.people.find(p => p.id === id);
const nameOf = id => person(id)?.name || 'Ancien membre';
const colorOf = id => COLORS[(person(id)?.c ?? 7) % COLORS.length];
const ini = n => n.trim().slice(0, 2).toUpperCase();

/* Les tours : ordre fixe dans t.who, les absents sont sautés */
function after(t, id) {
  const l = t.who, i = l.indexOf(id);
  for (let k = 1; k <= l.length; k++) { const n = l[(i + k + l.length) % l.length]; if (!person(n)?.away) return n; }
  return l[(i + 1) % l.length];
}
function nextDue(t) { let d = plus(t.due, t.every); while (d <= today()) d = plus(d, t.every); return d; }
function plan(t, days) {
  const end = plus(today(), days - 1), out = [];
  let d = t.due, who = t.turn;
  if (d < today()) { out.push([today(), who]); who = after(t, who); d = nextDue(t); }
  while (d <= end) { out.push([d, who]); who = after(t, who); d = plus(d, t.every); }
  return out;
}
function addPerson(name) {
  const used = S.people.map(p => p.c); let c = COLORS.findIndex((_, i) => !used.includes(i)); if (c < 0) c = S.people.length;
  const p = { id: rid(), name, c, k: S.people.length % 8, away: false }; fresh = p.id;
  if (S.ready) S.tasks.forEach(t => { if (S.people.every(q => t.who.includes(q.id))) t.who.push(p.id); });
  S.people.push(p);
}
function dropPerson(id) {
  S.tasks.forEach(t => {
    if (!t.who.includes(id)) return;
    if (t.turn === id) t.turn = after(t, id);
    t.who = t.who.filter(x => x !== id);
    if (!t.who.length) t.who = S.people.filter(p => p.id !== id).map(p => p.id);
    if (!t.who.includes(t.turn)) t.turn = t.who[0];
  });
  S.people = S.people.filter(p => p.id !== id);
  if (filter === id) filter = '';
}
/* Au départ, on décale les tours pour que tout ne tombe pas sur la même personne */
function newTask(ic, name, every, i = S.tasks.length) {
  const who = S.people.map(p => p.id);
  return { id: rid(), ic, name, every, who, turn: who[i % who.length], due: plus(today(), every < 7 ? 0 : i % 6) };
}
const sorted = () => [...S.tasks].sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : a.every - b.every);

/* Messages à partager */
const site = () => /^https?:/.test(location.href) && /github\.io|a-?qui-?le-?tour/i.test(location.hostname + location.pathname) ? '\n\n' + location.origin + location.pathname : '';
function weekText() {
  let s = `🏠 À qui le tour ? ${S.name}\n`;
  for (let i = 0; i < 7; i++) {
    const d = plus(today(), i), l = S.tasks.flatMap(t => plan(t, 7).filter(o => o[0] === d).map(o => `${t.ic} ${t.name} : ${nameOf(o[1])}`));
    if (l.length) s += `\n*${cap(fmt(d, { weekday: 'long', day: 'numeric' }))}*\n${l.join('\n')}\n`;
  }
  return s.trim() + site();
}
const remindText = t => `Coucou ${nameOf(t.turn)} 👋 C'est ton tour : ${t.ic} ${t.name} (${when(t.due)}). Merci !`;

/* Les habitants : 8 créatures dessinées en SVG */
const DARK = '#2a2150', LOOKS = 8;
function critter(p, mood = 'up') {
  const f = COLORS[p.c % COLORS.length], k = (p.k ?? p.c) % LOOKS, s = `stroke="${DARK}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"`;
  const top = [
    `<path d="M24 42L20 8L46 26ZM76 42L80 8L54 26Z" fill="${f}" ${s}/>`,
    `<path d="M30 34C18 4 26-10 36-6C44-2 44 14 42 28ZM70 34C82 4 74-10 64-6C56-2 56 14 58 28Z" fill="${f}" ${s}/>`,
    `<path d="M28 38Q10 28 14 6Q26 18 42 26ZM72 38Q90 28 86 6Q74 18 58 26Z" fill="#fff" ${s}/>`,
    `<path d="M50 24Q48 10 56 2" fill="none" ${s}/><circle cx="58" cy="0" r="6.5" fill="#ff5d73" ${s}/>`,
    `<circle cx="27" cy="26" r="12" fill="${f}" ${s}/><circle cx="73" cy="26" r="12" fill="${f}" ${s}/>`,
    `<path d="M22 44L22 14L36 24L50 2L64 24L78 14L78 44Z" fill="${f}" ${s}/>`,
    `<path d="M44 24Q34 8 42-2M50 23Q48 6 56-4M56 24Q62 12 72 8" fill="none" ${s}/>`,
    `<path d="M50 24V8M50 10Q34 12 32-4Q48-4 50 10Q52-4 68-4Q66 12 50 10" fill="#58b368" ${s}/>`
  ][k];
  const eye = (x, r = 8.5) => mood === 'zz' ? `<path d="M${x - 7} 50Q${x} 57 ${x + 7} 50" fill="none" ${s}/>`
    : `<circle cx="${x}" cy="50" r="${r}" fill="#fff" ${s}/><circle class="pu" cx="${x + 1}" cy="${mood === 'go' ? 48 : 51}" r="${r * .48}" fill="${DARK}"/>`;
  const eyes = k === 2 ? eye(50, 13) : k === 6 ? eye(35, 10) + eye(65, 10) + `<path d="M46 50H54" ${s}/>` : eye(37) + eye(63);
  const mouth = mood === 'go' ? `<path d="M36 66H64Q62 84 50 84T36 66Z" fill="#8c2347" ${s}/><path d="M43 79Q50 72 57 79Q50 86 43 79Z" fill="#ff8fa3"/>${k === 5 ? '<path d="M42 68V73H47V68M53 68V73H58V68" fill="#fff"/>' : ''}`
    : mood === 'zz' ? `<circle cx="50" cy="68" r="4" fill="${DARK}"/>` : `<path d="M40 67Q50 76 60 67" fill="none" ${s}/>`;
  const arms = mood === 'go' ? `<g class="arm l"><path d="M21 74Q4 66 6 42" fill="none" stroke="${DARK}" stroke-width="13" stroke-linecap="round"/><path d="M21 74Q4 66 6 42" fill="none" stroke="${f}" stroke-width="7" stroke-linecap="round"/></g><g class="arm r"><path d="M79 74Q96 66 94 42" fill="none" stroke="${DARK}" stroke-width="13" stroke-linecap="round"/><path d="M79 74Q96 66 94 42" fill="none" stroke="${f}" stroke-width="7" stroke-linecap="round"/></g>` : '';
  return `<svg class="cr m-${mood}" viewBox="-4 -12 108 114" aria-hidden="true">${arms}${top}<path d="M18 106V54A32 33 0 0 1 82 54V106Z" fill="${f}" ${s}/><g fill="#ff5d73" opacity=".45"><ellipse cx="26" cy="63" rx="5" ry="3.5"/><ellipse cx="74" cy="63" rx="5" ry="3.5"/></g>${eyes}${mouth}</svg>`;
}
const mini = id => `<span class="mini">${critter(person(id) || { c: 7, k: 3 }, 'up')}</span>`;

/* La maison : une fenêtre par habitant, allumée s'il a quelque chose à faire aujourd'hui */
const moment = () => { const h = new Date().getHours(); return h < 6 || h >= 19 ? 'night' : h < 9 ? 'dawn' : h < 17 ? 'day' : 'dusk'; };
const busy = id => S.tasks.some(t => t.turn === id && gap(t.due) <= 0);
let fresh = null;
function house(star, stuff) {
  const l = S.people, n = Math.max(l.length, 2), cols = n <= 3 ? n : n === 4 ? 2 : n <= 9 ? 3 : 4;
  const win = i => {
    const p = l[i]; if (!p) return `<span class="win empty"><i>?</i></span>`;
    const on = !S.ready || p.id === star || busy(p.id), mood = p.away ? '' : p.id === star ? 'go' : on ? 'up' : 'zz';
    return `<button class="win ${on && !p.away ? 'on' : ''} ${p.id === fresh ? 'pop' : ''}" data-a="${S.ready ? 'filter' : 'look'}" data-id="${p.id}" ${S.ready ? `aria-pressed="${filter === p.id}"` : ''} aria-label="${esc(p.name)}${S.ready ? (p.away ? ', absent' : on ? ', a une tâche à faire' : ', se repose') : ', changer de créature'}"><i>${p.away ? '<span class="gone">En vacances</span>' : critter(p, mood)}${mood === 'zz' ? '<em>z z</em>' : ''}</i><b>${esc(p.name)}</b></button>`;
  };
  const things = stuff.slice(0, 7);
  return `<div class="house"><svg class="roof" viewBox="0 0 300 74" aria-hidden="true"><path d="M222 60V-12H250V60Z" fill="#c94f4f" stroke="${DARK}" stroke-width="4"/><g class="smoke" fill="#fff" opacity=".75"><circle cx="236" cy="-22" r="6"/><circle cx="246" cy="-33" r="9"/></g><path d="M4 72L52 14Q56 8 64 8H236Q244 8 248 14L296 72Z" fill="#ff5d73" stroke="${DARK}" stroke-width="4" stroke-linejoin="round"/><path d="M34 40Q48 54 62 40Q76 54 90 40Q104 54 118 40Q132 54 146 40Q160 54 174 40Q188 54 202 40Q216 54 230 40Q244 54 262 40" fill="none" stroke="#c83a55" stroke-width="4" stroke-linecap="round"/></svg>
    <div class="wall"><div class="wins" style="--c:${cols}">${Array.from({ length: n }, (_, i) => win(i)).join('')}</div>
    <svg class="door" viewBox="0 0 60 74" aria-hidden="true"><path d="M4 74V32A26 28 0 0 1 56 32V74Z" fill="#3f7fd6" stroke="${DARK}" stroke-width="4"/><path d="M18 34A12 13 0 0 1 42 34V42H18Z" fill="#ffe08a" stroke="${DARK}" stroke-width="3"/><circle cx="46" cy="54" r="3.5" fill="#ffc93c"/></svg></div></div>
    <div class="lawn">${things.map((t, i) => t.id ? `<button class="thing ${gap(t.due) < 0 ? 'late' : ''}" data-a="open" data-id="${t.id}" aria-label="${esc(t.name)}">${esc(t.ic)}</button>` : `<span class="thing drop">${esc(t.ic)}</span>`).join('')}${stuff.length > 7 ? `<span class="more">+${stuff.length - 7}</span>` : ''}</div>`;
}
const SKY = `<svg class="deco" viewBox="0 0 400 200" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><g class="stars" fill="#fff"><circle cx="30" cy="60" r="1.8"/><circle cx="84" cy="24" r="1.3"/><circle cx="150" cy="70" r="1.5"/><circle cx="250" cy="20" r="1.8"/><circle cx="296" cy="84" r="1.4"/><circle cx="376" cy="110" r="1.8"/><circle cx="18" cy="140" r="1.4"/><circle cx="200" cy="40" r="1.2"/></g><g class="cl" fill="#fff"><path d="M20 128a15 15 0 0 1 14-20a20 20 0 0 1 38 4a13 13 0 0 1 4 26H30a10 10 0 0 1-10-10Z"/><path d="M328 168a13 13 0 0 1 12-17a18 18 0 0 1 34 3a12 12 0 0 1 4 24H338a10 10 0 0 1-10-10Z"/></g></svg>`;
function drawTop() {
  const T = $('top'), bar = `<div class="bar w"><b>À qui le tour ?</b><span>${esc(S.name)}</span></div>`;
  T.className = moment();
  if (!S.ready) {
    const n = S.people.length, h = n === 0 ? 'Qui habite ici&nbsp;?' : n === 1 ? `Bienvenue ${esc(S.people[0].name)}&nbsp;!` : 'La maison se remplit&nbsp;!';
    T.innerHTML = SKY + bar + `<div class="w scene"><div class="say"><h1>${h}</h1><p>${n < 2 ? 'Ajoutez les prénoms : chacun aura sa fenêtre et sa créature.' : 'Choisissez maintenant les tâches à se partager.'}</p></div>${house(S.people.at(-1)?.id, (S.pick || []).map(i => ({ ic: PRESETS[i][0] })))}</div>`;
    return;
  }
  if (tab !== 'todo') { T.innerHTML = SKY + bar + `<div class="w plain"><h1>${{ week: 'Le calendrier', stats: 'Le podium', home: 'La maison' }[tab]}</h1></div>`; return; }
  const l = sorted(), t = l.find(x => !filter || x.turn === filter), todo = l.filter(x => gap(x.due) <= 0), n = t ? gap(t.due) : 1, who = t && esc(nameOf(t.turn));
  const say = !t ? `<h1>${filter ? `${esc(nameOf(filter))} se repose` : 'La maison est calme'}</h1><p>${filter ? "Ce n'est son tour pour rien." : 'Ajoutez une première tâche.'}</p>`
    : n > 0 && !filter ? `<h1>Tout est fait&nbsp;!</h1><p>Tout le monde dort. Prochain tour : <b>${who}</b>, ${esc(t.name)}, ${esc(when(t.due))}.</p>`
    : `<h1>${n < 0 ? `${who}, on t'attend&nbsp;!` : `C'est à ${who}&nbsp;!`}</h1><p>${esc(t.ic)} <b>${esc(t.name)}</b>, ${esc(when(t.due))}</p><button class="go" data-a="done" data-id="${t.id}">${n > 0 ? 'Déjà fait&nbsp;!' : "C'est fait !"}</button>`;
  T.innerHTML = SKY + bar + `<div class="w scene"><div class="say">${say}</div>${house(t && (n <= 0 || filter) ? t.turn : null, todo)}</div>`;
}
const row = t => `<div class="task ${gap(t.due) < 0 ? 'late' : ''}">${mini(t.turn)}
  <button class="tx" data-a="open" data-id="${t.id}"><b>${esc(t.ic)} ${esc(t.name)}</b><span>${esc(nameOf(t.turn))}, ${esc(when(t.due))}</span></button>
  <button class="done ${gap(t.due) > 0 ? 'far' : ''}" data-a="done" data-id="${t.id}" aria-label="${esc(t.name)} : c'est fait"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5.5 5.5L20 6.5"/></svg></button></div>`;

const VIEWS = {
  todo() {
    const l = sorted().filter(t => !filter || t.turn === filter);
    const sec = (h, f, c = '') => { const x = l.filter(f); return x.length ? `<h2 class="${c}">${h}</h2>` + x.map(row).join('') : ''; };
    return (filter ? `<div class="chips"><button data-a="filter" data-id="${filter}">Revoir tout le monde</button></div>` : '')
      + sec('En retard', t => gap(t.due) < 0, 'late') + sec("Aujourd'hui", t => gap(t.due) === 0)
      + sec('Dans la semaine', t => gap(t.due) > 0 && gap(t.due) < 7) + sec('Plus tard', t => gap(t.due) >= 7)
      + `<div class="acts two"><button class="alt full" data-a="edit" data-id="">Ajouter une tâche</button>${S.tasks.length ? '<button class="alt full" data-a="share">Envoyer le planning</button>' : ''}</div>`;
  },
  week() {
    const sw = `<div class="switch" role="group" aria-label="Affichage"><button data-a="cal" data-id="week" aria-pressed="${calMode === 'week'}">7 jours</button><button data-a="cal" data-id="month" aria-pressed="${calMode === 'month'}">Mois</button></div>`;
    if (calMode === 'month') return sw + month();
    let h = sw;
    for (let i = 0; i < 7; i++) {
      const d = plus(today(), i), l = S.tasks.flatMap(t => plan(t, 7).filter(o => o[0] === d).map(o => [t, o[1]]));
      h += `<div class="day ${i ? '' : 'now'}"><b>${i ? cap(fmt(d, { weekday: 'long' })) : "Aujourd'hui"}<small>${fmt(d, { day: 'numeric', month: 'long' })}</small></b>`
        + (l.length ? `<ul>${l.map(([t, w]) => `<li>${mini(w)}<span>${esc(t.ic)} ${esc(t.name)}<small>${esc(nameOf(w))}</small></span></li>`).join('')}</ul>` : '<span class="mute">Jour de repos</span>') + '</div>';
    }
    return h + `<div class="acts"><button class="go full" data-a="share">Envoyer à tout le monde</button></div>`;
  },
  stats() {
    const l = S.log.filter(x => x.at >= plus(today(), -29));
    const c = S.people.map(p => [p, l.filter(x => x.by === p.id).length]).sort((a, b) => b[1] - a[1]), max = Math.max(1, ...c.map(x => x[1]));
    return `<p class="mute">Tâches faites ces 30 derniers jours</p><div class="podium" style="--n:${c.length}">${c.map(([p, n]) => `<div>${n && n === max ? '<svg class="crown" viewBox="0 0 40 26" aria-label="En tête"><path d="M4 24L2 6L12 14L20 2L28 14L38 6L36 24Z" fill="#ffc93c" stroke="#2a2150" stroke-width="3" stroke-linejoin="round"/></svg>' : ''}${critter(p, n && n === max ? 'go' : n ? 'up' : 'zz')}<i style="height:${34 + n / max * 110}px;background:${colorOf(p.id)}">${n}</i><b>${esc(p.name)}</b></div>`).join('')}</div>`
      + (l.length ? `<h2>Dernières tâches faites</h2>${[...l].reverse().slice(0, 30).map(x => `<div class="log">${mini(x.by)}<span>${esc(x.ic)} ${esc(x.name)}<small>${esc(nameOf(x.by))}</small></span><span class="mute">${gap(x.at) === 0 ? "aujourd'hui" : gap(x.at) === -1 ? 'hier' : fmt(x.at, { day: 'numeric', month: 'short' })}</span></div>`).join('')}` : '<p>Le podium se remplit dès la première tâche faite.</p>');
  },
  home() {
    return `<h2>Les habitants</h2><p class="mute">Touchez une créature pour la changer. En vacances, on saute son tour.</p>${people(true)}
      <h2>Les tâches</h2>${S.tasks.map(t => `<div class="row"><span class="big" aria-hidden="true">${esc(t.ic)}</span><span class="n">${esc(t.name)}<small>${FREQ.find(f => f[0] === t.every)?.[1] || ''}</small></span><button class="alt" data-a="edit" data-id="${t.id}" aria-label="Modifier ${esc(t.name)}">Modifier</button></div>`).join('')}
      <div class="acts"><button class="alt full" data-a="edit" data-id="">Ajouter une tâche</button></div>
      <h2>Le nom de la maison</h2><input id="hname" maxlength="40" value="${esc(S.name)}" aria-label="Nom de la maison" placeholder="La coloc, chez nous…">
      <p class="mute" style="margin-top:26px">Vos données restent sur cet appareil. Elles ne sont envoyées nulle part.</p>
      <button class="bad" style="padding:0" data-a="reset">Tout effacer et recommencer</button>`;
  }
};
/* Calendrier du mois : ce qui a été fait, puis les tours prévus */
let calMode = 'week', calOff = 0;
function dayList(d) {
  if (d < today()) return S.log.filter(x => x.at === d).map(x => ({ ic: x.ic, name: x.name, who: x.by, ok: true }));
  return (d === today() ? S.log.filter(x => x.at === d).map(x => ({ ic: x.ic, name: x.name, who: x.by, ok: true })) : [])
    .concat(S.tasks.flatMap(t => plan(t, gap(d) + 1).filter(o => o[0] === d).map(o => ({ ic: t.ic, name: t.name, who: o[1] }))));
}
function month() {
  const now = new Date(), a = new Date(now.getFullYear(), now.getMonth() + calOff, 1, 12), n = new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate(), lead = (a.getDay() + 6) % 7;
  const title = cap(a.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
  const cells = Array.from({ length: n }, (_, i) => {
    const d = iso(new Date(a.getFullYear(), a.getMonth(), i + 1, 12)), l = dayList(d), who = [...new Set(l.map(x => x.who))].filter(person);
    return `<button class="cell ${d === today() ? 'is' : d < today() ? 'old' : ''}" data-a="day" data-id="${d}" aria-label="${esc(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}, ${l.length} tâche${l.length > 1 ? 's' : ''}"><b>${i + 1}</b><span>${who.slice(0, who.length > 4 ? 3 : 4).map(id => critter(person(id), 'up')).join('')}${who.length > 4 ? `<em>+${who.length - 3}</em>` : ''}</span></button>`;
  }).join('');
  return `<div class="mhead"><button data-a="move" data-id="-1" aria-label="Mois précédent" ${calOff <= -1 ? 'disabled' : ''}>‹</button><h2>${title}</h2><button data-a="move" data-id="1" aria-label="Mois suivant" ${calOff >= 11 ? 'disabled' : ''}>›</button></div>
    <div class="cal">${['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map(x => `<small>${x}</small>`).join('')}${'<i></i>'.repeat(lead)}${cells}</div>
    <p class="mute" style="margin-top:14px">Touchez un jour pour voir le détail. Les tours à venir sont des prévisions.</p>`;
}
function people(full) {
  return S.people.map(p => `<div class="row"><button class="face" data-a="look" data-id="${p.id}" aria-label="Changer la créature de ${esc(p.name)}">${critter(p, p.away ? 'zz' : 'up')}</button><span class="n">${esc(p.name)}</span>${full ? `<button class="${p.away ? 'go' : 'alt'}" data-a="away" data-id="${p.id}" aria-pressed="${p.away}">${p.away ? 'En vacances' : 'À la maison'}</button>` : ''}<button class="mute" data-a="drop" data-id="${p.id}" aria-label="Retirer ${esc(p.name)}">Retirer</button></div>`).join('')
    + `<form class="add" data-f="person"><input id="pname" maxlength="20" autocomplete="off" placeholder="${S.people.length ? 'Un autre prénom' : 'Votre prénom'}" aria-label="Prénom"><button class="go">Ajouter</button></form>`;
}
function setup() {
  const pick = S.pick || (S.pick = []);
  return `${people(false)}
    <h2>Les tâches à se partager</h2>
    <div class="tiles">${PRESETS.map((p, i) => `<button data-a="pick" data-id="${i}" aria-pressed="${pick.includes(i)}"><span aria-hidden="true">${p[0]}</span>${p[1]}</button>`).join('')}</div>
    <div class="acts"><button class="go full" data-a="start">C'est parti !</button><button class="full" data-a="demo">Voir un exemple</button></div>`;
}
/* Confettis quand une tâche est faite */
function party() {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const w = document.createElement('div'); w.className = 'party'; w.setAttribute('aria-hidden', 'true');
  w.innerHTML = Array.from({ length: 44 }, (_, i) => { const a = Math.random() * 6.28, r = 90 + Math.random() * 210; return `<i style="--x:${(Math.cos(a) * r).toFixed()}px;--y:${(Math.sin(a) * r - 90).toFixed()}px;--r:${(Math.random() * 900).toFixed()}deg;background:${COLORS[i % 7]};animation-delay:${(Math.random() * .12).toFixed(2)}s"></i>`; }).join('');
  document.body.append(w); setTimeout(() => w.remove(), 1700);
}
const NAV = [['todo', 'À faire', 'M4 12l5 5L20 6'], ['week', 'Calendrier', 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4'], ['stats', 'Podium', 'M4 20v-6h5v6M9 20V6h6v14M15 20v-9h5v9M3 20h18'], ['home', 'Maison', 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6']];
function draw() {
  drawTop();
  $('nav').hidden = !S.ready;
  $('nav').innerHTML = NAV.map(n => `<button data-a="tab" data-id="${n[0]}" ${tab === n[0] ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${n[2]}"/></svg>${n[1]}</button>`).join('');
  $('main').innerHTML = `<div class="w">${S.ready ? VIEWS[tab]() : setup()}</div>`;
}
const commit = () => { save(); draw(); fresh = null; if (saveFailed) toast("Impossible d'enregistrer sur cet appareil."); };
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

/* Actions */
function markDone(t, by) {
  const old = copy(S), next = after(t, t.turn);
  S.log.push({ name: t.name, ic: t.ic, by, at: today() }); if (S.log.length > 500) S.log = S.log.slice(-500);
  t.turn = next; t.due = nextDue(t); close(); commit(); party();
  toast(`Bravo ${nameOf(by)} ! Prochain tour : ${nameOf(next)}, ${when(t.due)}.`, old);
}
function shareSheet(title, text) {
  open(`<h2>${esc(title)}</h2><div class="msg" id="msg">${esc(text)}</div><div class="acts"><a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">Envoyer sur WhatsApp</a><button class="alt full" data-a="copy">Copier le message</button></div>`);
}
function editSheet(t) {
  const x = t || { ic: '✨', name: '', every: 7, due: today(), who: S.people.map(p => p.id), turn: S.people[0]?.id };
  open(`<h2>${t ? 'Modifier la tâche' : 'Nouvelle tâche'}</h2><form data-f="task" data-id="${t ? t.id : ''}">
    <label for="tn">Nom</label><input id="tn" required maxlength="40" value="${esc(x.name)}" placeholder="Ranger le garage">
    <label for="ti">Symbole</label><select id="ti">${[...new Set([x.ic, ...ICONS])].map(i => `<option ${i === x.ic ? 'selected' : ''}>${i}</option>`).join('')}</select>
    <label for="te">Fréquence</label><select id="te">${FREQ.map(f => `<option value="${f[0]}" ${f[0] === x.every ? 'selected' : ''}>${f[1]}</option>`).join('')}</select>
    <label for="td">Prochaine fois</label><input id="td" type="date" required value="${x.due}">
    <p class="lab">Qui participe ?</p><div class="chips">${S.people.map(p => `<button type="button" data-a="toggle" data-id="${p.id}" aria-pressed="${x.who.includes(p.id)}">${esc(p.name)}</button>`).join('')}</div>
    <label for="tw">Prochain tour</label><select id="tw">${S.people.map(p => `<option value="${p.id}" ${p.id === x.turn ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
    <p id="terr" class="bad" role="alert"></p>
    <div class="acts"><button class="go full">Enregistrer</button>${t ? `<button type="button" class="bad full" data-a="del" data-id="${t.id}">Supprimer la tâche</button>` : ''}</div></form>`);
}
const ACT = {
  tab(id) { tab = id; draw(); scrollTo(0, 0); },
  filter(id) { filter = filter === id ? '' : id; draw(); },
  cal(id) { calMode = id; calOff = 0; draw(); },
  move(id) { calOff += +id; const y = scrollY; draw(); scrollTo(0, y); },
  day(d) {
    const l = dayList(d);
    open(`<h2>${cap(fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>` + (l.length ? l.map(x => `<div class="log">${mini(x.who)}<span>${esc(x.ic)} ${esc(x.name)}<small>${esc(nameOf(x.who))}</small></span><span class="mute">${x.ok ? 'fait' : 'prévu'}</span></div>`).join('') : `<p class="mute">${d < today() ? "Rien n'a été noté ce jour-là." : 'Jour de repos pour tout le monde.'}</p>`));
  },
  look(id) { const p = person(id); p.k = ((p.k ?? p.c) + 1) % LOOKS; fresh = id; const y = scrollY; commit(); scrollTo(0, y); },
  done(id) { const t = S.tasks.find(x => x.id === id); if (t) markDone(t, t.turn); },
  by(id, b) { const t = S.tasks.find(x => x.id === b.dataset.t); if (t) markDone(t, id); },
  open(id) {
    const t = S.tasks.find(x => x.id === id), others = S.people.filter(p => p.id !== t.turn);
    open(`<h2>${esc(t.ic)} ${esc(t.name)}</h2><p>Au tour de <b>${esc(nameOf(t.turn))}</b>, ${esc(when(t.due))}</p><p class="mute">${FREQ.find(f => f[0] === t.every)?.[1]}. Ensuite : ${esc(nameOf(after(t, t.turn)))}.</p>
      <div class="acts"><button class="go full" data-a="done" data-id="${id}">C'est fait par ${esc(nameOf(t.turn))}</button>
      <button class="alt full" data-a="remind" data-id="${id}">Envoyer un petit rappel</button>
      ${t.who.length > 1 ? `<button class="alt full" data-a="skip" data-id="${id}">Échanger avec ${esc(nameOf(after(t, t.turn)))}</button>` : ''}
      <button class="alt full" data-a="edit" data-id="${id}">Modifier</button></div>
      ${others.length ? `<p class="lab">Quelqu'un d'autre l'a fait ?</p><div class="chips">${others.map(p => `<button data-a="by" data-id="${p.id}" data-t="${id}">${esc(p.name)}</button>`).join('')}</div>` : ''}`);
  },
  skip(id) {
    const t = S.tasks.find(x => x.id === id), old = copy(S), a = t.turn, b = after(t, a), i = t.who.indexOf(a), j = t.who.indexOf(b);
    t.who[i] = b; t.who[j] = a; t.turn = b; close(); commit(); toast(`${nameOf(b)} prend ce tour, ${nameOf(a)} fera le suivant.`, old);
  },
  remind(id) { shareSheet('Envoyer un rappel', remindText(S.tasks.find(x => x.id === id))); },
  share() { shareSheet('Envoyer le planning', weekText()); },
  async copy() { try { await navigator.clipboard.writeText($('msg').textContent); close(); toast('Message copié.'); } catch (e) { const r = document.createRange(); r.selectNodeContents($('msg')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } },
  edit(id) { if (!S.people.length) return toast("Ajoutez d'abord une personne."); editSheet(S.tasks.find(x => x.id === id)); },
  toggle(id, b) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); },
  del(id) { const old = copy(S), t = S.tasks.find(x => x.id === id); S.tasks = S.tasks.filter(x => x.id !== id); close(); commit(); toast(`${t.name} supprimée.`, old); },
  away(id) {
    const p = person(id); if (!p.away && S.people.filter(q => !q.away).length < 2) return toast('Il faut au moins une personne présente.');
    p.away = !p.away; if (p.away) S.tasks.forEach(t => { if (t.turn === id) t.turn = after(t, id); }); commit();
  },
  drop(id) {
    if (S.ready && S.people.length < 2) return toast('Il faut au moins une personne dans la maison.');
    const old = copy(S), n = nameOf(id); dropPerson(id); commit(); toast(`${n} ne fait plus partie des tours.`, old);
  },
  pick(id) { const i = +id, k = S.pick.indexOf(i); k < 0 ? S.pick.push(i) : S.pick.splice(k, 1); const y = scrollY; commit(); scrollTo(0, y); },
  start() {
    const v = $('pname').value.trim(); if (v) addPerson(v);
    if (S.people.length < 2) { commit(); return toast('Ajoutez au moins deux prénoms.'); }
    if (!S.pick.length) { commit(); return toast('Choisissez au moins une tâche.'); }
    S.tasks = []; S.pick.forEach(i => S.tasks.push(newTask(...PRESETS[i]))); delete S.pick; S.ready = true; tab = 'todo'; commit(); scrollTo(0, 0);
  },
  demo() {
    S = blank(); S.name = 'Exemple'; ['Léa', 'Tom', 'Inès', 'Hugo'].forEach(addPerson);
    [0, 1, 3, 4, 5, 7, 10].forEach(i => S.tasks.push(newTask(...PRESETS[i])));
    S.tasks[0].due = plus(today(), -1);
    [[1, 0, 1], [1, 1, 2], [4, 2, 2], [1, 3, 3], [3, 1, 4], [1, 2, 4], [7, 0, 5], [5, 1, 6], [1, 0, 7]].reverse().forEach(([k, p, d]) => S.log.push({ ic: PRESETS[k][0], name: PRESETS[k][1], by: S.people[p].id, at: plus(today(), -d) }));
    S.ready = true; tab = 'todo'; commit(); scrollTo(0, 0); toast('Voici une maison d’exemple. Pour créer la vôtre : Maison, puis « Tout effacer ».');
  },
  reset() { open(`<h2>Tout effacer ?</h2><p>Les personnes, les tâches et le bilan seront supprimés de cet appareil.</p><div class="acts"><button class="go full" data-a="wipe">Oui, tout effacer</button><button class="alt full" data-a="close">Garder ma maison</button></div>`); },
  wipe() { S = blank(); filter = ''; tab = 'todo'; close(); commit(); scrollTo(0, 0); },
  undo() { if (undo) { S = undo; undo = null; $('toast').hidden = true; commit(); } },
  close
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) ACT[b.dataset.a](b.dataset.id, b); });
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target;
  if (f.dataset.f === 'person') { const v = $('pname').value.trim(); if (!v) return; addPerson(v); commit(); $('pname').focus(); }
  if (f.dataset.f === 'task') {
    const on = [...f.querySelectorAll('[data-a=toggle][aria-pressed=true]')].map(b => b.dataset.id), turn = $('tw').value, name = $('tn').value.trim();
    if (!name) return $('terr').textContent = 'Donnez un nom à la tâche.';
    if (!on.length) return $('terr').textContent = 'Choisissez au moins une personne.';
    if (!on.includes(turn)) return $('terr').textContent = 'Le prochain tour doit revenir à une personne qui participe.';
    const old = S.tasks.find(t => t.id === f.dataset.id), keep = old ? old.who.filter(x => on.includes(x)) : [];
    const v = { name, ic: $('ti').value, every: +$('te').value, due: $('td').value, who: [...keep, ...on.filter(x => !keep.includes(x))], turn };
    old ? Object.assign(old, v) : S.tasks.push({ id: rid(), ...v }); close(); commit();
  }
});
document.addEventListener('change', e => { if (e.target.id === 'hname') { S.name = e.target.value.trim(); save(); drawTop(); } });
let shown = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && shown !== today() && !D.open) { shown = today(); draw(); } });
draw();
}
