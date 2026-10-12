// COPIA DELLO SCRIPT GOOGLE DELLE PRENOTAZIONI IN PRODUZIONE (file principale), 11/10/2026.
// Questa è la versione da usare: sostituisce solo il file principale del progetto Apps Script
// (non gli altri file: piano operativo, gestionale eventi, pagine HTML).
// Il segreto dello scanner sta nelle Proprietà dello script (ARTYOU_SCANNER_SECRET), non qui.
// Pubblicare sempre con "Gestisci deployment → Nuova versione" per non cambiare l'URL /exec.

/**
 * ============================================================
 * ARTYOU ROMA – SISTEMA PRENOTAZIONI COMPLETO
 * ============================================================
 *
 * Include:
 * - Prenotazioni sito
 * - Capienza eventi
 * - Codici ART-...
 * - Email cliente
 * - QR Code
 * - Gestionale
 * - Dashboard
 * - Annullamenti
 * - Presenze / assenze
 * - Scanner interno
 * - Scanner Vercel iPhone / Android
 * - Contatore presenti / capienza
 */


// ============================================================
// CONFIGURAZIONE
// ============================================================

var EMAIL_ARTYOU = 'artyouroma@gmail.com';

var NOME_MITTENTE = 'Artyou Roma';

var WHATSAPP = '+39 327 188 1956';

var SCHEDA_CONTATTI = 'Contatti';

var SCHEDA_CAPIENZA = 'Capienza';

var SCHEDA_PRENOTAZIONI = 'Prenotazioni';

var SCHEDA_DASHBOARD = 'Dashboard';

var SOGLIA_ULTIMI_POSTI = 5;


// Deve essere IDENTICA ad ARTYOU_SCANNER_SECRET su Vercel.
// Dal 11/10/2026 il valore non sta più nel codice: è nelle Proprietà dello script
// (Impostazioni progetto → Proprietà script → ARTYOU_SCANNER_SECRET).
// Se la proprietà manca, scanner e copia da MySQL vengono rifiutati.
var SCANNER_SECRET =
  String(
    PropertiesService
      .getScriptProperties()
      .getProperty('ARTYOU_SCANNER_SECRET') || ''
  ).trim();



// ============================================================
// COLONNE
// ============================================================

var COLONNE_BASE = [
  'Data e ora',
  'Nome',
  'Cognome',
  'Telefono',
  'Email'
];


var COLONNE_CAPIENZA = [

  'Evento (slug)',
  'Descrizione',
  'Capienza',
  'Prenotati',
  'Posti liberi',
  'Tipo',
  'Titolo',
  'Data',
  'Ora',
  'Apertura prenotazioni',
  'Chiusura prenotazioni',
  'Stato',
  'Forza chiusura',
  'Note'

];


var COLONNE_PRENOTAZIONI = [

  'Codice',
  'Data prenotazione',
  'Tipo',
  'Evento',
  'Titolo',
  'Data evento',
  'Ora evento',
  'Nome',
  'Cognome',
  'Telefono',
  'Email',
  'Posti',
  'Stato',
  'Check-in',
  'Ultimo aggiornamento',
  'Modulo',
  'Note'

];



// ============================================================
// POST DAL SITO / API SCANNER
// ============================================================

function doPost(e) {

  var lock =
    LockService.getScriptLock();

  var postiRiservati = false;

  var slugRiservato = '';

  var numeroPostiRiservati = 0;

  // Per prenotazioni composte (es. YEP: camera + livello workshop)
  // contiene tutti gli slug effettivamente scalati dalla capienza.
  var risorseRiservate = [];

  var postiLiberiFinali = null;


  try {

    lock.waitLock(20000);


    if (
      !e ||
      !e.postData ||
      !e.postData.contents
    ) {

      return risposta({
        ok: false,
        errore: 'Richiesta priva di dati'
      });

    }


    var dati;


    try {

      dati =
        JSON.parse(
          e.postData.contents
        );

    } catch (jsonErr) {

      return risposta({
        ok: false,
        errore: 'Dati JSON non validi'
      });

    }


    // ========================================================
    // PIANO OPERATIVO / AREA RISERVATA
    // ========================================================

    var azionePO =
      String(
        dati.action || ''
      )
        .trim()
        .toLowerCase();

    if (
      azionePO.indexOf('po_') === 0
    ) {

      try {

        var poEmail =
          PO_emailFromGoogleToken_(
            dati.token
          );

        if (azionePO === 'po_list') {

          return risposta({
            ok: true,
            events:
              PO_listEvents(
                poEmail,
                String(dati.from || ''),
                String(dati.to || '')
              )
          });

        }

        if (azionePO === 'po_save') {

          return risposta({
            ok: true,
            event:
              PO_saveTask(
                poEmail,
                dati.event || {}
              )
          });

        }

        if (azionePO === 'po_delete') {

          PO_deleteTask(
            poEmail,
            String(dati.id || '')
          );

          return risposta({
            ok: true
          });

        }

        if (azionePO === 'po_people') {

          var poUser =
            PO_requireUser_(
              poEmail
            );

          return risposta({
            ok: true,
            people:
              PO_listPeople(),
            admin:
              !!poUser.admin,
            accessLevel:
              poUser.accessLevel ||
              'Docente'
          });

        }

        if (azionePO === 'po_save_person') {

          return risposta({
            ok: true,
            person:
              PO_savePerson(
                poEmail,
                dati.person || {}
              )
          });

        }

        if (azionePO === 'po_delete_person') {

          PO_deletePerson(
            poEmail,
            String(dati.id || '')
          );

          return risposta({
            ok: true
          });

        }

        if (azionePO === 'po_generate_plan') {

          return risposta(
            PO_generatePlanForSiteEvent(
              poEmail,
              String(
                dati.siteEventId || ''
              ),
              Number(
                dati.siteDateIndex || 0
              )
            )
          );

        }

        return risposta({
          ok: false,
          errore:
            'azione_po_non_valida'
        });

      } catch (errPOPost) {

        return risposta({
          ok: false,
          errore:
            String(
              errPOPost &&
              errPOPost.message
                ? errPOPost.message
                : errPOPost
            )
        });

      }

    }


    // ========================================================
    // GESTIONALE EVENTI WEB
    // ========================================================

    var azioneGestionale =
      String(
        dati.action || ''
      )
        .trim()
        .toLowerCase();

    if (
      dati.pin &&
      (
        azioneGestionale === 'save' ||
        azioneGestionale === 'delete' ||
        azioneGestionale === 'uploadimage'
      )
    ) {

      return risposta(
        gestHandlePost_(dati)
      );

    }



    // ========================================================
    // ANTISPAM
    // ========================================================

    if (dati._hp) {

      return risposta({
        ok: true
      });

    }



    // ========================================================
    // API SCANNER VERCEL
    // ========================================================

    var azioneScanner =
      String(
        dati.action || ''
      )
        .trim()
        .toLowerCase();


    if (
      azioneScanner === 'scanner_lookup' ||
      azioneScanner === 'scanner_checkin' ||
      azioneScanner === 'scanner_stats'
    ) {

      return gestisciScannerApi_(
        dati
      );

    }



    // ========================================================
    // COPIA DA MYSQL (sito con ARTYOU_BOOKING_PRIMARY=mysql)
    // La prenotazione è già stata decisa da MySQL: qui si scrive
    // nel foglio, si aggiornano i contatori e si mandano le email.
    // ========================================================

    if (
      azioneScanner === 'registra'
    ) {

      return registraPrenotazioneMysql_(
        dati,
        lock
      );

    }



    // ========================================================
    // PRENOTAZIONE NORMALE
    // ========================================================

    var errore =
      controlla(dati);


    if (errore) {

      return risposta({
        ok: false,
        errore: errore
      });

    }


    var adesso =
      new Date();


    var modulo =
      nomeSchedaSicuro_(

        dati.Modulo ||
        'Prenotazione'

      );


    var codicePrenotazione =
      '';


    var infoEvento =
      null;



    // ========================================================
    // EVENTO
    // ========================================================

    if (dati.Evento) {


      var postiRichiesti =
        parseInt(
          dati.Posti,
          10
        );


      if (
        !Number.isFinite(
          postiRichiesti
        ) ||
        postiRichiesti < 1
      ) {

        postiRichiesti = 1;

      }


      if (
        postiRichiesti > 20
      ) {

        return risposta({
          ok: false,
          errore:
            'Numero massimo di posti superato'
        });

      }



      codicePrenotazione =
        generaCodicePrenotazione_(
          adesso
        );


      dati['Codice prenotazione'] =
        codicePrenotazione;


      dati.Posti =
        postiRichiesti;



      // Una prenotazione normale usa una sola risorsa (Evento).
      // YEP può invece inviare anche dati.Risorse con più slug,
      // ad esempio: camera doppia + livello principianti.
      var risorseRichieste =
        normalizzaRisorsePrenotazione_(
          dati
        );


      var esito =
        prenotaRisorse_(

          risorseRichieste,

          postiRichiesti

        );


      if (
        esito &&
        !esito.ok
      ) {

        return risposta(
          esito
        );

      }


      if (
        esito &&
        esito.ok
      ) {

        postiRiservati =
          true;


        risorseRiservate =
          esito.risorsePrenotate ||
          [];


        slugRiservato =
          risorseRiservate.length
            ? risorseRiservate[0]
            : normalizzaSlug_(
                dati.Evento
              );


        numeroPostiRiservati =
          postiRichiesti;


        // Conserva nel record la lista delle risorse usate.
        // scriviRiga() la aggiunge automaticamente anche alla scheda modulo.
        dati.Risorse =
          JSON.stringify(
            risorseRichieste
          );


        postiLiberiFinali =

          typeof esito.liberi ===
          'number'

            ? esito.liberi

            : null;


        infoEvento =
          esito.evento ||
          null;

      }



      // Completa dati evento
      if (infoEvento) {


        if (!dati.Tipo) {

          dati.Tipo =
            infoEvento.tipo;

        }


        if (!dati.Titolo) {

          dati.Titolo =
            infoEvento.titolo;

        }


        if (
          !dati['Data evento']
        ) {

          dati['Data evento'] =
            infoEvento.data;

        }


        if (
          !dati['Ora evento']
        ) {

          dati['Ora evento'] =
            infoEvento.ora;

        }

      }



      scriviPrenotazione_(

        codicePrenotazione,

        dati,

        modulo,

        adesso,

        infoEvento

      );

    }



    // ========================================================
    // SCHEDA MODULO
    // ========================================================

    scriviRiga(

      modulo,

      dati,

      adesso

    );



    // ========================================================
    // CONTATTI
    // ========================================================

    aggiornaContatti(

      dati,

      modulo,

      adesso

    );



    aggiornaDashboard_();



    // Libera prima delle email
    try {

      lock.releaseLock();

    } catch (x) {}



    // ========================================================
    // EMAIL ARTYOU
    // ========================================================

    var emailAdmin = {ok: true};
    var emailUtente = {ok: true};
    try {

      inviaEmailArtyou(

        modulo,

        dati,

        adesso

      );

    } catch (mailErr1) {
      emailAdmin = {ok: false};

      console.error(
        'Errore email Artyou: ' +
        mailErr1
      );

    }



    // ========================================================
    // EMAIL CLIENTE
    // ========================================================

    try {

      inviaEmailConferma(

        modulo,

        dati

      );

    } catch (mailErr2) {
      emailUtente = {ok: false};

      console.error(
        'Errore email cliente: ' +
        mailErr2
      );

    }



    return risposta({

      ok: true,
      emailAdmin: emailAdmin,
      emailUtente: emailUtente,

      codice:
        codicePrenotazione ||
        null,

      liberi:
        postiLiberiFinali,

      stato:
        codicePrenotazione
          ? 'CONFERMATA'
          : null

    });



  } catch (err) {


    console.error(err);



    // rollback posti
    if (
      postiRiservati &&
      numeroPostiRiservati > 0
    ) {

      try {

        if (
          risorseRiservate &&
          risorseRiservate.length
        ) {

          liberaRisorse_(

            risorseRiservate,

            numeroPostiRiservati

          );

        } else if (
          slugRiservato
        ) {

          // Compatibilità con le vecchie prenotazioni a risorsa singola.
          liberaPosti_(

            slugRiservato,

            numeroPostiRiservati

          );

        }

      } catch (rollbackErr) {

        console.error(
          'Errore rollback posti: ' +
          rollbackErr
        );

      }

    }



    return risposta({

      ok: false,

      errore:
        String(err)

    });


  } finally {


    try {

      lock.releaseLock();

    } catch (x) {}

  }

}



