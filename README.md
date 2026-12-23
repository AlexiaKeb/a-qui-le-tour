# À qui le tour ?

Application web pour partager les tâches de la maison. Sans inscription.

- Une bande par personne : ce qu'elle a à faire, fait ou pas fait.
- La récompense, au choix pour chacun : une et des jokers par semaine. Un oubli ou un retard coûte un joker.
- Rappels neutres à envoyer par WhatsApp, tirage au sort, palmarès des excuses.
- Garde alternée : jours de présence sur 2 semaines, semaines paires et impaires, vacances.
- Tâches régulières (jours, semaines, mois, année) ou uniques. Calendrier 7 jours, mois, année.
- Sans partage, les données restent sur l'appareil (localStorage). Maison partagée : Firebase (Firestore et connexion anonyme), voir `config.js`, `sync.js` et `firestore.rules`.

Hébergement : GitHub Pages (Settings → Pages → branche `main`, dossier `/`).

L'encart publicitaire est chargé par une seule ligne à la fin de `index.html`.

Pages : `presentation/`, `mentions-legales/`, `confidentialite/`, `cgu/`, `404.html`.

Au changement de nom de domaine : ajouter le domaine dans Settings → Pages, puis remplacer `https://alexiakeb.github.io/a-qui-le-tour/` par la nouvelle adresse dans tous les fichiers (canonical, Open Graph, sitemap, robots, llms.txt, 404).

Notifications : `notif/` et `.github/workflows/notifications.yml` (toutes les 10 minutes si GitHub suit, de 8 h à 21 h). Pour les activer : publier `firestore.rules`, ajouter le secret GitHub `FIREBASE_KEY` (clé de compte de service Firebase), lancer une fois le workflow, puis passer `PUSH_ON` à `true` dans `config.js`.
