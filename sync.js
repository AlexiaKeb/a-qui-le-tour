/* Partage entre téléphones (Firebase). Rien n'est chargé ni envoyé tant qu'une maison n'est pas partagée. */
{
const V = 'https://www.gstatic.com/firebasejs/11.0.2/';
let ready;
const init = () => ready ||= (async () => {
  const [a, f, u] = await Promise.all(['app', 'firestore', 'auth'].map(m => import(`${V}firebase-${m}.js`)));
  const app = a.initializeApp(window.FIREBASE_CONFIG), auth = u.getAuth(app);
  await auth.authStateReady(); if (!auth.currentUser) await u.signInAnonymously(auth);
  return { f, db: f.getFirestore(app), uid: auth.currentUser.uid };
})().catch(e => { ready = null; throw e; });
const clean = o => JSON.parse(JSON.stringify(o));
const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const body = s => clean({ name: s.name || '', people: s.people, tasks: s.tasks, log: s.log.slice(-600), open: !!s.open });

if (window.FIREBASE_CONFIG) window.NET = {
  async create(s, me) {
    const { f, db, uid } = await init(), id = code(20), k = code(24), b = f.writeBatch(db);
    b.set(f.doc(db, 'homes', id), { ...body(s), by: uid, rev: 1, claims: {}, members: { [uid]: me } });
    b.set(f.doc(db, 'homes', id, 'keys', k), { at: Date.now() });
    b.set(f.doc(db, 'homes', id, 'adm', uid), { k });
    await b.commit(); return { id, k };
  },
  async peek(id) { const { f, db } = await init(), s = await f.getDoc(f.doc(db, 'homes', id)); return s.exists() ? s.data() : null; },
  async unlock(id, k) { const { f, db, uid } = await init(); await f.setDoc(f.doc(db, 'homes', id, 'adm', uid), { k }); },
  async member(id, pid) { const { f, db, uid } = await init(); await f.updateDoc(f.doc(db, 'homes', id), { [`members.${uid}`]: pid === null ? f.deleteField() : pid }); },
  async claim(id, task, v) { const { f, db } = await init(); await f.updateDoc(f.doc(db, 'homes', id), { [`claims.${task}`]: v || f.deleteField() }); },
  async watch(id, ok, ko) {
    const { f, db, uid } = await init(), mgr = (await f.getDoc(f.doc(db, 'homes', id, 'adm', uid))).exists();
    return f.onSnapshot(f.doc(db, 'homes', id), s => ok(s.exists() ? s.data() : null, mgr, uid), ko);
  },
  /* N'écrit que si personne n'a modifié la maison entre-temps */
  async push(id, s, rev, drops) {
    const { f, db } = await init(), ref = f.doc(db, 'homes', id);
    await f.runTransaction(db, async t => {
      const d = (await t.get(ref)).data(); if (!d || d.rev !== rev) throw new Error('conflict');
      const claims = Object.fromEntries(Object.entries(d.claims).filter(([k, c]) => !drops.includes(k) && s.tasks.some(x => x.id === k && x.due === c.due)));
      t.update(ref, { ...body(s), claims, rev: rev + 1 });
    });
    return rev + 1;
  },
  /* Notifications : clé publique, puis enregistrement (ou retrait) de ce téléphone */
  async pushKey() { const { f, db } = await init(); return (await f.getDoc(f.doc(db, 'config', 'push'))).data()?.key; },
  async bell(id, sub) {
    const { f, db, uid } = await init(), ref = f.doc(db, 'homes', id, 'push', uid), b = f.writeBatch(db);
    sub ? b.set(ref, { sub: clean(sub) }, { merge: true }) : b.delete(ref);
    b.update(f.doc(db, 'homes', id), { [`bells.${uid}`]: sub ? true : f.deleteField() }); await b.commit();
  },
  async remove(id) { const { f, db } = await init(); await f.deleteDoc(f.doc(db, 'homes', id)); }
};
}