// ============================================================
// GET
// ============================================================

function doGet(e) {


  // ==========================================================
  // PIANO OPERATIVO / AREA RISERVATA
  // ==========================================================

  if (
    e &&
    e.parameter &&
    e.parameter.action
  ) {

    var azionePOGet =
      String(
        e.parameter.action || ''
      )
        .trim()
        .toLowerCase();

    if (
      azionePOGet.indexOf('po_') === 0
    ) {

      try {

        var poEmailGet =
          PO_emailFromGoogleToken_(
            e.parameter.token
          );

        if (
          azionePOGet ===
          'po_session'
        ) {

          return risposta(
            PO_session(
              poEmailGet
            )
          );

        }

        if (
          azionePOGet ===
          'po_list'
        ) {

          return risposta({
            ok: true,
            events:
              PO_listEvents(
                poEmailGet,
                String(
                  e.parameter.from || ''
                ),
                String(
                  e.parameter.to || ''
                )
              )
          });

        }

        if (
          azionePOGet ===
          'po_people'
        ) {

          var poUserGet =
            PO_requireUser_(
              poEmailGet
            );

          return risposta({
            ok: true,
            people:
              PO_listPeople(),
            admin:
              !!poUserGet.admin,
            accessLevel:
              poUserGet.accessLevel ||
              'Docente'
          });

        }

        return risposta({
          ok: false,
          errore:
            'azione_po_non_valida'
        });

      } catch (errPOGet) {

        return risposta({
          ok: false,
          errore:
            String(
              errPOGet &&
              errPOGet.message
                ? errPOGet.message
                : errPOGet
            )
        });

      }

    }

  }


  // ==========================================================
  // GESTIONALE EVENTI WEB
  // ==========================================================

  if (
    e &&
    e.parameter &&
    e.parameter.action
  ) {

    var azioneGestionale =
      String(
        e.parameter.action || ''
      )
        .trim()
        .toLowerCase();

    if (
      azioneGestionale === 'list' ||
      azioneGestionale === 'ping'
    ) {

      try {

        return risposta(
          gestHandleGet_(
            e.parameter
          )
        );

      } catch (errGestionale) {

        return risposta({
          ok: false,
          errore:
            String(
              errGestionale &&
              errGestionale.message
                ? errGestionale.message
                : errGestionale
            )
        });

      }

    }

  }


  if (
    e &&
    e.parameter &&
    e.parameter.scanner === '1'
  ) {

    return HtmlService

      .createHtmlOutputFromFile(
        'Scanner'
      )

      .setTitle(
        'Artyou Roma – Check-in'
      )

      .addMetaTag(
        'viewport',
        'width=device-width, initial-scale=1, viewport-fit=cover'
      );

  }



  if (
    e &&
    e.parameter &&
    e.parameter.disponibilita === '1'
  ) {

    return risposta({

      ok: true,

      disponibilita:
        leggiDisponibilita()

    });

  }



  if (
    e &&
    e.parameter &&
    e.parameter.eventi === '1'
  ) {

    return risposta({

      ok: true,

      eventi:
        leggiEventiPubblici_()

    });

  }



  return ContentService
    .createTextOutput(
      'Sistema prenotazioni Artyou attivo ✔'
    );

}



// ============================================================
// CODICE PRENOTAZIONE
// ============================================================

function generaCodicePrenotazione_(data) {


  var giorno =
    Utilities.formatDate(

      data,

      'Europe/Rome',

      'yyyyMMdd'

    );


  var casuale =
    Utilities
      .getUuid()
      .replace(/-/g, '')
      .substring(0, 4)
      .toUpperCase();


  return (
    'ART-' +
    giorno +
    '-' +
    casuale
  );

}



// ============================================================
// SCHEDA CAPIENZA
// ============================================================

function schedaCapienza_() {


  var foglio =
    SpreadsheetApp
      .getActiveSpreadsheet();


  var s =
    foglio.getSheetByName(
      SCHEDA_CAPIENZA
    );


  if (!s) {

    s =
      nuovaScheda(

        foglio,

        SCHEDA_CAPIENZA,

        COLONNE_CAPIENZA

      );


    // La formattazione è costosa: eseguila solo alla creazione
    // della scheda, non ad ogni semplice lettura del gestionale.
    preparaPannelloCapienza_(
      s
    );

  }


  return s;

}



// ============================================================
// FORMATTA CAPIENZA
// ============================================================

function preparaPannelloCapienza_(s) {


  s.setFrozenRows(1);


  s.setColumnWidth(1, 160);

  s.setColumnWidth(2, 220);

  s.setColumnWidth(3, 100);

  s.setColumnWidth(4, 100);

  s.setColumnWidth(5, 100);

  s.setColumnWidth(6, 130);

  s.setColumnWidth(7, 240);

  s.setColumnWidth(8, 110);

  s.setColumnWidth(9, 90);

  s.setColumnWidth(10, 170);

  s.setColumnWidth(11, 170);

  s.setColumnWidth(12, 160);

  s.setColumnWidth(13, 140);

  s.setColumnWidth(14, 250);


  s.getRange('C:E')
    .setNumberFormat('0');


  s.getRange('H:H')
    .setNumberFormat(
      'dd/MM/yyyy'
    );


  s.getRange('I:I')
    .setNumberFormat(
      'HH:mm'
    );


  s.getRange('J:K')
    .setNumberFormat(
      'dd/MM/yyyy HH:mm'
    );

}



// ============================================================
// SLUG
// ============================================================

function normalizzaSlug_(v) {


  return String(
    v || ''
  )
    .trim()
    .toLowerCase();

}



// ============================================================
// RISORSE MULTIPLE DI PRENOTAZIONE
// ============================================================

/**
 * Restituisce l'elenco degli slug da scalare per una prenotazione.
 *
 * - prenotazioni normali: [Evento]
 * - prenotazioni composte (es. YEP): dati.Risorse + Evento
 *
 * dati.Risorse può arrivare come array, JSON string, oppure stringa
 * separata da virgole / pipe.
 */
function normalizzaRisorsePrenotazione_(dati) {

  dati = dati || {};

  var elenco = [];

  var grezzo =
    dati.Risorse;


  if (
    Array.isArray(
      grezzo
    )
  ) {

    elenco =
      grezzo.slice();

  }

  else if (
    grezzo !== undefined &&
    grezzo !== null &&
    String(grezzo).trim() !== ''
  ) {

    var testo =
      String(
        grezzo
      ).trim();


    try {

      var parsed =
        JSON.parse(
          testo
        );


      if (
        Array.isArray(
          parsed
        )
      ) {

        elenco =
          parsed;

      } else {

        elenco =
          testo.split(
            /[|,]/
          );

      }

    } catch (err) {

      elenco =
        testo.split(
          /[|,]/
        );

    }

  }


  // Evento resta sempre la risorsa primaria e viene mantenuto
  // per compatibilità con scanner, gestionale e prenotazioni esistenti.
  if (
    dati.Evento
  ) {

    elenco.unshift(
      dati.Evento
    );

  }


  var risultato = [];


  elenco.forEach(
    function(v) {

      var slug =
        normalizzaSlug_(
          v
        );


      if (
        slug &&
        risultato.indexOf(
          slug
        ) === -1
      ) {

        risultato.push(
          slug
        );

      }

    }
  );


  return risultato;

}


/**
 * Prenota in modo atomico tutte le risorse richieste.
 * Se una delle risorse è piena/chiusa, libera quelle già scalate.
 *
 * Mantiene esattamente il comportamento di prenotaPosti() per
 * gli eventi tradizionali.
 */
function prenotaRisorse_(
  risorse,
  richiesti
) {

  risorse =
    Array.isArray(
      risorse
    )
      ? risorse
      : [];


  if (
    risorse.length === 0
  ) {

    return {
      ok: true,
      evento: null,
      liberi: null,
      risorsePrenotate: []
    };

  }


  var prenotate = [];

  var minimoLiberi = null;

  var infoEvento = null;


  for (
    var i = 0;
    i < risorse.length;
    i++
  ) {

    var slug =
      normalizzaSlug_(
        risorse[i]
      );


    if (!slug) {

      continue;

    }


    var esito =
      prenotaPosti(
        slug,
        richiesti
      );


    if (
      esito &&
      !esito.ok
    ) {

      // Annulla le risorse già prenotate in questo stesso tentativo.
      liberaRisorse_(
        prenotate,
        richiesti
      );


      esito.risorsa =
        slug;

      return esito;

    }


    // Se lo slug non è presente in Capienza, prenotaPosti()
    // restituisce ok=true senza modificarne i contatori.
    // Lo consideriamo comunque parte della prenotazione, così il
    // record conserva la scelta completa dell'utente.
    prenotate.push(
      slug
    );


    if (
      esito &&
      esito.evento &&
      !infoEvento
    ) {

      infoEvento =
        esito.evento;

    }


    if (
      esito &&
      typeof esito.liberi === 'number'
    ) {

      minimoLiberi =
        minimoLiberi === null
          ? esito.liberi
          : Math.min(
              minimoLiberi,
              esito.liberi
            );

    }

  }


  return {
    ok: true,
    evento: infoEvento,
    liberi: minimoLiberi,
    risorsePrenotate: prenotate
  };

}


/**
 * Libera più risorse mantenendo la funzione liberaPosti_ originale.
 */
function liberaRisorse_(
  risorse,
  quantita
) {

  if (
    !Array.isArray(
      risorse
    )
  ) {

    return;

  }


  var giaLiberate = [];


  risorse.forEach(
    function(v) {

      var slug =
        normalizzaSlug_(
          v
        );


      if (
        !slug ||
        giaLiberate.indexOf(
          slug
        ) !== -1
      ) {

        return;

      }


      liberaPosti_(
        slug,
        quantita
      );


      giaLiberate.push(
        slug
      );

    }
  );

}


/**
 * Salva le risorse multiple dentro la colonna Note della scheda
 * Prenotazioni. Non aggiunge colonne e quindi non modifica scanner,
 * dashboard o gestionale già esistenti.
 */
function creaNotePrenotazione_(
  dati
) {

  dati = dati || {};

  var parti = [];


  if (
    dati.Note
  ) {

    parti.push(
      String(
        dati.Note
      )
    );

  }


  var risorse =
    normalizzaRisorsePrenotazione_(
      dati
    );


  if (
    risorse.length > 1
  ) {

    parti.push(
      'ARTYOU_RISORSE=' +
      JSON.stringify(
        risorse
      )
    );

  }


  return parti.join(
    ' | '
  );

}


/**
 * Recupera dalla colonna Note la lista risorse di una prenotazione
 * composta. Le prenotazioni storiche continuano a funzionare perché,
 * se il marcatore non esiste, il gestionale usa il solo Evento.
 */
function leggiRisorseDaNote_(
  note
) {

  var testo =
    String(
      note || ''
    );


  var prefisso =
    'ARTYOU_RISORSE=';


  var indice =
    testo.indexOf(
      prefisso
    );


  if (
    indice < 0
  ) {

    return [];

  }


  var json =
    testo.substring(
      indice +
      prefisso.length
    );


  // Se dopo il JSON sono state aggiunte altre note, prova a fermarsi
  // prima del separatore usato da creaNotePrenotazione_.
  var separatore =
    json.indexOf(
      ' | '
    );


  if (
    separatore >= 0
  ) {

    json =
      json.substring(
        0,
        separatore
      );

  }


  try {

    var parsed =
      JSON.parse(
        json
      );


    if (
      !Array.isArray(
        parsed
      )
    ) {

      return [];

    }


    return parsed
      .map(
        function(v) {

          return normalizzaSlug_(
            v
          );

        }
      )
      .filter(
        function(v, i, a) {

          return (
            v &&
            a.indexOf(v) === i
          );

        }
      );

  } catch (err) {

    return [];

  }

}


// ============================================================
// TROVA EVENTO
// ============================================================

