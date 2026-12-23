#!/bin/sh
# À lancer avant chaque envoi : change l'adresse des fichiers pour que les téléphones prennent la nouvelle version
v=$(cat app.js style.css sync.js config.js compte.js | sha1sum | cut -c1-10)
sed -i -E "s#(href|src)=\"(style\.css|app\.js|sync\.js|config\.js|compte\.js)(\?v=[a-z0-9]*)?\"#\1=\"\2?v=$v\"#g; s#<html lang=\"fr\"[^>]*>#<html lang=\"fr\" data-v=\"$v\">#" index.html
printf '{"v":"%s"}\n' "$v" > version.json
