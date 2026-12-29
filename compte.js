/* Compteurs anonymes : on ajoute 1 au total du jour. Aucun identifiant, aucun prénom, aucune tâche.
   Les appareils de l'éditrice (page admin ou lien #moi) ne sont jamais comptés. */
window.CNT = (() => {
  const C = window.FIREBASE_CONFIG, K = 'a-qui-le-tour-compte', p2 = n => String(n).padStart(2, '0');
  const day = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const get = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch (e) { return null; } };
  const put = o => { try { localStorage.setItem(K, JSON.stringify(o)); return true; } catch (e) { return false; } };
  const real = C && location.protocol === 'https:' && !navigator.webdriver || window.CNT_TEST;
  function add(keys) {
    const o = get(); if (!real || !o || o.moi) return;
    const name = `projects/${C.projectId}/databases/(default)/documents/stats/${day(new Date())}`;
    fetch(`https://firestore.googleapis.com/v1/projects/${C.projectId}/databases/(default)/documents:commit?key=${C.apiKey}`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes: [{ update: { name, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: keys.map(fieldPath => ({ fieldPath, increment: { integerValue: '1' } })) }] }) }).catch(() => {});
  }
  function source(invited) {
    const q = new URLSearchParams(location.search).get('s'), u = navigator.userAgent; let h = ''; try { h = new URL(document.referrer).hostname; } catch (e) {}
    if (invited) return 'invite';
    if (/^(insta|fb|wa)$/.test(q)) return q;
    if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return 'app';
    if (/instagram/i.test(u + h)) return 'insta'; if (/FBAN|FBAV/.test(u) || /facebook|fb\.com/.test(h)) return 'fb'; if (/whatsapp|wa\.me/.test(h)) return 'wa';
    if (/google|bing|duckduckgo|qwant|ecosia|yahoo/.test(h)) return 'google';
    return h === location.hostname ? 'site' : h ? 'other' : 'direct';
  }
  return {
    add,
    /* Un appareil compte une fois par jour, même s'il ouvre l'appli dix fois */
    visit(invited) {
      const o = get(), n = new Date(), t = day(n); if (!o || o.moi || o.last === t) return;
      const mon = new Date(n); mon.setDate(n.getDate() - (n.getDay() + 6) % 7);
      const s = source(invited), u = navigator.userAgent, neuf = !o.last;
      const k = ['v', neuf ? 'n' : 'r', `s_${s}`, `h_${p2(n.getHours())}`, /iPhone|iPad/.test(u) || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 ? 'd_ios' : /Android/.test(u) ? 'd_and' : 'd_desk', matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'm_app' : 'm_web'];
      if (neuf) k.push(`ns_${s}`); else if (!o.fid) k.push('f');
      if (!o.last || o.last < day(mon)) k.push('w');
      if (!o.last || o.last.slice(0, 7) < t.slice(0, 7)) k.push('m');
      if (put({ ...o, last: t, ...(neuf ? {} : { fid: 1 }) })) add(k);
    },
    page() { const o = get(), t = day(new Date()); if (o && !o.moi && o.pres !== t && put({ ...o, pres: t })) add(['p']); },
    once(k) { const o = get(); if (o && !o.moi && !o[`x_${k}`] && put({ ...o, [`x_${k}`]: 1 })) add([k]); },
    moi(on = true) { const o = get() || {}; if (on) o.moi = 1; else delete o.moi; return put(o); },
    isMoi: () => !!get()?.moi
  };
})();
/* Compteurs de la pub Agent Estimation : affichage, clic « Estimer mon bien », clic téléphone */
(() => { let vu = false;
  const go = () => { new MutationObserver(() => { if (!vu && document.getElementById('aepop')) { vu = true; window.CNT.add(['ad_v']); } }).observe(document.body, { childList: true }); };
  document.body ? go() : addEventListener('DOMContentLoaded', go);
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('#aepop a'); if (a) window.CNT.add([/^tel:/.test(a.getAttribute('href') || '') ? 'ad_t' : 'ad_c']); }, true);
})();