function trovaRigaCapienza_(
  s,
  slug
) {


  var n =
    s.getLastRow();


  if (
    n < 2
  ) {

    return -1;

  }


  var col =
    s.getRange(
      2,
      1,
      n - 1,
      1
    )
    .getValues();


  for (
    var i = 0;
    i < col.length;
    i++
  ) {


    if (
      normalizzaSlug_(
        col[i][0]
      ) === slug
    ) {

      return i + 2;

    }

  }


  return -1;

}



// ============================================================
// AGGIORNA CAPIENZA
// ============================================================

function calcolaStatoEvento_(capienza, prenotati, aperturaGrezz, chiusuraGrezz, forzaGrezz, adesso) {

  capienza = Number(capienza) || 0;
  prenotati = Number(prenotati) || 0;

  var liberi = Math.max(0, capienza - prenotati);
  var apertura = valoreData_(aperturaGrezz);
  var chiusura = valoreData_(chiusuraGrezz);
  var forzaChiusura = String(forzaGrezz || '').trim().toUpperCase();
  adesso = adesso || new Date();

  var stato;

  if (forzaChiusura === 'SI' || forzaChiusura === 'SÌ') {
    stato = 'CHIUSO';
  } else if (apertura && adesso < apertura) {
    stato = 'NON ANCORA APERTO';
  } else if (chiusura && adesso > chiusura) {
    stato = 'CHIUSO';
  } else if (liberi <= 0) {
    stato = 'ESAURITO';
  } else if (liberi <= SOGLIA_ULTIMI_POSTI) {
    stato = 'ULTIMI POSTI';
  } else {
    stato = 'APERTO';
  }

  return {
    liberi: liberi,
    stato: stato
  };
}


// ============================================================
// AGGIORNA CAPIENZA - VERSIONE BULK
// ============================================================

function aggiornaPannelloCapienza() {

  var s = schedaCapienza_();
  var ultima = s.getLastRow();

  if (ultima < 2) {
    aggiornaDashboard_();
    return;
  }

  var righe = s.getRange(2, 1, ultima - 1, 14).getValues();
  var adesso = new Date();
  var liberiOut = [];
  var statiOut = [];
  var backgrounds = [];
  var fontColors = [];

  righe.forEach(function(v) {
    var slug = normalizzaSlug_(v[0]);

    if (!slug) {
      liberiOut.push([v[4] || '']);
      statiOut.push([v[11] || '']);
      backgrounds.push([null]);
      fontColors.push([null]);
      return;
    }

    var calc = calcolaStatoEvento_(v[2], v[3], v[9], v[10], v[12], adesso);
    liberiOut.push([calc.liberi]);
    statiOut.push([calc.stato]);

    if (calc.stato === 'APERTO') {
      backgrounds.push(['#D9EAD3']);
      fontColors.push(['#274E13']);
    } else if (calc.stato === 'ULTIMI POSTI') {
      backgrounds.push(['#FFF2CC']);
      fontColors.push(['#7F6000']);
    } else if (calc.stato === 'ESAURITO') {
      backgrounds.push(['#F4CCCC']);
      fontColors.push(['#990000']);
    } else {
      backgrounds.push(['#D9D9D9']);
      fontColors.push(['#444444']);
    }
  });

  s.getRange(2, 5, liberiOut.length, 1).setValues(liberiOut);
  var rangeStati = s.getRange(2, 12, statiOut.length, 1);
  rangeStati.setValues(statiOut);
  rangeStati.setFontWeight('bold').setHorizontalAlignment('center');
  rangeStati.setBackgrounds(backgrounds).setFontColors(fontColors);

  aggiornaDashboard_();
}


// ============================================================
// AGGIORNA RIGA EVENTO
// ============================================================

function aggiornaRigaCapienza_(s, riga) {

  // Una sola lettura della riga invece di molte getValue().
  var v = s.getRange(riga, 1, 1, 14).getValues()[0];
  var slug = normalizzaSlug_(v[0]);

  if (!slug) {
    return;
  }

  var calc = calcolaStatoEvento_(
    v[2],
    v[3],
    v[9],
    v[10],
    v[12],
    new Date()
  );

  // Una sola scrittura per posti liberi + stato.
  s.getRange(riga, 5, 1, 8).setValues([[
    calc.liberi,
    v[5],
    v[6],
    v[7],
    v[8],
    v[9],
    v[10],
    calc.stato
  ]]);

  coloraStato_(s, riga, calc.stato);
}


// ============================================================
// COLORI EVENTO
// ============================================================

function coloraStato_(
  s,
  riga,
  stato
) {


  var cella =
    s.getRange(
      riga,
      12
    );


  cella
    .setFontWeight('bold')
    .setHorizontalAlignment(
      'center'
    );


  if (
    stato === 'APERTO'
  ) {

    cella
      .setBackground('#D9EAD3')
      .setFontColor('#274E13');

  }

  else if (
    stato === 'ULTIMI POSTI'
  ) {

    cella
      .setBackground('#FFF2CC')
      .setFontColor('#7F6000');

  }

  else if (
    stato === 'ESAURITO'
  ) {

    cella
      .setBackground('#F4CCCC')
      .setFontColor('#990000');

  }

  else {

    cella
      .setBackground('#D9D9D9')
      .setFontColor('#444444');

  }

}



// ============================================================
// PRENOTA POSTI
// ============================================================

function prenotaPosti(
  slugGrezzo,
  richiesti
) {


  richiesti =
    Math.floor(
      Number(richiesti)
    );


  var slug =
    normalizzaSlug_(
      slugGrezzo
    );


  var s =
    schedaCapienza_();


  var riga =
    trovaRigaCapienza_(
      s,
      slug
    );


  if (
    riga < 0
  ) {

    return {

      ok: true,

      evento: null,

      liberi: null

    };

  }


  aggiornaRigaCapienza_(
    s,
    riga
  );


  var stato =
    String(
      s.getRange(
        riga,
        12
      ).getValue()
    );


  if (
    stato === 'CHIUSO'
  ) {

    return {

      ok: false,

      errore:
        'prenotazioni_chiuse'

    };

  }


  if (
    stato ===
    'NON ANCORA APERTO'
  ) {

    return {

      ok: false,

      errore:
        'prenotazioni_non_aperte'

    };

  }


  var capienza =
    Number(
      s.getRange(
        riga,
        3
      ).getValue()
    ) || 0;


  var prenotati =
    Number(
      s.getRange(
        riga,
        4
      ).getValue()
    ) || 0;


  var liberi =
    Math.max(
      0,
      capienza -
      prenotati
    );


  if (
    richiesti > liberi
  ) {

    return {

      ok: false,

      errore:
        liberi === 0
          ? 'esaurito'
          : 'posti_insufficienti',

      liberi:
        liberi

    };

  }


  var nuoviPrenotati =
    prenotati +
    richiesti;


  s.getRange(
    riga,
    4
  ).setValue(
    nuoviPrenotati
  );


  aggiornaRigaCapienza_(
    s,
    riga
  );


  return {

    ok: true,

    liberi:
      Math.max(
        0,
        capienza -
        nuoviPrenotati
      ),

    evento:
      datiEventoDaRiga_(
        s,
        riga
      )

  };

}



// ============================================================
// LIBERA POSTI
// ============================================================

function liberaPosti_(
  slugGrezzo,
  quantita
) {


  var slug =
    normalizzaSlug_(
      slugGrezzo
    );


  var posti =
    Math.max(
      0,
      Number(quantita) ||
      0
    );


  var s =
    schedaCapienza_();


  var riga =
    trovaRigaCapienza_(
      s,
      slug
    );


  if (
    riga < 0
  ) {

    return;

  }


  var prenotati =
    Number(
      s.getRange(
        riga,
        4
      ).getValue()
    ) || 0;


  s.getRange(
    riga,
    4
  ).setValue(

    Math.max(
      0,
      prenotati -
      posti
    )

  );


  aggiornaRigaCapienza_(
    s,
    riga
  );

}




// ============================================================
// DATI SAGGI SALVATI NELLE NOTE EVENTO
// ============================================================
function leggiSaggiEventoDaNote_(note) {
  var testo = String(note || '');
  var prefisso = 'ARTYOU_SAGGI=';
  var indice = testo.indexOf(prefisso);
  if (indice < 0) return null;
  var json = testo.substring(indice + prefisso.length);
  var separatore = json.indexOf(' | ');
  if (separatore >= 0) json = json.substring(0, separatore);
  try {
    var saggi = JSON.parse(json);
    if (!saggi || typeof saggi !== 'object') return null;
    return saggi;
  } catch (err) {
    return null;
  }
}

// ============================================================
// DATI EVENTO
// ============================================================

function datiEventoDaRiga_(
  s,
  riga
) {


  var v =
    s.getRange(
      riga,
      1,
      1,
      14
    )
    .getValues()[0];


  return {

    slug:
      String(v[0] || ''),

    descrizione:
      String(v[1] || ''),

    capienza:
      Number(v[2]) || 0,

    prenotati:
      Number(v[3]) || 0,

    liberi:
      Number(v[4]) || 0,

    tipo:
      String(v[5] || ''),

    titolo:
      String(
        v[6] ||
        v[1] ||
        ''
      ),

    data:
      formattaDataPerTesto_(
        v[7]
      ),

    dataInput:
      formattaDataInputGestionale_(
        v[7]
      ),

    ora:
      formattaOraPerTesto_(
        v[8]
      ),

    oraInput:
      formattaOraInputGestionale_(
        v[8]
      ),

    aperturaInput:
      formattaDataOraInputGestionale_(
        v[9]
      ),

    chiusuraInput:
      formattaDataOraInputGestionale_(
        v[10]
      ),

    stato:
      String(v[11] || ''),

    forzaChiusura:
      String(v[12] || ''),

    note:
      String(v[13] || ''),

    saggi:
      leggiSaggiEventoDaNote_(v[13])

  };

}



// ============================================================
// DISPONIBILITÀ
// ============================================================

function leggiDisponibilita() {

  var s = schedaCapienza_();
  var out = {};
  var ultima = s.getLastRow();

  if (ultima < 2) {
    return out;
  }

  // Una sola lettura dell'intera tabella.
  // Durante una semplice visita al sito NON scrive nulla sul foglio.
  var righe = s.getRange(2, 1, ultima - 1, 14).getValues();
  var adesso = new Date();

  righe.forEach(function(v) {

    var slug = normalizzaSlug_(v[0]);

    if (!slug) {
      return;
    }

    var calc = calcolaStatoEvento_(
      v[2],   // Capienza
      v[3],   // Prenotati
      v[9],   // Apertura
      v[10],  // Chiusura
      v[12],  // Forza chiusura
      adesso
    );

    out[slug] = calc.liberi;

  });

  return out;

}



// ============================================================
// EVENTI PUBBLICI
// ============================================================

function leggiEventiPubblici_() {

  var s = schedaCapienza_();
  var risultato = {};
  var ultima = s.getLastRow();

  if (ultima < 2) {
    return risultato;
  }

  // Prezzi YEP salvati nel Gestionale Eventi.
  // Restano fuori dal foglio Capienza e vengono solo
  // aggiunti alla risposta pubblica usata dal sito.
  var yepPrezziPerSlug = {};
  var yepPrezziGlobali = null;

  try {

    if (
      typeof gestAdminEvents_ ===
      'function'
    ) {

      var eventiGestionali =
        gestAdminEvents_();

      eventiGestionali.forEach(
        function(ev) {

          if (
            !ev ||
            !ev.yepPricing
          ) {
            return;
          }

          var slugGestionale =
            normalizzaSlug_(
              ev.slug
            );

          if (slugGestionale) {

            yepPrezziPerSlug[
              slugGestionale
            ] = ev.yepPricing;

          }

          if (!yepPrezziGlobali) {

            yepPrezziGlobali =
              ev.yepPricing;

          }

        }
      );

    }

  } catch (errPrezziYEP) {

    console.error(
      'Errore lettura prezzi YEP: ' +
      errPrezziYEP
    );

  }

  // Una sola lettura bulk.
  // Nessun aggiornaRigaCapienza_(), nessun setValue(), nessun colore.
  var righe = s.getRange(2, 1, ultima - 1, 14).getValues();
  var adesso = new Date();

  righe.forEach(function(v) {

    var slug = normalizzaSlug_(v[0]);

    if (!slug) {
      return;
    }

    var calc = calcolaStatoEvento_(
      v[2],   // Capienza
      v[3],   // Prenotati
      v[9],   // Apertura
      v[10],  // Chiusura
      v[12],  // Forza chiusura
      adesso
    );

    var tipoEvento =
      String(v[5] || '');

    var titoloEvento =
      String(v[6] || v[1] || '');

    var eYep =
      /yep/i.test(slug) ||
      /yep/i.test(tipoEvento) ||
      /yep/i.test(titoloEvento);

    risultato[slug] = {
      slug: String(v[0] || ''),
      descrizione: String(v[1] || ''),
      capienza: Number(v[2]) || 0,
      prenotati: Number(v[3]) || 0,
      liberi: calc.liberi,
      tipo: tipoEvento,
      titolo: titoloEvento,
      data: formattaDataPerTesto_(v[7]),
      dataInput: formattaDataInputGestionale_(v[7]),
      ora: formattaOraPerTesto_(v[8]),
      oraInput: formattaOraInputGestionale_(v[8]),
      aperturaInput: formattaDataOraInputGestionale_(v[9]),
      chiusuraInput: formattaDataOraInputGestionale_(v[10]),
      stato: calc.stato,
      forzaChiusura: String(v[12] || ''),
      note: String(v[13] || ''),
      saggi: leggiSaggiEventoDaNote_(v[13]),
      yepPricing:
        yepPrezziPerSlug[slug] ||
        (
          eYep
            ? yepPrezziGlobali
            : null
        )
    };

  });

  return risultato;

}


