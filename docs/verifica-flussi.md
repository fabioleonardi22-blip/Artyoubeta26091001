# Verifica dei flussi economici e informativi

Script di **sola lettura** che controlla, flusso per flusso, i soldi e i dati che passano
tra sito, gestionale e piano operativo.

```bash
# solo sito (prenotazioni, incassi, eventi, piano operativo, merchandising)
DATABASE_URL="mysql://..." node scripts/verifica-flussi.js

# anche il gestionale (corsi, iscrizioni, quote, spese, rimborsi, docenti)
DATABASE_URL="mysql://..." GESTIONALE_DATABASE_URL="mysql://..." node scripts/verifica-flussi.js

# confronto con il feed incassi realmente pubblicato
DATABASE_URL="..." ARTYOU_INTEGRATION_SECRET="..." node scripts/verifica-flussi.js --flusso=F2 --live=https://artyoubeta2691001.vercel.app
```

Per non scrivere gli indirizzi a mano: `scripts/verifica-flussi.bat` (Windows) o `scripts/verifica-flussi.sh` (Mac/Linux) li chiedono e salvano il report in `report-flussi.txt`.

Opzioni: `--flusso=F1,F4` · `--dal=AAAA-MM-GG --al=AAAA-MM-GG` (solo F2) · `--json` · `--verbose`.
Se il database richiede TLS imposta `MYSQL_SSL=true` (sito) e `GESTIONALE_MYSQL_SSL=true` (gestionale).
Codice di uscita: `0` nessun errore · `1` almeno un errore · `2` controlli non eseguibili.

| Flusso | Cosa verifica |
| --- | --- |
| F1 | Prenotazioni ↔ pagamenti: PAGATO senza incasso, incassi senza prenotazione pagata, doppi addebiti, importi nulli o non in euro, importo ≠ posti × contributo, riferimenti riusati, HOLD scaduti, risposta sulla tessera |
| F2 | Feed incassi sito → gestionale: duplicati, totale del feed contro ricalcolo indipendente, incassi scartati, (con `--live`) endpoint pubblicato contro database |
| F3 | Posti e check-in: overbooking, check-in su prenotazioni non valide, email o posti non validi |
| F4 | Eventi → piano operativo: eventi senza contributo/capienza, eventi futuri senza compiti, compiti scaduti, compiti orfani, compiti senza responsabile, date non collocabili |
| F5 | Merchandising / raccolta fondi: totale ordine ≠ righe, pezzi ≠ righe |
| F6 | Gestionale: pagamenti e quote orfani o con importi/date errati, sessioni Stripe duplicate, rimborsi e bonifici a docenti inesistenti, iscrizioni senza utente/corso, corsi oltre capienza, doppie anagrafiche, docenti assenti dal piano operativo |

Livelli: **ERRORE** = soldi o dati incoerenti da correggere · **AVVISO** = da controllare a mano · **INFO** = da sapere.
Lo script non scrive nulla: ogni controllo SQL è un `SELECT` (verificato dai test).
Per il gestionale legge solo `ag_state`.

## Verifica del contratto sito ↔ gestionale (senza database)

```bash
node scripts/verifica-contratto.mjs ../gestionaleartyou/platform
```

Fa passare dati di prova dalle funzioni vere del sito (feed incassi, prenotazioni dell'allievo) a quelle vere
del gestionale e controlla che importi, date, metodi e stati arrivino intatti e che i dati scartati siano
quelli giusti. Si può lanciare ovunque, anche senza password.
