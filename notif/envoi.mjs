/* Lancé par GitHub toutes les 10 minutes si GitHub suit. Le journal est public : n'y écrire aucun prénom, aucune tâche, aucun code. */
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import webpush from 'web-push';
import { messages, today, safe, prune } from './regles.mjs';

if (!process.env.FIREBASE_KEY) { console.log('Pas encore de clé : rien à envoyer.'); process.exit(0); }
let key; try { key = JSON.parse(process.env.FIREBASE_KEY); } catch (e) { console.log('La clé collée n\'est pas complète.'); process.exit(1); }
try {
  initializeApp({ credential: cert(key) }); const db = getFirestore();
  // Les clés d'envoi sont créées au premier passage et restent dans la base, illisibles pour l'appli
  const sec = db.doc('config/secret'); let v = (await sec.get()).data();
  if (!v) { v = webpush.generateVAPIDKeys(); await sec.create(v); }
  await db.doc('config/push').set({ key: v.publicKey });
  webpush.setVapidDetails('mailto:contact@chacunsapart-app.fr', v.publicKey, v.privateKey);

  const hour = new Date().getHours(), homes = new Map(), n = { telephones: 0, envoyees: 0, retires: 0, echecs: 0 };
  for (const doc of (await db.collectionGroup('push').get()).docs) {
    const ref = doc.ref.parent.parent, uid = doc.id, d = doc.data(); if (!ref) continue; n.telephones++;
    try {
      if (!homes.has(ref.id)) homes.set(ref.id, (await ref.get()).data());
      const home = homes.get(ref.id);
      const drop = async () => { n.retires++; await doc.ref.delete(); if (home) await ref.update({ [`bells.${uid}`]: FieldValue.delete() }); };
      if (!home || !(uid in home.members) || !safe(d.sub?.endpoint)) { await drop(); continue; }
      const mgr = (await ref.collection('adm').doc(uid).get()).exists, sent = d.sent || {}; let gone = false, did = false;
      for (const m of messages(home, uid, mgr, sent, hour)) {
        try { await webpush.sendNotification(d.sub, JSON.stringify({ title: m.title, body: m.body, tag: m.tag }), { TTL: 14400, urgency: 'high', timeout: 10000 }); n.envoyees++; did = true; m.keys.forEach(k => sent[k] = today()); }
        catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { gone = true; break; } n.echecs++; }
      }
      if (gone) await drop(); else if (did) await doc.ref.update({ sent: prune(sent, today()) });
    } catch (e) { n.echecs++; }
  }
  console.log(JSON.stringify(n));
} catch (e) { console.log('Erreur', e.code || e.name); process.exit(1); }