// ============================================================
// SCHEDA PRENOTAZIONI
// ============================================================

function schedaPrenotazioni_() {


  var foglio =
    SpreadsheetApp
      .getActiveSpreadsheet();


  var s =
    foglio.getSheetByName(
      SCHEDA_PRENOTAZIONI
    );


  if (!s) {

    s =
      nuovaScheda(

        foglio,

        SCHEDA_PRENOTAZIONI,

        COLONNE_PRENOTAZIONI

      );

  }


  return s;

}



// ============================================================
// SCRIVE PRENOTAZIONE
// ============================================================

function scriviPrenotazione_(
  codice,
  dati,
  modulo,
  adesso,
  infoEvento
) {


  var s =
    schedaPrenotazioni_();


  var tipo =
    dati.Tipo ||
    (
      infoEvento
        ? infoEvento.tipo
        : ''
    );


  var titolo =
    dati.Titolo ||
    (
      infoEvento
        ? infoEvento.titolo
        : ''
    );


  var dataEvento =
    dati['Data evento'] ||
    (
      infoEvento
        ? infoEvento.data
        : ''
    );


  var oraEvento =
    dati['Ora evento'] ||
    (
      infoEvento
        ? infoEvento.ora
        : ''
    );


  var posti =
    Number(
      dati.Posti
    ) || 1;


  s.appendRow([

    codice,
    adesso,
    cellaSicura_(tipo),
    cellaSicura_(dati.Evento || ''),
    cellaSicura_(titolo),
    cellaSicura_(dataEvento),
    cellaSicura_(oraEvento),
    cellaSicura_(dati.Nome || ''),
    cellaSicura_(dati.Cognome || ''),
    cellaSicura_(dati.Telefono || ''),
    cellaSicura_(dati.Email || ''),
    posti,
    'CONFERMATA',
    '',
    adesso,
    cellaSicura_(modulo),
    cellaSicura_(
      creaNotePrenotazione_(
        dati
      )
    )

  ]);


  var riga =
    s.getLastRow();


  coloraStatoPrenotazione_(
    s,
    riga,
    'CONFERMATA'
  );

}



// ============================================================
// TROVA PRENOTAZIONE
// ============================================================

function trovaRigaPrenotazione_(
  s,
  codice
) {


  var ultimo =
    s.getLastRow();


  if (
    ultimo < 2
  ) {

    return -1;

  }


  var valori =
    s.getRange(
      2,
      1,
      ultimo - 1,
      1
    ).getValues();


  var cerca =
    String(
      codice || ''
    )
      .trim()
      .toUpperCase();


  for (
    var i = 0;
    i < valori.length;
    i++
  ) {


    if (
      String(
        valori[i][0] ||
        ''
      )
        .trim()
        .toUpperCase() ===
      cerca
    ) {

      return i + 2;

    }

  }


  return -1;

}



// ============================================================
// COLORE STATO PRENOTAZIONE
// ============================================================

function coloraStatoPrenotazione_(
  s,
  riga,
  stato
) {


  var cella =
    s.getRange(
      riga,
      13
    );


  if (
    stato === 'CONFERMATA'
  ) {

    cella
      .setBackground('#D9EAF7')
      .setFontColor('#134F5C');

  }

  else if (
    stato === 'PRESENTE'
  ) {

    cella
      .setBackground('#D9EAD3')
      .setFontColor('#274E13');

  }

  else if (
    stato === 'ASSENTE'
  ) {

    cella
      .setBackground('#FFF2CC')
      .setFontColor('#7F6000');

  }

  else if (
    stato === 'ANNULLATA'
  ) {

    cella
      .setBackground('#F4CCCC')
      .setFontColor('#990000');

  }


  cella
    .setFontWeight('bold');

}



// ============================================================
// VALIDAZIONE
// ============================================================

function controlla(d) {


  if (
    !d.Nome ||
    !d.Cognome
  ) {

    return (
      'Nome e cognome obbligatori'
    );

  }


  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
      .test(
        String(
          d.Email || ''
        ).trim()
      )
  ) {

    return (
      'Email non valida'
    );

  }


  if (
    String(
      d.Telefono || ''
    )
      .replace(
        /\D/g,
        ''
      )
      .length < 8
  ) {

    return (
      'Telefono non valido'
    );

  }


  return '';

}



// ============================================================
// SCRIVE SCHEDA MODULO
// ============================================================

function scriviRiga(
  modulo,
  dati,
  adesso
) {


  var foglio =
    SpreadsheetApp
      .getActiveSpreadsheet();


  var scheda =
    foglio.getSheetByName(
      modulo
    ) ||
    nuovaScheda(

      foglio,

      modulo,

      COLONNE_BASE

    );


  var intestazioni =
    scheda.getRange(
      1,
      1,
      1,
      scheda.getLastColumn()
    )
    .getValues()[0];


  Object
    .keys(dati)
    .forEach(
      function(k) {


        if (
          k.charAt(0) === '_' ||
          k === 'Modulo'
        ) {

          return;

        }


        if (
          intestazioni.indexOf(k) === -1 &&
          !colonnaAmmessa_(k, intestazioni.length)
        ) {

          return;

        }


        if (
          intestazioni.indexOf(k) === -1
        ) {


          intestazioni.push(k);


          scheda.getRange(
            1,
            intestazioni.length
          )
          .setValue(k);

        }

      }
    );


  var riga =
    intestazioni.map(
      function(k) {


        if (
          k === 'Data e ora'
        ) {

          return adesso;

        }


        return (
          dati[k] !== undefined
            ? cellaSicura_(String(dati[k]))
            : ''
        );

      }
    );


  scheda.appendRow(
    riga
  );

}



// ============================================================
// CONTATTI
// ============================================================

function aggiornaContatti(
  dati,
  modulo,
  adesso
) {


  var foglio =
    SpreadsheetApp
      .getActiveSpreadsheet();


  var intestazioni = [

    'Telefono',
    'Nome',
    'Cognome',
    'Email',
    'Primo contatto',
    'Ultimo contatto',
    'Moduli compilati'

  ];


  var scheda =
    foglio.getSheetByName(
      SCHEDA_CONTATTI
    ) ||
    nuovaScheda(

      foglio,

      SCHEDA_CONTATTI,

      intestazioni

    );


  var tel =
    normalizzaTelefono(
      dati.Telefono
    );


  var ultima =
    scheda.getLastRow();


  if (
    ultima > 1
  ) {


    var numeri =
      scheda.getRange(
        2,
        1,
        ultima - 1,
        1
      ).getValues();


    for (
      var i = 0;
      i < numeri.length;
      i++
    ) {


      if (
        normalizzaTelefono(
          numeri[i][0]
        ) === tel
      ) {


        var r =
          i + 2;


        scheda.getRange(
          r,
          2,
          1,
          3
        ).setValues([[
          cellaSicura_(dati.Nome),
          cellaSicura_(dati.Cognome),
          cellaSicura_(dati.Email)
        ]]);


        scheda.getRange(
          r,
          6
        ).setValue(
          adesso
        );


        return;

      }

    }

  }


  scheda.appendRow([

    tel,
    cellaSicura_(dati.Nome),
    cellaSicura_(dati.Cognome),
    cellaSicura_(dati.Email),
    adesso,
    adesso,
    cellaSicura_(modulo)

  ]);

}



// ============================================================
// TELEFONO
// ============================================================

function normalizzaTelefono(t) {


  var s =
    String(
      t || ''
    )
      .replace(
        /[^\d+]/g,
        ''
      );


  if (
    s.indexOf('00') === 0
  ) {

    s =
      '+' +
      s.slice(2);

  }


  if (
    s.charAt(0) !== '+'
  ) {

    s =
      '+39' +
      s;

  }


  return s;

}



// ============================================================
// CREA SCHEDA
// ============================================================

function nuovaScheda(
  foglio,
  nome,
  intestazioni
) {


  var s =
    foglio.insertSheet(
      nome
    );


  s.getRange(
    1,
    1,
    1,
    intestazioni.length
  )
    .setValues([
      intestazioni
    ])
    .setFontWeight('bold')
    .setBackground('#13181D')
    .setFontColor('#FFFFFF');


  s.setFrozenRows(1);


  return s;

}



// ============================================================
// NOME SCHEDA
// ============================================================

function nomeSchedaSicuro_(v) {


  var nome =
    String(
      v || 'Modulo'
    )
      .replace(
        /[\/\?\*\[\]:]/g,
        '-'
      )
      .trim();


  if (!nome) {

    nome =
      'Modulo';

  }


  return nome.slice(
    0,
    90
  );

}



// ============================================================
// DASHBOARD
// ============================================================

function aggiornaDashboard_() {


  var foglio =
    SpreadsheetApp
      .getActiveSpreadsheet();


  var dashboard =
    foglio.getSheetByName(
      SCHEDA_DASHBOARD
    );


  if (!dashboard) {

    dashboard =
      foglio.insertSheet(
        SCHEDA_DASHBOARD
      );

  }


  dashboard.clear();


  var dati =
    getGestionaleDataBase_();


  dashboard
    .getRange(
      'A1:F1'
    )
    .merge();


  dashboard
    .getRange(
      'A1'
    )
    .setValue(
      '🎭 ARTYOU ROMA – PRENOTAZIONI'
    )
    .setFontWeight('bold')
    .setFontSize(20)
    .setBackground('#13181D')
    .setFontColor('#FFFFFF');


  dashboard.getRange(
    'A3:B8'
  ).setValues([

    [
      'EVENTI',
      dati.kpi.eventi
    ],

    [
      'EVENTI APERTI',
      dati.kpi.aperti
    ],

    [
      'POSTI TOTALI',
      dati.kpi.postiTotali
    ],

    [
      'POSTI PRENOTATI',
      dati.kpi.postiPrenotati
    ],

    [
      'POSTI LIBERI',
      dati.kpi.postiLiberi
    ],

    [
      'SOLD OUT',
      dati.kpi.soldout
    ]

  ]);


  dashboard.getRange(
    'D3:E8'
  ).setValues([

    [
      'PRENOTAZIONI',
      dati.kpi.prenotazioni
    ],

    [
      'CONFERMATE',
      dati.kpi.confermate
    ],

    [
      'PRESENTI',
      dati.kpi.presenti
    ],

    [
      'ASSENTI',
      dati.kpi.assenti
    ],

    [
      'ANNULLATE',
      dati.kpi.annullate
    ],

    [
      'ATTIVE',
      dati.kpi.attive
    ]

  ]);


  dashboard
    .getRange(
      'A12'
    )
    .setValue(
      'Ultimo aggiornamento'
    );


  dashboard
    .getRange(
      'B12'
    )
    .setValue(
      new Date()
    )
    .setNumberFormat(
      'dd/MM/yyyy HH:mm'
    );

}



