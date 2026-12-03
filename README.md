# CentralHub 0.3.0

Tiene in ordine i programmi che arrivano da repository GitHub: **archivia**
le loro release e li **installa e aggiorna** sul computer. Scritto in Go +
[Wails](https://wails.io): leggero, usa la webview di sistema, nessuna
dipendenza da installare.

[![Build](https://github.com/TrismegistoOpenSource/CentralHub/actions/workflows/build.yml/badge.svg)](https://github.com/TrismegistoOpenSource/CentralHub/actions/workflows/build.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## Download

Le build compilate (macOS Apple Silicon/Intel, Windows, Linux AppImage) sono
nella pagina **[Release](https://github.com/TrismegistoOpenSource/CentralHub/releases)**.

- **Windows**: si estrae lo zip e si lancia `CentralHub.exe`. Non si installa
  niente.
- **Linux**: si rende eseguibile l'AppImage e la si lancia.
- **macOS**: si estrae lo zip della propria architettura e si sposta l'app in
  Applicazioni.

### macOS: sbloccare l'app al primo avvio

L'app **non è firmata con un Apple Developer ID**, quindi macOS la mette in
quarantena e al primo avvio dice che è danneggiata o che non può essere aperta.
Non è danneggiata: è la quarantena.

Trascina prima l'app in **Applicazioni**, poi incolla nel Terminale la riga che
corrisponde alla versione scaricata:

```bash
xattr -dr com.apple.quarantine /Applications/CentralHub-AppleSilicon.app
```

```bash
xattr -dr com.apple.quarantine /Applications/CentralHub-Intel.app
```

Va fatto una volta sola, e serve solo per le app scaricate da internet. In
alternativa: clic destro sull'app → **Apri** → di nuovo **Apri**.

> Questa sezione esiste unicamente perché manca una firma Apple riconosciuta
> (che richiede un account Developer a pagamento). Il giorno in cui il progetto
> ne avrà una e le build saranno notarizzate, la quarantena non scatterà più e
> queste istruzioni andranno rimosse.

I programmi che CentralHub scarica e installa da sé **non** prendono la
quarantena: per quelli il passaggio non serve.

## Due modalità

### Archiviazione

Per ogni repository una cartella. A ogni release nuova CentralHub crea una
sottocartella con il nome del tag (`<cartella>/v1.2.0/`) e ci scarica **ogni
pacchetto come file separato**, senza estrarre né accorpare niente, più gli
archivi dei sorgenti.

- **Una release a metà non compare mai**: si scarica in una cartella
  provvisoria nascosta (`.<tag>.parziale`) che prende il nome definitivo solo
  a download completo e verificato.
- **Ogni pacchetto è verificato con il suo SHA-256**: il digest che GitHub
  dà a ogni file o, se manca, il `SHA256SUMS.txt` della release. Un file che
  non corrisponde non si tiene mai. Quando la release finisce nell'archivio
  CentralHub dice quanti pacchetti ha verificato e quali non hanno una somma
  pubblicata (gli archivi dei sorgenti non ne hanno), e annota le somme in un
  file nascosto (`.centralhub-sha256.txt`) per ricontrollarli quando si
  installa dall'archivio.
- **Un download interrotto riparte da dove era**: i file già arrivati interi
  restano nella cartella provvisoria e il tentativo successivo non li
  riscarica; anche un file a metà si tiene (`.part`) e si riprende con una
  richiesta `Range`, senza ricominciarlo. Se la connessione cade durante il
  download, CentralHub riprova da solo con attese crescenti (2, 4, 8… fino a
  30 secondi) e si ferma solo dopo otto tentativi senza un byte in più.
  **Interrompi** quindi è anche una pausa: «Archivia» di nuovo e riparte.
- **Una release già archiviata si salta.**
- **Quali pacchetti archiviare** (dalla 0.3.0): da «Modifica» → «Pacchetti da archiviare» si spuntano i file voluti
  (anche gli archivi dei sorgenti). La scelta si ricorda per «forma» (il nome senza il numero di versione), quindi vale
  anche per le release future. Nessuna scelta = tutti i file.
- **Pulizia dell'archivio** (dalla 0.3.0, spenta di serie): «Versioni da tenere in archivio» = un numero scritto
  dall'utente. Le sottocartelle più vecchie vanno nel **Cestino**, mai cancellate; si tengono sempre la versione
  installata e quella appena archiviata, e si toccano solo le cartelle create da CentralHub (hanno un file
  `.centralhub-archivio`). Prima di salvare un limite nuovo CentralHub dice quali versioni finirebbero nel Cestino.
- **Lingue** (dalla 0.3.0): pulsanti IT / EN / ES in alto. I messaggi di errore e il registro, che nascono nel
  programma, restano in italiano.
- Non installa niente.

### Update

Installa e aggiorna i programmi su questo computer: quelli **già
installati**, che rileva da solo, e quelli che si sceglie di **seguire**.
Anche la prima installazione passa da qui. Scarica solo il pacchetto adatto al
sistema, lo installa e lo toglie.

Alla prima installazione di un programma chiede dove metterlo; la scelta si
cambia da «Modifica».

| Sistema | Solo per me | Per tutto il computer |
|---|---|---|
| Linux | `~/App/<Nome>.AppImage` | `/opt/<Nome>/<Nome>.AppImage` |
| Windows | `%LOCALAPPDATA%\Programs\<Nome>\` | `%ProgramFiles%\<Nome>\` |
| macOS | `~/Applications/<Nome…>.app` | `/Applications/<Nome…>.app` |

- **Per tutto il computer** servono i permessi di amministratore: li chiede
  il sistema (UAC su Windows, `pkexec` su Linux) solo per il passo che sposta
  i file. Su macOS `/Applications` è scrivibile da un utente amministratore.
- Su Linux crea la voce nel menu delle applicazioni, su Windows il
  collegamento nel menu Start.
- **«Installa» fa scegliere**, quando c'è da scegliere: quale **versione**
  (l'elenco delle release pubblicate, con l'ultima già selezionata), quale
  **pacchetto** se la release ne ha più d'uno adatto al computer, e dove
  metterlo. Se c'è una sola release con un solo pacchetto e il posto è già
  stato scelto, parte senza chiedere. Un programma installato in una versione
  che non è l'ultima resta lì: «Aggiorna tutti» non lo tocca, e il suo
  pulsante «Aggiorna…» riapre la scelta.
- Il pacchetto si riconosce dal nome (`*-Linux-x86_64.AppImage`,
  `*-Windows.zip`, `*-AppleSilicon.zip`, `*-Intel.zip`); nel repository si può
  anche indicare con un modello. Su Windows CentralHub sa comportarsi in tre
  modi, e il modo scelto lo ricorda per gli aggiornamenti:

  | Pacchetto | Cosa fa CentralHub |
  |---|---|
  | zip portable | lo estrae nella cartella dei programmi, crea il collegamento, lo aggiorna e lo toglie da sé |
  | un solo `.exe` che è il programma | lo copia nella cartella dei programmi con il nome del programma e crea il collegamento |
  | installatore (`setup.exe`, `.msi`) | lo avvia e lo lascia fare; poi legge fra le app installate di Windows la voce che ha lasciato, per sapere se il programma c'è ancora e come disinstallarlo |

  Un `.exe` dal cui nome non si capisce se è il programma o il suo
  installatore viene proposto in tutti e due i modi.

  Su Linux i modi sono due:

  | Pacchetto | Cosa fa CentralHub |
  |---|---|
  | AppImage | la mette in `~/App` (o in `/opt/<Nome>/`), crea la voce nel menu con la sua icona, la aggiorna e la toglie da sé |
  | `.deb` | lo installa con `apt` (il sistema chiede la password di amministratore; le dipendenze le risolve apt), ricorda il nome del pacchetto per sapere se c'è ancora, lo aggiorna e lo toglie con `apt remove`. Dove finiscono i file e la voce di menu lo decide il pacchetto |

  Quando una release ha tutti e due, l'AppImage è quella consigliata.

  Su macOS i modi sono tre:

  | Pacchetto | Cosa fa CentralHub |
  |---|---|
  | zip con l'app | la estrae con `ditto` (permessi, collegamenti e firma restano com'erano) in `~/Applications` o in `/Applications`, la aggiorna e la toglie da sé |
  | `.dmg` | monta l'immagine (sola lettura, senza finestra nel Finder), copia l'app che contiene con `ditto`, smonta; da lì è un'app come quella dello zip, e si aggiorna con l'uno o con l'altro. Un `.dmg` che contiene un `.pkg` invece di un'app non lo sa seguire e lo dice |
  | `.pkg` | lo apre l'Installer del sistema, che mostra la sua procedura e chiede la password. CentralHub legge dal pacchetto cosa lascerà fra le ricevute del sistema (`pkgutil`), le confronta prima e dopo (se l'Installer viene chiuso senza installare, non annota niente), le ricorda, e per disinstallare toglie i file elencati nelle ricevute (con la password di amministratore) e le fa dimenticare. Si rifiuta di toccare file fuori da `/Applications`, `/Library`, `/usr/local`, `/opt`, `/Users` |

  Quando una release ha più modi, lo zip è quello consigliato; senza zip, il
  `.dmg`.
- **Lo scambio è una rinomina**: o c'è la versione vecchia intera, o quella
  nuova intera. Riuscito lo scambio **la vecchia viene cancellata**.
- **Un programma aperto non viene chiuso**: CentralHub lo dice e aspetta.
- Un programma con lo stesso nome **non installato da CentralHub** viene
  rilevato (su macOS con la sua versione) e sostituito solo dopo una conferma.
- **«Disinstalla»** toglie il programma dal computer: i suoi file, la voce di
  menu o il collegamento e ciò che CentralHub aveva annotato; un programma
  messo dal suo installatore lo toglie il suo disinstallatore, che CentralHub
  avvia. Prima mostra le cartelle di **impostazioni e dati** del programma
  che ha trovato e chiede se tenerle: se si sceglie di toglierle vanno nel
  **cestino** (su macOS quello vero, con `NSFileManager`: una rinomina in `~/.Trash` non è permessa a un'app senza «Accesso completo al disco»), altrimenti restano dove sono. Il repository resta nella lista.
- CentralHub può **aggiornare sé stesso**: poi va chiuso e riaperto (la
  versione vecchia la toglie al riavvio). Non può disinstallare sé stesso.

### In comune

- **Trova da solo l'ultima release** a ogni controllo: nessun link da
  aggiornare a mano. Bozze e prerelease non contano.
- **Due LED per repository**: l'esito dell'ultimo lavoro, e *aggiornato*
  (verde) / *da aggiornare* (rosso). All'apertura si disegnano subito con
  l'ultima release vista l'ultima volta (`ultime.json`), prima di qualunque
  richiesta; il passaggio del mouse sulla «Ultima release» dice quando è
  stata controllata.
- **Un pulsante per tutti**, oppure un repository alla volta: ogni scheda ha
  il suo **Controlla** (guarda se è uscita una release nuova, senza fare
  altro) e il suo **Vai al repo** (apre nel browser la pagina del progetto su
  GitHub, non la release). **Novità** mostra le note dell'ultima release.
- **Installa e Aggiorna controllano prima quel repository**: non si usa mai
  una release vecchia, anche se il controllo all'apertura l'aveva saltato.
- **Installare dall'archivio**: se un repository ha una cartella d'archivio
  con una release installabile su questo sistema, la finestra di
  installazione permette di scegliere **Da GitHub** (predefinito) o
  **Dall'archivio**, anche senza rete. Il pacchetto si copia nella cartella
  di lavoro (l'archivio non si tocca) e si controlla contro la somma annotata
  o pubblicata.
- **Un pacchetto senza somma di controllo non si installa**: né il digest di
  GitHub né un `SHA256SUMS.txt` lo garantiscono, quindi CentralHub rifiuta.
  Ogni release dei programmi dell'autore pubblica anche `SHA256SUMS.txt`.
- **Firma delle release, sempre controllata.** Chi pubblica i propri
  programmi firma il `SHA256SUMS.txt` con una chiave privata (ed25519) che tiene
  sul proprio computer, e carica la firma (`SHA256SUMS.txt.sig`) sulla release.
  La firma è legata al **repository e al tag**: quella di una release non vale
  per un'altra. CentralHub la verifica **sempre**, con le chiavi pubbliche
  incorporate (`internal/firma/chiavi.go`):
  1. se la release ha una firma nel nostro formato, deve tornare, per
     qualunque repository, altrimenti la release si rifiuta (una firma in un
     altro formato, per esempio minisign, non è nostra e si ignora);
  2. se la firma manca, la release si rifiuta quando la firma è *attesa*:
     l'interruttore «Rifiuta le release non firmate» del repository è acceso
     (si accende da solo, per sempre, appena CentralHub vede una release firmata
     di quel repository), oppure il repository è di un proprietario che firma
     (`trismegistoopensource`) e la release è stata pubblicata dopo il
     21/10/2026: così togliere la firma da GitHub non basta a farla ignorare,
     nemmeno a chi aggiunge il repository per la prima volta;
  3. altrimenti (repository di terzi, release di prima della firma) si procede
     come prima, con il digest di GitHub o il `SHA256SUMS.txt`, e il registro
     scrive «release non firmata».
  Le somme firmate valgono più del digest di GitHub, e se i due non coincidono
  la release è considerata alterata. CentralHub non scende di versione da solo:
  se l'ultima release è più vecchia di quella installata, rifiuta (scegliendo
  la versione a mano si può). La verifica costa circa 0,06 millisecondi e si
  fa al momento di installare. Lo strumento di chi pubblica è `cmd/firma`
  (`go run ./cmd/firma genera` crea la coppia di chiavi) e
  `scripts/firma-release.sh <repo> <tag>` firma una release già pubblicata.
- **Integrità dei programmi installati.** Quando CentralHub installa un
  programma annota gli SHA-256 dei suoi file (da un pacchetto già
  verificato); a ogni apertura li ricalcola in un thread a parte e la scheda
  dice «Integrità: ok» oppure «file diversi» (con i nomi nel suggerimento).
  Si confrontano solo i file annotati: le impostazioni che un programma
  scrive accanto a sé non contano. Un programma da 70 MB si controlla in circa
  60 millisecondi. Non vale per ciò che installa il sistema (`.deb`, `.pkg`,
  installatori), che ha già i suoi controlli.
- **Tag** per raggruppare i repository e filtrarli; **ricerca** per nome,
  repository o tag, e filtro **Da aggiornare**.
- **Una sola copia aperta**: lanciarne una seconda riporta avanti la prima
  (due copie si sovrascriverebbero `config.json`).
- Togliere un repository dalla lista non cancella niente dal disco.

## Repository pubblici e privati

Nel programma non c'è nessun repository: la lista la fa chi lo usa, con
**Aggiungi repository** (o importando un file JSON). Un repository **pubblico**
si aggiunge e basta. Per uno **privato** si spunta «Repository privato» e si
incolla la sua **chiave di accesso**.

La chiave è un *fine-grained personal access token* di GitHub, **in sola
lettura**: conviene farne **una per repository**, limitata a quel solo
repository e con il solo permesso **Contents: Read-only**. Così revocarne una
su GitHub spegne un solo repository, e CentralHub non può scrivere da nessuna
parte.

- La chiave sta in `config.json`, nella cartella di configurazione di questo
  computer, **in chiaro** ma in un file leggibile solo dall'utente (permessi
  `0600`). Non è mai mostrata nell'interfaccia né scritta nel registro.
- Va solo ad `api.github.com`: quando GitHub rimanda a un altro indirizzo per
  il file vero, la chiave non lo segue.
- Un repository privato **senza chiave** resta nella lista, ma GitHub non lo
  mostra: CentralHub non può controllare, archiviare né installare finché la
  chiave non c'è («Aggiungi la chiave…»). Lo prova comunque senza chiave a ogni
  controllo: se il repository è **diventato pubblico**, funziona e la spunta
  «privato» si toglie da sola.

### Esportare e importare

**Esporta** salva in un JSON i repository, i tag e le impostazioni, e chiede
se includere anche le chiavi. Il nome proposto per il file porta la data e dice
se le chiavi ci sono (`CentralHub-configurazione-2026-10-15-con-chiavi.json`,
`…-senza-chiavi.json`):

- **Con le chiavi**: il file è un backup completo. Chiunque lo legga può usare
  le chiavi: va tenuto come una password.
- **Senza le chiavi**: il file ha tutto il resto, e per ogni repository
  privato l'indicazione che serve una chiave.

**Importa** *aggiunge* alla lista i repository del file, e completa quelli già
presenti con le sue impostazioni; non toglie niente, e la chiave che c'è già
resta se il file non ne porta una. I repository privati importati senza chiave
compaiono subito, con l'avviso che manca; la si aggiunge da «Modifica». I
percorsi di cartella di un altro sistema (`/Volumes/…` su Windows, per
esempio) non valgono e vengono lasciati vuoti. I file della 0.1.0 si
importano senza perdere niente.

Per i repository **pubblici** GitHub concede 60 richieste all'ora a tutto il
computer, e un controllo di tutti rischiava di esaurirle. Ora l'ultima
release la si legge dal **sito** e non dall'API: `github.com/<repo>/releases/latest`
risponde con un redirect che nomina il tag, e quella richiesta non consuma
niente. L'API (una richiesta per repository) serve solo quando il tag è
cambiato o l'elenco dei pacchetti ricordato ha più di un giorno. I file si
prendono dal loro indirizzo pubblico (`github.com/…/releases/download/…`),
che non consuma quel limite. I repository con una chiave usano l'API (5000
all'ora) e all'apertura si controllano al massimo una volta all'ora.

## Dove salva i dati

| Cosa | Dove |
|---|---|
| Repository, loro chiavi, tag, cartelle d'archivio, dove installare | `config.json` nella cartella di configurazione del sistema (`~/Library/Application Support/CentralHub`, `%APPDATA%\CentralHub`, `~/.config/CentralHub`); a ogni salvataggio resta la copia `config.json.bak` |
| Esito dell'ultimo lavoro | `stato.json`, nella stessa cartella |
| Ultima release vista di ogni repository (note comprese) | `ultime.json`, nella stessa cartella |
| Somme SHA-256 dei file installati | `installati/<Nome>.integrita.json`, nella stessa cartella |
| Cosa ha installato, e in quale versione | `installati/<Nome>.json`, nella stessa cartella |

Il file sta fuori dalla cartella del programma: **aggiornare CentralHub non
lo tocca**. Si **esporta e si importa** dall'interfaccia (backup, passaggio a
un altro computer); le chiavi ci finiscono solo se lo si chiede.

La variabile `CENTRALHUB_CONFIG_DIR` sposta la cartella di configurazione e
mette CentralHub in **modalità di prova**: i programmi si installano in due
cartelle dentro quella di prova, non in quelle vere del computer (salvo
`CENTRALHUB_CARTELLE_VERE=1`), e con `CENTRALHUB_API` si può puntare a un
GitHub di prova locale (`go run ./cmd/githubfinto`).

## Compilare dai sorgenti

Servono [Go](https://go.dev) e la riga di comando di Wails:

```bash
go install github.com/wailsapp/wails/v2/cmd/wails@v2.13.0
```

Su Linux anche `libgtk-3-dev`, `libwebkit2gtk-4.1-dev`, `build-essential` e
`pkg-config`. Poi, per il sistema su cui si è:

```bash
bash scripts/build.sh
```

```bash
bash scripts/pacchetto.sh
```

L'interfaccia (`frontend/ui`) è HTML, CSS e JavaScript senza passo di build.
La prova completa del proprio sistema, la stessa che precede ogni release:

```bash
bash scripts/ci-locale.sh
```

## Struttura del progetto

```
main.go, app.go            finestra Wails e comandi per l'interfaccia
internal/config/           repository, chiavi, tag, impostazioni, importa/esporta
internal/github/           ultima release e download dall'API di GitHub
internal/scarica/          download atomico di una release, o di un pacchetto
internal/installa/         installa e aggiorna il programma, per l'utente o per tutti
cmd/githubfinto/           un GitHub di prova locale
cmd/firma/                 crea le chiavi e firma il SHA256SUMS.txt di una release
frontend/ui/               interfaccia
scripts/                   build, pacchetto, verifica, prova locale, release
```

## Licenza

[MIT](LICENSE) © 2026 Trismegisto Open Source. Il software è libero: si può
usare, copiare, modificare e ridistribuire, anche in programmi commerciali,
purché resti l'avviso di copyright. I componenti di terze parti e le loro
licenze (tutte permissive) sono in
[THIRD-PARTY-LICENSES.md](THIRD-PARTY-LICENSES.md); i testi stanno **dentro il
programma** (nessuna cartella accanto): clic sul numero di versione in alto (su macOS anche dal menu «Informazioni su CentralHub e licenze…»), con un gruppo chiuso per tipo di componente e il testo intero di ogni licenza, senza rete.

Contributi e segnalazioni: [CONTRIBUTING.md](CONTRIBUTING.md). Problemi di
sicurezza: [SECURITY.md](SECURITY.md).
