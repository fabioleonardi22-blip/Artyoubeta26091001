#!/usr/bin/env bash
# Lancia la verifica dei flussi chiedendo i due indirizzi dei database (Mac/Linux).
# Gli indirizzi non vengono salvati: restano solo in questa finestra. Il report finisce in report-flussi.txt
set -e
cd "$(dirname "$0")/.."
[ -d node_modules ] || npm ci
read -rsp "Indirizzo MySQL del SITO (MYSQL_PUBLIC_URL, progetto Artyou MySQL): " DATABASE_URL; echo
read -rsp "Indirizzo MySQL del GESTIONALE (MYSQL_PUBLIC_URL, progetto GestionaleArtyou-Production; invio per saltare): " GESTIONALE_DATABASE_URL; echo
export DATABASE_URL GESTIONALE_DATABASE_URL MYSQL_SSL=true GESTIONALE_MYSQL_SSL=true
set +e
node scripts/verifica-flussi.js "$@" | tee report-flussi.txt
echo; echo "Report salvato in report-flussi.txt (non contiene password)."