// ============================================================
// DATI GESTIONALE
// ============================================================

function getGestionaleDataBase_() {

  var eventi = [];
  var prenotazioni = [];

  // ==========================================================
  // EVENTI
  // LETTURA SOLA: nessuna scrittura durante l'apertura
  // ==========================================================

  var capienza = schedaCapienza_();
  var ultimaEvento = capienza.getLastRow();

  if (ultimaEvento >= 2) {

    var righeEventi =
      capienza
        .getRange(2, 1, ultimaEvento - 1, 14)
        .getValues();

    var adesso = new Date();

    righeEventi.forEach(function(v) {

      var slug = normalizzaSlug_(v[0]);

      if (!slug) {
        return;
      }

      var calc = calcolaStatoEvento_(
        v[2],
        v[3],
        v[9],
        v[10],
        v[12],
        adesso
      );

      eventi.push({
        slug: String(v[0] || ''),
        descrizione: String(v[1] || ''),
        capienza: Number(v[2]) || 0,
        prenotati: Number(v[3]) || 0,
        liberi: calc.liberi,
        tipo: String(v[5] || ''),
        titolo: String(v[6] || v[1] || ''),
        data: formattaDataPerTesto_(v[7]),
        dataInput: formattaDataInputGestionale_(v[7]),
        ora: formattaOraPerTesto_(v[8]),
        oraInput: formattaOraInputGestionale_(v[8]),
        aperturaInput: formattaDataOraInputGestionale_(v[9]),
        chiusuraInput: formattaDataOraInputGestionale_(v[10]),
        stato: calc.stato,
        forzaChiusura: String(v[12] || ''),
        note: String(v[13] || ''),
        saggi: leggiSaggiEventoDaNote_(v[13])
      });

    });

  }

  // ==========================================================
  // PRENOTAZIONI
  // KPI: legge solo Codice + Stato
  // TABELLA: legge per intero soltanto le ultime 500 righe
  // ==========================================================

  var ps = schedaPrenotazioni_();
  var ultimaPrenotazione = ps.getLastRow();

  var totalePrenotazioni = 0;
  var confermate = 0;
  var presenti = 0;
  var assenti = 0;
  var annullate = 0;

  if (ultimaPrenotazione >= 2) {

    var numeroRighe = ultimaPrenotazione - 1;

    var codici =
      ps.getRange(2, 1, numeroRighe, 1).getValues();

    var stati =
      ps.getRange(2, 13, numeroRighe, 1).getValues();

    for (var i = 0; i < numeroRighe; i++) {

      if (!codici[i][0]) {
        continue;
      }

      totalePrenotazioni++;

      var stato =
        String(stati[i][0] || '')
          .trim()
          .toUpperCase();

      if (stato === 'CONFERMATA') {
        confermate++;
      } else if (stato === 'PRESENTE') {
        presenti++;
      } else if (stato === 'ASSENTE') {
        assenti++;
      } else if (stato === 'ANNULLATA') {
        annullate++;
      }

    }

    var quante = Math.min(500, numeroRighe);
    var rigaInizio = ultimaPrenotazione - quante + 1;

    var righeRecenti =
      ps.getRange(
        rigaInizio,
        1,
        quante,
        17
      ).getValues();

    for (var j = righeRecenti.length - 1; j >= 0; j--) {

      var r = righeRecenti[j];

      if (!r[0]) {
        continue;
      }

      prenotazioni.push({
        codice: String(r[0] || ''),
        dataPrenotazione: formattaDataOraGestionale_(r[1]),
        tipo: String(r[2] || ''),
        evento: String(r[3] || ''),
        titolo: String(r[4] || ''),
        dataEvento: formattaDataPerTesto_(r[5]),
        oraEvento: formattaOraPerTesto_(r[6]),
        nome: String(r[7] || ''),
        cognome: String(r[8] || ''),
        telefono: String(r[9] || ''),
        email: String(r[10] || ''),
        posti: Number(r[11]) || 1,
        stato: String(r[12] || ''),
        checkin: formattaDataOraGestionale_(r[13]),
        aggiornamento: formattaDataOraGestionale_(r[14]),
        modulo: String(r[15] || ''),
        note: String(r[16] || '')
      });

    }

  }

  var eventiAperti = 0;
  var soldout = 0;
  var postiTotali = 0;
  var postiPrenotati = 0;
  var postiLiberi = 0;

  eventi.forEach(function(e) {

    if (
      e.stato === 'APERTO' ||
      e.stato === 'ULTIMI POSTI'
    ) {
      eventiAperti++;
    }

    if (e.stato === 'ESAURITO') {
      soldout++;
    }

    postiTotali += Number(e.capienza) || 0;
    postiPrenotati += Number(e.prenotati) || 0;
    postiLiberi += Number(e.liberi) || 0;

  });

  return {

    eventi: eventi,

    prenotazioni: prenotazioni,

    kpi: {
      eventi: eventi.length,
      aperti: eventiAperti,
      soldout: soldout,
      postiTotali: postiTotali,
      postiPrenotati: postiPrenotati,
      postiLiberi: postiLiberi,
      prenotazioni: totalePrenotazioni,
      confermate: confermate,
      presenti: presenti,
      assenti: assenti,
      annullate: annullate,
      attive: confermate + presenti + assenti
    }

  };

}



// ============================================================
// APRI GESTIONALE
// ============================================================

function apriGestionale() {


  var html =
    HtmlService
      .createHtmlOutputFromFile(
        'Gestionale'
      )
      .setWidth(1180)
      .setHeight(760);


  SpreadsheetApp
    .getUi()
    .showModalDialog(
      html,
      '🎭 Gestionale Artyou'
    );

}



// ============================================================
// SCANNER DA COMPUTER
// ============================================================

function apriScannerDaComputer() {


  var html =
    HtmlService
      .createHtmlOutputFromFile(
        'Scanner'
      )
      .setWidth(500)
      .setHeight(760);


  SpreadsheetApp
    .getUi()
    .showModalDialog(
      html,
      '📷 Scanner QR Artyou'
    );

}



// ============================================================
// RESTITUISCE DATI GESTIONALE
// ============================================================

function getGestionaleData() {


  var dati =
    getGestionaleDataBase_();


  return {

    eventi:
      dati.eventi,

    prenotazioni:
      dati.prenotazioni.slice(
        0,
        500
      ),

    kpi:
      dati.kpi,

    aggiornato:
      Utilities.formatDate(

        new Date(),

        'Europe/Rome',

        'dd/MM/yyyy HH:mm'

      )

  };

}



// ============================================================
// CREA EVENTO
// ============================================================

function creaEventoGestionale(
  dati
) {


  if (!dati) {

    throw new Error(
      'Dati evento mancanti.'
    );

  }


  var titolo =
    String(
      dati.titolo ||
      ''
    ).trim();


  if (!titolo) {

    throw new Error(
      'Inserisci il titolo.'
    );

  }


  var capienza =
    parseInt(
      dati.capienza,
      10
    );


  if (
    !Number.isFinite(
      capienza
    ) ||
    capienza < 1
  ) {

    throw new Error(
      'Capienza non valida.'
    );

  }


  var slug =
    normalizzaSlug_(
      dati.slug ||
      slugificaGestionale_(
        titolo
      )
    );


  var s =
    schedaCapienza_();


  if (
    trovaRigaCapienza_(
      s,
      slug
    ) >= 0
  ) {

    throw new Error(
      'Esiste già un evento con questo slug.'
    );

  }


  s.appendRow([

    slug,

    dati.descrizione ||
    titolo,

    capienza,

    0,

    capienza,

    dati.tipo ||
    'Spettacolo',

    titolo,

    parseDataGestionale_(
      dati.data
    ) || '',

    parseOraGestionale_(
      dati.ora
    ) || '',

    parseDataOraGestionale_(
      dati.apertura
    ) || '',

    parseDataOraGestionale_(
      dati.chiusura
    ) || '',

    '',

    'NO',

    dati.note || ''

  ]);


  aggiornaRigaCapienza_(
    s,
    s.getLastRow()
  );


  aggiornaDashboard_();


  return {
    ok: true
  };

}



// ============================================================
// MODIFICA EVENTO DAL GESTIONALE
// ============================================================

function modificaEventoGestionale(slugOriginale, dati) {

  if (!dati) {
    throw new Error('Dati evento mancanti.');
  }

  var slug = normalizzaSlug_(slugOriginale || dati.slug);

  if (!slug) {
    throw new Error('Slug evento mancante.');
  }

  var titolo = String(dati.titolo || '').trim();

  if (!titolo) {
    throw new Error('Inserisci il titolo.');
  }

  var capienza = parseInt(dati.capienza, 10);

  if (!Number.isFinite(capienza) || capienza < 1) {
    throw new Error('Capienza non valida.');
  }

  var s = schedaCapienza_();
  var riga = trovaRigaCapienza_(s, slug);

  if (riga < 0) {
    throw new Error('Evento non trovato.');
  }

  // Legge la riga una sola volta.
  var v = s.getRange(riga, 1, 1, 14).getValues()[0];
  var prenotati = Number(v[3]) || 0;

  if (capienza < prenotati) {
    throw new Error(
      'La capienza non può essere inferiore ai posti già prenotati (' +
      prenotati + ').'
    );
  }

  // Aggiorna i campi editabili in memoria.
  v[1] = dati.descrizione || titolo;
  v[2] = capienza;
  v[5] = dati.tipo || 'Spettacolo';
  v[6] = titolo;
  v[7] = parseDataGestionale_(dati.data) || '';
  v[8] = parseOraGestionale_(dati.ora) || '';
  v[9] = parseDataOraGestionale_(dati.apertura) || '';
  v[10] = parseDataOraGestionale_(dati.chiusura) || '';
  v[13] = dati.note || '';

  // Ricalcola posti liberi e stato senza altre letture dal foglio.
  var liberi = Math.max(0, capienza - prenotati);
  v[4] = liberi;

  var apertura = valoreData_(v[9]);
  var chiusura = valoreData_(v[10]);
  var forzaChiusura = String(v[12] || '').trim().toUpperCase();
  var adesso = new Date();
  var stato;

  if (forzaChiusura === 'SI' || forzaChiusura === 'SÌ') {
    stato = 'CHIUSO';
  } else if (apertura && adesso < apertura) {
    stato = 'NON ANCORA APERTO';
  } else if (chiusura && adesso > chiusura) {
    stato = 'CHIUSO';
  } else if (liberi <= 0) {
    stato = 'ESAURITO';
  } else if (liberi <= SOGLIA_ULTIMI_POSTI) {
    stato = 'ULTIMI POSTI';
  } else {
    stato = 'APERTO';
  }

  v[11] = stato;

  // Una sola scrittura della riga.
  s.getRange(riga, 1, 1, 14).setValues([v]);

  // Solo formattazione della cella stato; niente scansione dell'intero database.
  coloraStato_(s, riga, stato);

  // IMPORTANTE:
  // non richiama aggiornaDashboard_(), perché quella funzione legge nuovamente
  // tutti gli eventi e tutte le prenotazioni. Il gestionale aggiornerà localmente
  // l'evento appena modificato.
  return {
    ok: true,
    slug: slug,
    evento: datiEventoDaRiga_(s, riga)
  };
}



// ============================================================
// ELIMINA EVENTO DAL GESTIONALE
// ============================================================

function eliminaEventoGestionale(slug) {

  slug = normalizzaSlug_(slug);

  if (!slug) {
    throw new Error('Slug evento mancante.');
  }

  var capienza = schedaCapienza_();
  var rigaEvento = trovaRigaCapienza_(capienza, slug);

  if (rigaEvento < 0) {
    throw new Error('Evento non trovato.');
  }

  // Sicurezza: non elimina eventi che hanno prenotazioni collegate,
  // anche se annullate, così non perdiamo lo storico.
  var prenotazioni = schedaPrenotazioni_();
  var ultima = prenotazioni.getLastRow();

  if (ultima >= 2) {
    var valori = prenotazioni
      .getRange(2, 1, ultima - 1, 17)
      .getValues();

    var colEvento = 3; // indice zero-based: colonna D = Evento

    for (var i = 0; i < valori.length; i++) {
      var slugPrenotazione = normalizzaSlug_(valori[i][colEvento]);

      if (slugPrenotazione === slug) {
        throw new Error(
          'Non puoi eliminare questo evento perché esistono prenotazioni collegate. ' +
          'Puoi chiuderlo oppure modificarlo, mantenendo lo storico.'
        );
      }
    }
  }

  capienza.deleteRow(rigaEvento);
  aggiornaDashboard_();

  return {
    ok: true,
    slug: slug
  };
}


// ============================================================
// CHIUDI / RIAPRI EVENTO
// ============================================================

function impostaChiusuraEventoGestionale(
  slug,
  chiudi
) {


  var s =
    schedaCapienza_();


  var riga =
    trovaRigaCapienza_(

      s,

      normalizzaSlug_(
        slug
      )

    );


  if (
    riga < 0
  ) {

    throw new Error(
      'Evento non trovato.'
    );

  }


  s.getRange(
    riga,
    13
  ).setValue(
    chiudi
      ? 'SI'
      : 'NO'
  );


  aggiornaRigaCapienza_(
    s,
    riga
  );


  aggiornaDashboard_();


  return {
    ok: true
  };

}



// ============================================================
// AZIONE PRENOTAZIONE GESTIONALE
// ============================================================

function azionePrenotazioneGestionale(
  codice,
  azione
) {


  codice =
    String(
      codice || ''
    )
      .trim()
      .toUpperCase();


  azione =
    String(
      azione || ''
    )
      .trim()
      .toUpperCase();


  var consentite = [

    'PRESENTE',
    'ASSENTE',
    'CONFERMATA',
    'ANNULLATA'

  ];


  if (
    consentite.indexOf(
      azione
    ) === -1
  ) {

    throw new Error(
      'Azione non valida.'
    );

  }


  var lock =
    LockService
      .getScriptLock();


  try {


    lock.waitLock(
      20000
    );


    var s =
      schedaPrenotazioni_();


    var riga =
      trovaRigaPrenotazione_(
        s,
        codice
      );


    if (
      riga < 0
    ) {

      throw new Error(
        'Prenotazione non trovata.'
      );

    }


    var statoAttuale =
      String(
        s.getRange(
          riga,
          13
        ).getValue()
      )
        .trim()
        .toUpperCase();


    if (
      statoAttuale ===
      'ANNULLATA' &&
      azione !==
      'ANNULLATA'
    ) {

      throw new Error(
        'Prenotazione annullata.'
      );

    }



    if (
      azione ===
      'ANNULLATA' &&
      statoAttuale !==
      'ANNULLATA'
    ) {


      var evento =
        String(
          s.getRange(
            riga,
            4
          ).getValue() ||
          ''
        );


      var posti =
        Number(
          s.getRange(
            riga,
            12
          ).getValue()
        ) || 1;


      var notePrenotazione =
        String(
          s.getRange(
            riga,
            17
          ).getValue() ||
          ''
        );


      var risorsePrenotazione =
        leggiRisorseDaNote_(
          notePrenotazione
        );


      if (
        risorsePrenotazione.length
      ) {

        liberaRisorse_(
          risorsePrenotazione,
          posti
        );

      } else if (evento) {

        // Compatibilità con tutte le prenotazioni esistenti.
        liberaPosti_(
          evento,
          posti
        );

      }

    }



    var adesso =
      new Date();


    s.getRange(
      riga,
      13
    ).setValue(
      azione
    );


    if (
      azione ===
      'PRESENTE'
    ) {

      s.getRange(
        riga,
        14
      )
        .setValue(
          adesso
        )
        .setNumberFormat(
          'dd/MM/yyyy HH:mm'
        );

    }


    s.getRange(
      riga,
      15
    )
      .setValue(
        adesso
      )
      .setNumberFormat(
        'dd/MM/yyyy HH:mm'
      );


    coloraStatoPrenotazione_(
      s,
      riga,
      azione
    );


    aggiornaDashboard_();


    return {
      ok: true
    };


  } finally {


    try {

      lock.releaseLock();

    } catch (x) {}

  }

}



// ============================================================
// SCANNER INTERNO - CERCA PRENOTAZIONE
// ============================================================

function cercaPrenotazioneQrGestionale(
  codice
) {


  codice =
    normalizzaCodiceScanner_(
      codice
    );


  if (!codice) {

    return {

      ok: false,

      trovato: false

    };

  }


  var info =
    cercaPrenotazioneScanner_(
      codice
    );


  if (!info) {

    return {

      ok: false,

      trovato: false,

      codice:
        codice

    };

  }


  return Object.assign(
    {
      ok: true,
      trovato: true
    },
    info
  );

}



// ============================================================
// SCANNER INTERNO - CHECK-IN
// ============================================================

function checkinQrGestionale(
  codice
) {


  var lock =
    LockService.getScriptLock();


  try {

    lock.waitLock(
      20000
    );


    codice =
      normalizzaCodiceScanner_(
        codice
      );


    if (!codice) {

      return {

        ok: false,

        errore:
          'codice_non_valido'

      };

    }


    return checkinScannerDiretto_(
      codice
    );


  } finally {

    try {

      lock.releaseLock();

    } catch (x) {}

  }

}



// ============================================================
// API SCANNER VERCEL
// ============================================================

function gestisciScannerApi_(dati) {


  var secretRicevuto =
    String(
      dati.scannerSecret || ''
    );


  if (
    !SCANNER_SECRET ||
    !secretRicevuto ||
    secretRicevuto !== SCANNER_SECRET
  ) {

    return risposta({

      ok: false,

      errore:
        'scanner_non_autorizzato'

    });

  }


  var azione =
    String(
      dati.action || ''
    )
      .trim()
      .toLowerCase();



  // ==========================================================
  // STATISTICHE SCANNER
  // ==========================================================

  if (
    azione ===
    'scanner_stats'
  ) {

    return risposta({

      ok: true,

      stats:
        statisticheScanner_(
          dati.evento || ''
        )

    });

  }



  var codice =
    normalizzaCodiceScanner_(
      dati.codice
    );


  if (!codice) {

    return risposta({

      ok: false,

      errore:
        'codice_non_valido'

    });

  }



  // ==========================================================
  // LOOKUP
  // ==========================================================

  if (
    azione ===
    'scanner_lookup'
  ) {


    var info =
      cercaPrenotazioneScanner_(
        codice
      );


    if (!info) {

      return risposta({

        ok: true,

        trovato: false

      });

    }


    return risposta({

      ok: true,

      trovato: true,

      prenotazione:
        info

    });

  }



  // ==========================================================
  // CHECK-IN
  // ==========================================================

  if (
    azione ===
    'scanner_checkin'
  ) {

    var risultato =
      checkinScannerDiretto_(
        codice
      );


    return risposta(
      risultato
    );

  }



  return risposta({

    ok: false,

    errore:
      'azione_scanner_non_valida'

  });

}



// ============================================================
// STATISTICHE SCANNER
// ============================================================

function statisticheScanner_(
  eventoRichiesto
) {


  var evento =
    normalizzaSlug_(
      eventoRichiesto
    );


  var capienzaSheet =
    schedaCapienza_();


  var prenotazioniSheet =
    schedaPrenotazioni_();


  var capienza = 0;

  var titolo = '';

  var presenti = 0;


  // Se non viene specificato un evento,
  // usa il primo evento aperto.
  if (!evento) {


    for (
      var r = 2;
      r <= capienzaSheet.getLastRow();
      r++
    ) {


      aggiornaRigaCapienza_(
        capienzaSheet,
        r
      );


      var statoEvento =
        String(
          capienzaSheet
            .getRange(
              r,
              12
            )
            .getValue() ||
          ''
        )
          .trim()
          .toUpperCase();


      if (
        statoEvento === 'APERTO' ||
        statoEvento === 'ULTIMI POSTI'
      ) {

        evento =
          normalizzaSlug_(
            capienzaSheet
              .getRange(
                r,
                1
              )
              .getValue()
          );


        break;

      }

    }

  }



  // ==========================================================
  // DATI EVENTO
  // ==========================================================

  var rigaEvento =
    trovaRigaCapienza_(
      capienzaSheet,
      evento
    );


  if (
    rigaEvento >= 0
  ) {


    capienza =
      Number(
        capienzaSheet
          .getRange(
            rigaEvento,
            3
          )
          .getValue()
      ) || 0;


    titolo =
      String(
        capienzaSheet
          .getRange(
            rigaEvento,
            7
          )
          .getValue() ||

        capienzaSheet
          .getRange(
            rigaEvento,
            2
          )
          .getValue() ||

        evento
      );

  }



  // ==========================================================
  // CONTA POSTI PRESENTI
  // ==========================================================

  if (
    prenotazioniSheet.getLastRow() >= 2
  ) {


    var righe =
      prenotazioniSheet
        .getRange(
          2,
          1,
          prenotazioniSheet.getLastRow() - 1,
          17
        )
        .getValues();


    righe.forEach(
      function(riga) {


        var eventoPrenotazione =
          normalizzaSlug_(
            riga[3]
          );


        var statoPrenotazione =
          String(
            riga[12] || ''
          )
            .trim()
            .toUpperCase();


        if (
          eventoPrenotazione === evento &&
          statoPrenotazione === 'PRESENTE'
        ) {


          presenti +=
            Number(
              riga[11]
            ) || 1;

        }

      }
    );

  }



  return {

    evento:
      evento,

    titolo:
      titolo || evento,

    presenti:
      presenti,

    capienza:
      capienza

  };

}



// ============================================================
// NORMALIZZA CODICE
// ============================================================

function normalizzaCodiceScanner_(
  valore
) {


  var testo =
    String(
      valore || ''
    )
      .trim()
      .toUpperCase();


  var match =
    testo.match(
      /ART-\d{8}-[A-Z0-9]+/
    );


  if (!match) {

    return '';

  }


  return match[0];

}



// ============================================================
// CERCA PRENOTAZIONE SCANNER
// ============================================================

function cercaPrenotazioneScanner_(
  codice
) {


  var s =
    schedaPrenotazioni_();


  var riga =
    trovaRigaPrenotazione_(
      s,
      codice
    );


  if (
    riga < 0
  ) {

    return null;

  }


  var valori =
    s.getRange(
      riga,
      1,
      1,
      17
    )
    .getValues()[0];


  return prenotazioneScannerDaRiga_(
    valori
  );

}



// ============================================================
// DATI SCANNER
// ============================================================

function prenotazioneScannerDaRiga_(
  r
) {


  var stato =
    String(
      r[12] || ''
    )
      .trim()
      .toUpperCase();


  return {

    codice:
      String(
        r[0] || ''
      ),

    dataPrenotazione:
      formattaDataOraGestionale_(
        r[1]
      ),

    tipo:
      String(
        r[2] || ''
      ),

    evento:
      String(
        r[3] || ''
      ),

    titolo:
      String(
        r[4] || ''
      ),

    dataEvento:
      formattaDataPerTesto_(
        r[5]
      ),

    oraEvento:
      formattaOraPerTesto_(
        r[6]
      ),

    nome:
      String(
        r[7] || ''
      ),

    cognome:
      String(
        r[8] || ''
      ),

    telefono:
      String(
        r[9] || ''
      ),

    email:
      String(
        r[10] || ''
      ),

    posti:
      Number(
        r[11]
      ) || 1,

    stato:
      stato,

    checkin:
      formattaDataOraGestionale_(
        r[13]
      ),

    annullata:
      stato ===
      'ANNULLATA',

    giaEntrato:
      stato ===
      'PRESENTE'

  };

}



// ============================================================
// CHECK-IN SCANNER
// ============================================================

function checkinScannerDiretto_(
  codice
) {


  var s =
    schedaPrenotazioni_();


  var riga =
    trovaRigaPrenotazione_(
      s,
      codice
    );


  if (
    riga < 0
  ) {

    return {

      ok: false,

      errore:
        'prenotazione_non_trovata'

    };

  }


  var valori =
    s.getRange(
      riga,
      1,
      1,
      17
    )
    .getValues()[0];


  var stato =
    String(
      valori[12] || ''
    )
      .trim()
      .toUpperCase();



  // Annullata
  if (
    stato ===
    'ANNULLATA'
  ) {

    return {

      ok: false,

      errore:
        'prenotazione_annullata',

      prenotazione:
        prenotazioneScannerDaRiga_(
          valori
        )

    };

  }



  // Già presente
  if (
    stato ===
    'PRESENTE'
  ) {

    return {

      ok: false,

      errore:
        'gia_presente',

      prenotazione:
        prenotazioneScannerDaRiga_(
          valori
        )

    };

  }



  var adesso =
    new Date();



  // Stato
  s.getRange(
    riga,
    13
  ).setValue(
    'PRESENTE'
  );



  // Check-in
  s.getRange(
    riga,
    14
  )
    .setValue(
      adesso
    )
    .setNumberFormat(
      'dd/MM/yyyy HH:mm'
    );



  // Aggiornamento
  s.getRange(
    riga,
    15
  )
    .setValue(
      adesso
    )
    .setNumberFormat(
      'dd/MM/yyyy HH:mm'
    );



  coloraStatoPrenotazione_(
    s,
    riga,
    'PRESENTE'
  );



  aggiornaDashboard_();



  var aggiornata =
    s.getRange(
      riga,
      1,
      1,
      17
    )
    .getValues()[0];


  return {

    ok: true,

    prenotazione:
      prenotazioneScannerDaRiga_(
        aggiornata
      )

  };

}



// ============================================================
// EMAIL ARTYOU
// ============================================================

function inviaEmailArtyou(
  modulo,
  dati,
  adesso
) {


  var oggetto =
    '[Sito] ' +
    String(dati.Corso || dati.Titolo || modulo).replace(/[\r\n]+/g, ' ').trim() +
    ' – ' +
    dati.Nome +
    ' ' +
    dati.Cognome;


  MailApp.sendEmail({

    to:
      EMAIL_ARTYOU,

    subject:
      oggetto,

    body:
      'Nuova prenotazione dal sito Artyou Roma.',

    htmlBody:
      '<h2>Nuova prenotazione</h2>' +
      tabellaHtml(dati),

    replyTo:
      dati.Email,

    name:
      'Sito Artyou'

  });

}



// ============================================================
// EMAIL CLIENTE CON QR
// ============================================================

function inviaEmailConferma(
  modulo,
  dati
) {


  var codice =
    String(
      dati['Codice prenotazione'] ||
      ''
    );


  var nome =
    String(
      dati.Nome ||
      ''
    );


  var titolo =
    String(
      dati.Titolo ||
      dati.Corso ||
      dati.Evento ||
      modulo ||
      ''
    );


  var dataEvento =
    String(
      dati['Data evento'] ||
      ''
    );


  var oraEvento =
    String(
      dati['Ora evento'] ||
      ''
    );


  var posti =
    Number(
      dati.Posti
    ) || 1;


  var pagamento =
    String(
      dati.Pagamento ||
      ''
    );


  var importo =
    String(
      dati.Importo ||
      ''
    );


  var immaginiInline =
    {};



  // Logo
  try {


    immaginiInline.logoArtyou =
      UrlFetchApp
        .fetch(
          'https://artyoubeta2691001.vercel.app/img/logo-orizzontale-bianco.png'
        )
        .getBlob();


  } catch (e) {

    console.error(e);

  }



  // QR
  if (codice) {


    try {


      immaginiInline.qrPrenotazione =
        UrlFetchApp
          .fetch(

            'https://quickchart.io/qr' +

            '?size=300' +

            '&margin=2' +

            '&text=' +

            encodeURIComponent(
              codice
            )

          )
          .getBlob();


    } catch (e) {

      console.error(e);

    }

  }



  var logo =

    immaginiInline.logoArtyou

      ?

      '<img src="cid:logoArtyou" ' +
      'style="display:block;width:210px;max-width:100%;margin:auto;">'

      :

      '<div style="color:white;font-size:25px;font-weight:bold;text-align:center;">🎭 ARTYOU ROMA</div>';



  var qr = '';


  if (
    codice &&
    immaginiInline.qrPrenotazione
  ) {


    qr =

      '<div style="' +
      'background:#F6F3EC;' +
      'border-radius:16px;' +
      'padding:24px;' +
      'margin-top:20px;' +
      'text-align:center;' +
      '">' +

      '<div style="' +
      'font-size:12px;' +
      'font-weight:bold;' +
      'letter-spacing:1px;' +
      'margin-bottom:12px;' +
      '">' +
      'IL TUO BIGLIETTO' +
      '</div>' +

      '<img src="cid:qrPrenotazione" ' +
      'width="220" height="220" ' +
      'style="display:block;margin:0 auto 12px;">' +

      '<div style="' +
      'font-size:11px;' +
      'color:#777;' +
      '">' +
      'CODICE PRENOTAZIONE' +
      '</div>' +

      '<div style="' +
      'font-size:20px;' +
      'font-weight:bold;' +
      'margin-top:5px;' +
      '">' +

      esc(codice) +

      '</div>' +

      '<div style="' +
      'font-size:13px;' +
      'color:#666;' +
      'margin-top:14px;' +
      '">' +
      'Mostra questo QR code all’ingresso.' +
      '</div>' +

      '</div>';

  }



  var pagamentoHtml =
    '';


  if (
    pagamento ||
    importo
  ) {


    pagamentoHtml =

      '<tr>' +

      '<td style="padding:9px 0;border-bottom:1px solid #ddd;color:#666;">Pagamento</td>' +

      '<td style="padding:9px 0;border-bottom:1px solid #ddd;font-weight:bold;">' +

      esc(pagamento) +

      (
        importo
          ? ' · ' +
            esc(importo) +
            ' €'
          : ''
      ) +

      '</td>' +

      '</tr>';

  }



  var html =

    '<div style="' +
    'background:#EEECE6;' +
    'font-family:Arial,sans-serif;' +
    'padding:20px;' +
    '">' +


    '<div style="' +
    'max-width:620px;' +
    'margin:auto;' +
    '">' +


    '<div style="' +
    'background:#13181D;' +
    'padding:25px;' +
    'border-radius:18px 18px 0 0;' +
    '">' +

    logo +

    '</div>' +


    '<div style="' +
    'background:#fff;' +
    'padding:30px;' +
    'border-radius:0 0 18px 18px;' +
    '">' +


    '<div style="' +
    'font-size:12px;' +
    'font-weight:bold;' +
    'letter-spacing:1px;' +
    'color:#F09000;' +
    '">' +

    (codice ? 'PRENOTAZIONE RICEVUTA' : 'RICHIESTA DI ISCRIZIONE RICEVUTA') +

    '</div>' +


    '<h1 style="' +
    'margin:8px 0 20px;' +
    'font-size:28px;' +
    '">' +

    'Ciao ' +
    esc(nome) +
    '!' +

    '</h1>' +


    '<p style="' +
    'font-size:16px;' +
    'line-height:1.5;' +
    '">' +

    (codice ? 'Abbiamo ricevuto la tua prenotazione. ' : 'Abbiamo ricevuto la tua richiesta di iscrizione. La segreteria ti contatterà per confermare posto, sede e quota. ') +
    'Qui sotto trovi tutti i dettagli.' +

    '</p>' +


    '<div style="' +
    'background:#F6F3EC;' +
    'padding:18px;' +
    'border-radius:14px;' +
    'margin-top:20px;' +
    '">' +


    '<div style="' +
    'font-size:20px;' +
    'font-weight:bold;' +
    'margin-bottom:10px;' +
    '">' +

    esc(titolo) +

    '</div>' +


    '<table style="' +
    'width:100%;' +
    'border-collapse:collapse;' +
    'font-size:14px;' +
    '">' +


    '<tr>' +

    '<td style="padding:9px 0;border-bottom:1px solid #ddd;color:#666;">Data</td>' +

    '<td style="padding:9px 0;border-bottom:1px solid #ddd;font-weight:bold;">' +

    esc(dataEvento) +

    '</td>' +

    '</tr>' +


    '<tr>' +

    '<td style="padding:9px 0;border-bottom:1px solid #ddd;color:#666;">Ora</td>' +

    '<td style="padding:9px 0;border-bottom:1px solid #ddd;font-weight:bold;">' +

    esc(oraEvento) +

    '</td>' +

    '</tr>' +


    '<tr>' +

    '<td style="padding:9px 0;border-bottom:1px solid #ddd;color:#666;">Posti</td>' +

    '<td style="padding:9px 0;border-bottom:1px solid #ddd;font-weight:bold;">' +

    posti +

    '</td>' +

    '</tr>' +


    pagamentoHtml +


    '</table>' +


    '</div>' +


    qr +


    '<p style="' +
    'font-size:14px;' +
    'line-height:1.5;' +
    'margin-top:22px;' +
    '">' +

    'Per qualsiasi domanda puoi rispondere direttamente a questa email oppure scriverci su WhatsApp al ' +

    '<strong>' +

    esc(WHATSAPP) +

    '</strong>.' +

    '</p>' +


    '<p style="' +
    'font-size:14px;' +
    'margin-top:20px;' +
    '">' +

    'A presto,<br>' +

    '<strong>Artyou Roma</strong>' +

    '</p>' +


    '</div>' +

    '</div>' +

    '</div>';



  var options = {

    to:
      dati.Email,

    subject:
      (codice ? 'Artyou Roma – prenotazione ' + codice : 'Artyou Roma – richiesta di iscrizione ' + String(dati.Corso || modulo)),

    body:
      (codice ? 'Prenotazione ricevuta. Codice: ' + codice : 'Richiesta di iscrizione ricevuta: ' + String(dati.Corso || modulo) + '. La segreteria ti contatterà per confermare posto, sede e quota.'),

    htmlBody:
      html,

    name:
      NOME_MITTENTE,

    replyTo:
      EMAIL_ARTYOU

  };


  if (
    Object.keys(
      immaginiInline
    ).length
  ) {

    options.inlineImages =
      immaginiInline;

  }


  MailApp.sendEmail(
    options
  );

}



// ============================================================
// TABELLA EMAIL
// ============================================================

function tabellaHtml(dati) {


  return '<table>' +

    Object.keys(dati)
      .map(
        function(k) {

          return (

            '<tr>' +

            '<td style="padding:5px 12px 5px 0;">' +

            esc(k) +

            '</td>' +

            '<td style="padding:5px;font-weight:bold;">' +

            esc(dati[k]) +

            '</td>' +

            '</tr>'

          );

        }
      )
      .join('') +

    '</table>';

}



// ============================================================
// ESCAPE HTML
// ============================================================

function esc(v) {


  return String(
    v === undefined ||
    v === null
      ? ''
      : v
  )
    .replace(
      /&/g,
      '&amp;'
    )
    .replace(
      /</g,
      '&lt;'
    )
    .replace(
      />/g,
      '&gt;'
    )
    .replace(
      /"/g,
      '&quot;'
    )
    .replace(
      /'/g,
      '&#39;'
    );

}



// ============================================================
// DATE
// ============================================================

function valoreData_(v) {


  if (!v) {

    return null;

  }


  if (
    v instanceof Date
  ) {

    return v;

  }


  var d =
    new Date(v);


  return isNaN(
    d.getTime()
  )
    ? null
    : d;

}



function formattaDataPerTesto_(v) {


  if (!v) {

    return '';

  }


  if (
    v instanceof Date
  ) {

    return Utilities.formatDate(

      v,

      'Europe/Rome',

      'dd/MM/yyyy'

    );

  }


  return String(v);

}



function formattaOraPerTesto_(v) {


  if (!v) {

    return '';

  }


  if (
    v instanceof Date
  ) {

    return Utilities.formatDate(

      v,

      'Europe/Rome',

      'HH:mm'

    );

  }


  return String(v);

}



function formattaDataOraGestionale_(v) {


  if (!v) {

    return '';

  }


  if (
    v instanceof Date
  ) {

    return Utilities.formatDate(

      v,

      'Europe/Rome',

      'dd/MM/yyyy HH:mm'

    );

  }


  return String(v);

}



function formattaDataInputGestionale_(v) {
  if (!v) return '';
  if (v instanceof Date) {
    return Utilities.formatDate(v, 'Europe/Rome', 'yyyy-MM-dd');
  }
  var s = String(v).trim();
  var m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return m[3] + '-' + m[2] + '-' + m[1];
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}

function formattaOraInputGestionale_(v) {
  if (!v) return '';
  if (v instanceof Date) {
    return Utilities.formatDate(v, 'Europe/Rome', 'HH:mm');
  }
  var s = String(v).trim();
  var m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '';
  return ('0' + m[1]).slice(-2) + ':' + m[2];
}

function formattaDataOraInputGestionale_(v) {
  if (!v) return '';
  if (v instanceof Date) {
    return Utilities.formatDate(v, 'Europe/Rome', "yyyy-MM-dd'T'HH:mm");
  }
  var s = String(v).trim();
  var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
  if (iso) return iso[1]+'-'+iso[2]+'-'+iso[3]+'T'+iso[4]+':'+iso[5];
  var ita = s.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/);
  if (ita) return ita[3]+'-'+ita[2]+'-'+ita[1]+'T'+ita[4]+':'+ita[5];
  return '';
}


// ============================================================
// PARSE DATE GESTIONALE
// ============================================================

function parseDataGestionale_(v) {


  if (!v) {

    return null;

  }


  var m =
    String(v)
      .match(
        /^(\d{4})-(\d{2})-(\d{2})$/
      );


  if (!m) {

    return null;

  }


  return new Date(

    Number(m[1]),

    Number(m[2]) - 1,

    Number(m[3])

  );

}



function parseOraGestionale_(v) {


  if (!v) {

    return null;

  }


  var m =
    String(v)
      .match(
        /^(\d{2}):(\d{2})$/
      );


  if (!m) {

    return null;

  }


  return new Date(

    1899,

    11,

    30,

    Number(m[1]),

    Number(m[2])

  );

}



function parseDataOraGestionale_(v) {


  if (!v) {

    return null;

  }


  var m =
    String(v)
      .match(
        /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/
      );


  if (!m) {

    return null;

  }


  return new Date(

    Number(m[1]),

    Number(m[2]) - 1,

    Number(m[3]),

    Number(m[4]),

    Number(m[5])

  );

}



// ============================================================
// SLUG AUTOMATICO
// ============================================================

function slugificaGestionale_(testo) {


  return String(
    testo || ''
  )
    .toLowerCase()
    .normalize('NFD')
    .replace(
      /[\u0300-\u036f]/g,
      ''
    )
    .replace(
      /[^a-z0-9]+/g,
      '-'
    )
    .replace(
      /^-+|-+$/g,
      ''
    );

}



// ============================================================
// JSON RESPONSE
// ============================================================

// ============================================================
// CELLE SICURE (11/10/2026)
// ============================================================
//
// Un testo che inizia con = + - @ viene letto da Google Fogli come
// formula: chi compila il modulo potrebbe far eseguire formule nel
// foglio (per esempio IMPORTXML, che manda dati a un sito esterno).
// L'apostrofo iniziale lo fa restare testo e non si vede nella cella.
// I numeri di telefono (+39 ..., solo cifre e spazi) restano invariati.

function cellaSicura_(v) {

  if (
    v === null ||
    v === undefined
  ) {

    return '';

  }

  if (
    typeof v !== 'string'
  ) {

    return v;

  }

  var t =
    v.replace(/^\s+/, '');

  if (
    /^[=@\t\r]/.test(t) ||
    (
      /^[+\-]/.test(t) &&
      !/^[+\-][\d\s().\/-]*$/.test(t)
    )
  ) {

    return "'" + v;

  }

  return v;

}


// Nuove colonne della scheda modulo: solo nomi brevi e leggibili,
// al massimo 60 colonne. Evita che una richiesta inventata riempia
// il foglio di colonne.

function colonnaAmmessa_(nome, colonneAttuali) {

  return (
    colonneAttuali < 60 &&
    /^[A-Za-zÀ-ÿ0-9 _.()'\/-]{1,60}$/.test(
      String(nome || '')
    )
  );

}



function risposta(obj) {


  return ContentService

    .createTextOutput(
      JSON.stringify(obj)
    )

    .setMimeType(
      ContentService.MimeType.JSON
    );

}



// ============================================================
// INIZIALIZZA SISTEMA
// ============================================================

function inizializzaSistemaPrenotazioni() {


  schedaCapienza_();

  schedaPrenotazioni_();

  aggiornaPannelloCapienza();

  aggiornaDashboard_();


  SpreadsheetApp
    .getUi()
    .alert(
      'Sistema prenotazioni Artyou pronto.'
    );

}



// ============================================================
// AGGIUNGI EVENTO VUOTO
// ============================================================

function aggiungiEventoVuoto() {


  var s =
    schedaCapienza_();


  s.appendRow([

    '',
    '',
    '',
    0,
    0,
    'Spettacolo',
    '',
    '',
    '',
    '',
    '',
    '',
    'NO',
    ''

  ]);

}



// ============================================================
// ON EDIT
// ============================================================

function onEdit(e) {


  if (
    !e ||
    !e.range
  ) {

    return;

  }


  var s =
    e.range.getSheet();


  if (
    s.getName() !==
    SCHEDA_CAPIENZA
  ) {

    return;

  }


  if (
    e.range.getRow() <= 1
  ) {

    return;

  }


  aggiornaRigaCapienza_(

    s,

    e.range.getRow()

  );


  aggiornaDashboard_();

}



// ============================================================
// MENU GOOGLE SHEETS
// ============================================================

function onOpen() {


  SpreadsheetApp
    .getUi()
    .createMenu(
      '🎭 Artyou Prenotazioni'
    )

    .addItem(
      '🖥️ Apri gestionale',
      'apriGestionale'
    )

    .addItem(
      '📷 Apri scanner',
      'apriScannerDaComputer'
    )

    .addSeparator()

    .addItem(
      '🔄 Aggiorna disponibilità',
      'aggiornaPannelloCapienza'
    )

    .addItem(
      '🎟️ Crea Workshop RIF 1',
      'creaWorkshopRIF1'
    )

    .addItem(
      '⚙️ Inizializza sistema',
      'inizializzaSistemaPrenotazioni'
    )

    .addToUi();

}

// ============================================================
// CREA WORKSHOP ROME IMPROV FESTIVAL 1
// ============================================================

function creaWorkshopRIF1() {

  var s =
    schedaCapienza_();


  var slug =
    'rif-2027-workshop-1';


  var rigaEsistente =
    trovaRigaCapienza_(
      s,
      normalizzaSlug_(
        slug
      )
    );


  if (
    rigaEsistente >= 0
  ) {

    SpreadsheetApp
      .getUi()
      .alert(
        'Il Workshop RIF 1 esiste già nel foglio Capienza.'
      );

    return;

  }


  s.appendRow([

    slug,

    'Workshop Rome Improv Festival – dettagli in aggiornamento',

    15,

    0,

    15,

    'Workshop',

    'Rome Improv Festival – Workshop 1',

    '',

    '',

    '',

    '',

    '',

    'NO',

    'Nome docente, titolo e orari da definire'

  ]);


  aggiornaRigaCapienza_(
    s,
    s.getLastRow()
  );


  aggiornaDashboard_();


  SpreadsheetApp
    .getUi()
    .alert(
      'Workshop RIF 1 creato con capienza 15.'
    );

}



// ============================================================
// COPIA DI PRENOTAZIONI DECISE DA MYSQL
// ============================================================
//
// Usata dal sito quando su Vercel ARTYOU_BOOKING_PRIMARY=mysql.
// MySQL ha già controllato i posti: qui NON si ricontrolla la
// capienza e la prenotazione non può essere rifiutata per posti.
// Si fa tutto il resto come una prenotazione normale:
// - riga in Prenotazioni (stesso codice, QR e scanner funzionano)
// - riga nella scheda del modulo e nei Contatti
// - contatore Prenotati della scheda Capienza (anche risorse YEP)
// - Dashboard
// - email ad Artyou e al cliente, con QR
//
// Se il codice è già presente non scrive e non rimanda le email:
// il sito può ripetere l'invio senza creare doppioni.
// Protetta dallo stesso segreto dello scanner Vercel.

function registraPrenotazioneMysql_(
  dati,
  lock
) {

  if (
    !SCANNER_SECRET ||
    String(dati.scannerSecret || '') !==
    SCANNER_SECRET
  ) {

    return risposta({
      ok: false,
      errore: 'non_autorizzato'
    });

  }


  var codice =
    normalizzaCodiceScanner_(
      dati.ID
    );

  if (!codice) {

    return risposta({
      ok: false,
      errore: 'codice_non_valido'
    });

  }


  var schedaPren =
    schedaPrenotazioni_();

  if (
    trovaRigaPrenotazione_(
      schedaPren,
      codice
    ) >= 0
  ) {

    return risposta({
      ok: true,
      codice: codice,
      gia_presente: true
    });

  }


  // Campi tecnici che non devono finire nelle schede.
  [
    'scannerSecret',
    'adminSecret',
    'action',
    'ID',
    'Stato',
    'ScadenzaHold',
    'liberi',
    '_hp'
  ].forEach(
    function(k) {
      delete dati[k];
    }
  );


  var adesso =
    new Date();

  var modulo =
    nomeSchedaSicuro_(
      dati.Modulo ||
      'Prenotazione'
    );

  var posti =
    Math.max(
      1,
      parseInt(
        dati.Posti,
        10
      ) || 1
    );

  dati.Posti =
    posti;

  dati['Codice prenotazione'] =
    codice;


  // Contatori Capienza: evento + eventuali risorse YEP.
  var risorse =
    normalizzaRisorsePrenotazione_(
      dati
    );

  var infoEvento =
    null;

  risorse.forEach(
    function(slug) {

      var info =
        aggiungiPostiSenzaControllo_(
          slug,
          posti
        );

      if (
        info &&
        !infoEvento
      ) {

        infoEvento =
          info;

      }

    }
  );

  if (
    risorse.length
  ) {

    dati.Risorse =
      JSON.stringify(
        risorse
      );

  }


  if (infoEvento) {

    if (!dati.Tipo) {
      dati.Tipo = infoEvento.tipo;
    }

    if (!dati.Titolo) {
      dati.Titolo = infoEvento.titolo;
    }

    if (!dati['Data evento']) {
      dati['Data evento'] = infoEvento.data;
    }

    if (!dati['Ora evento']) {
      dati['Ora evento'] = infoEvento.ora;
    }

  }


  scriviPrenotazione_(
    codice,
    dati,
    modulo,
    adesso,
    infoEvento
  );

  scriviRiga(
    modulo,
    dati,
    adesso
  );

  aggiornaContatti(
    dati,
    modulo,
    adesso
  );

  aggiornaDashboard_();


  // Libera prima delle email, come le prenotazioni normali.
  try {

    lock.releaseLock();

  } catch (x) {}


  var emailArtyou = true;

  try {

    inviaEmailArtyou(
      modulo,
      dati,
      adesso
    );

  } catch (mailErr1) {

    emailArtyou = false;

    console.error(
      'Errore email Artyou (MySQL): ' +
      mailErr1
    );

  }


  var emailCliente = true;

  try {

    inviaEmailConferma(
      modulo,
      dati
    );

  } catch (mailErr2) {

    emailCliente = false;

    console.error(
      'Errore email cliente (MySQL): ' +
      mailErr2
    );

  }


  return risposta({
    ok: true,
    codice: codice,
    emailArtyou: emailArtyou,
    emailCliente: emailCliente
  });

}


// Aumenta Prenotati nella scheda Capienza senza controllare i posti
// (li ha già controllati MySQL). Se lo slug non è in Capienza non fa
// nulla, come prenotaPosti().

function aggiungiPostiSenzaControllo_(
  slugGrezzo,
  quantita
) {

  var slug =
    normalizzaSlug_(
      slugGrezzo
    );

  var s =
    schedaCapienza_();

  var riga =
    trovaRigaCapienza_(
      s,
      slug
    );

  if (
    riga < 0
  ) {

    return null;

  }

  var prenotati =
    Number(
      s.getRange(
        riga,
        4
      ).getValue()
    ) || 0;

  s.getRange(
    riga,
    4
  ).setValue(
    prenotati +
    Math.max(
      0,
      Number(quantita) || 0
    )
  );

  aggiornaRigaCapienza_(
    s,
    riga
  );

  return datiEventoDaRiga_(
    s,
    riga
  );

}

// Diagnostica senza inviare email né modificare dati.
function ARTYOU_verificaQuotaEmail() {
 console.log('ARTYOU_EMAIL_QUOTA_RESIDUA', MailApp.getRemainingDailyQuota());
}
