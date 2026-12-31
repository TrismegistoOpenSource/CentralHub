// SPDX-License-Identifier: MIT

"use strict";

// Interfaccia di CentralHub. Nessuna logica qui: mostra ciò che dice il lato
// Go (window.go.main.App) e gli passa i comandi dell'utente.
const api = () => window.go.main.App;
const $ = (id) => document.getElementById(id);

// Il sistema, subito: lo spazio a sinistra della barra serve ai semafori
// della finestra di macOS (TitleBarHiddenInset).
const piattaforma = navigator.platform.toLowerCase().includes("mac") ? "darwin"
  : navigator.platform.toLowerCase().includes("win") ? "windows" : "linux";
document.documentElement.dataset.os = piattaforma;

const stato = {
  repo: new Map(), // id -> vista
  ordine: [],
  panoramica: null,
  modo: localStorage.getItem("modo") === "archivio" ? "archivio" : "update",
  tag: null,        // filtro: null = tutti
  cerca: "",        // filtro di testo
  soloAgg: false,   // filtro: solo i repository da aggiornare
  inModifica: null, // id del repository nella finestra, null = nuovo
  ambito: "",
  pacchetti: [], // forme dei pacchetti da archiviare nella finestra del repository (vuoto = tutti)
};

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function messaggio(e) {
  return (e && e.message) ? e.message : String(e);
}

function barra(testo, errore = false) {
  const b = $("banner");
  if (!testo) { b.hidden = true; return; }
  b.textContent = testo;
  b.classList.toggle("error", errore);
  b.hidden = false;
  clearTimeout(barra.t);
  if (!errore) barra.t = setTimeout(() => { b.hidden = true; }, 6000);
}

function dimensione(n) {
  if (n >= 1 << 30) return (n / (1 << 30)).toFixed(2) + " GB";
  if (n >= 1 << 20) return (n / (1 << 20)).toFixed(1) + " MB";
  return Math.max(1, Math.round(n / 1024)) + " kB";
}

function quando(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleDateString(loc(), { day: "2-digit", month: "2-digit" }) + " " +
    d.toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" });
}

const ambitoNome = (a) => (a === "sistema" ? tr("tutto il computer", "the whole computer", "todo el equipo") : tr("solo per me", "only for me", "solo para mí"));

// locale raccoglie da una vista ciò che riguarda questo computer.
function locale(v, cambi = {}) {
  return Object.assign({ tag: v.tag, cartellaArchivio: v.cartellaArchivio, aggiorna: v.aggiorna, ambito: v.ambito, pacchettiArchivio: v.pacchettiArchivio || [], tieniVersioni: v.tieniVersioni || 0 }, cambi);
}

// ---- registro ----------------------------------------------------------------

function riga(testo) {
  const corpo = $("log-body");
  corpo.append(document.createTextNode(testo + "\n"));
  // il registro non cresce senza limite
  while (corpo.childNodes.length > 1500) corpo.firstChild.remove();
  corpo.scrollTop = corpo.scrollHeight;
}

// ---- le due modalità ---------------------------------------------------------

const fase = (f) => ({
  controllo: tr("Controllo l'ultima release…", "Checking the latest release…", "Compruebo la última versión…"),
  download: tr("Download", "Download", "Descarga"),
  copia: tr("Copia dall'archivio…", "Copying from the archive…", "Copiando desde el archivo…"),
  installazione: tr("Installazione…", "Installing…", "Instalando…"),
  installatore: tr("Installatore aperto: va seguita la sua finestra…", "Installer open: follow its window…", "Instalador abierto: sigue su ventana…"),
  disinstallazione: tr("Disinstallazione… (se si apre una finestra del programma, va seguita)", "Uninstalling… (if a window of the program opens, follow it)", "Desinstalando… (si se abre una ventana del programa, síguela)"),
}[f] || f);

// I generi di pacchetto: come si chiamano e cosa ne fa CentralHub.
const tipi = () => ({
  portable: [tr("Versione portable (zip)", "Portable version (zip)", "Versión portable (zip)"), tr("CentralHub la mette nella cartella dei programmi, crea il collegamento nel menu Start, la aggiorna e la toglie da sé.", "CentralHub puts it in the programs folder, creates the Start menu shortcut, updates it and removes it by itself.", "CentralHub la pone en la carpeta de programas, crea el acceso directo en el menú Inicio, la actualiza y la quita por sí mismo.")],
  eseguibile: [tr("Programma in un solo file (.exe)", "Single-file program (.exe)", "Programa en un solo archivo (.exe)"), tr("CentralHub lo copia nella cartella dei programmi e crea il collegamento nel menu Start.", "CentralHub copies it to the programs folder and creates the Start menu shortcut.", "CentralHub lo copia en la carpeta de programas y crea el acceso directo en el menú Inicio.")],
  installatore: [tr("Installatore (setup o .msi)", "Installer (setup or .msi)", "Instalador (setup o .msi)"), tr("CentralHub lo avvia e lo lascia fare: dove installare e cosa chiedere lo decide lui. Va seguita la sua finestra.", "CentralHub starts it and lets it work: it decides where to install and what to ask. Follow its window.", "CentralHub lo inicia y lo deja hacer: él decide dónde instalar y qué preguntar. Hay que seguir su ventana.")],
  deb: [tr("Pacchetto .deb", ".deb package", "Paquete .deb"), tr("CentralHub lo installa con apt (il sistema chiede la password di amministratore), lo aggiorna e lo toglie da sé. Le dipendenze le risolve apt.", "CentralHub installs it with apt (the system asks for the administrator password), updates it and removes it by itself. apt resolves the dependencies.", "CentralHub lo instala con apt (el sistema pide la contraseña de administrador), lo actualiza y lo quita por sí mismo. apt resuelve las dependencias.")],
  appimage: ["AppImage", tr("CentralHub la mette al suo posto, crea la voce nel menu, la aggiorna e la toglie da sé.", "CentralHub puts it in place, creates the menu entry, updates it and removes it by itself.", "CentralHub la pone en su sitio, crea la entrada del menú, la actualiza y la quita por sí mismo.")],
  app: [tr("App per macOS (zip)", "macOS app (zip)", "App para macOS (zip)"), tr("CentralHub la mette in Applicazioni, la aggiorna e la toglie da sé.", "CentralHub puts it in Applications, updates it and removes it by itself.", "CentralHub la pone en Aplicaciones, la actualiza y la quita por sí mismo.")],
  dmg: [tr("Immagine disco (.dmg)", "Disk image (.dmg)", "Imagen de disco (.dmg)"), tr("CentralHub apre l'immagine, copia l'app in Applicazioni, la aggiorna e la toglie da sé.", "CentralHub opens the image, copies the app to Applications, updates it and removes it by itself.", "CentralHub abre la imagen, copia la app en Aplicaciones, la actualiza y la quita por sí mismo.")],
  pkg: [tr("Pacchetto .pkg", ".pkg package", "Paquete .pkg"), tr("Lo apre l'Installer di macOS, che chiede la password di amministratore. CentralHub lo riconosce poi dalle ricevute del sistema, lo aggiorna e lo toglie (anche questo con la password).", "The macOS Installer opens it and asks for the administrator password. CentralHub then recognizes it from the system receipts, updates it and removes it (this too with the password).", "Lo abre el Instalador de macOS, que pide la contraseña de administrador. CentralHub lo reconoce después por los recibos del sistema, lo actualiza y lo quita (también con la contraseña).")],
});

// seguito dice se un repository è fra quelli su cui lavora «… tutti» nella
// modalità aperta.
function seguito(v) {
  return stato.modo === "archivio" ? !!v.cartellaArchivio : (v.installato.presente || v.aggiorna);
}

function aggiornato(v) {
  return stato.modo === "archivio" ? v.archivioAggiornato : v.updateAggiornato;
}

// azione dice cosa fa il pulsante principale di un repository.
function azione(v) {
  if (v.manca) return { testo: tr("Aggiungi la chiave…", "Add the key…", "Añadir la clave…"), az: "modifica" };
  if (stato.modo === "archivio") {
    if (!v.cartellaArchivio) return { testo: tr("Scegli la cartella…", "Choose the folder…", "Elegir la carpeta…"), az: "cartella-archivio" };
    return v.archivioAggiornato === "si" ? { testo: tr("Archiviata", "Archived", "Archivado"), fatto: true } : { testo: tr("Archivia", "Archive", "Archivar"), az: "archivia" };
  }
  if (v.installabile === "no") return { testo: tr("Niente per questo sistema", "Nothing for this system", "Nada para este sistema"), fatto: true };
  if (!v.installato.presente) return { testo: tr("Installa", "Install", "Instalar"), az: "aggiorna" };
  if (v.updateAggiornato === "si") return { testo: tr("Aggiornato", "Up to date", "Actualizado"), fatto: true };
  // i puntini: prima di partire c'è qualcosa da scegliere o da confermare
  return daChiedere(v) || !(v.installato.nostro || v.installato.versione) ? { testo: tr("Aggiorna…", "Update…", "Actualizar…"), az: "aggiorna" } : { testo: tr("Aggiorna", "Update", "Actualizar"), az: "aggiorna" };
}

// daChiedere dice se prima di installare o aggiornare va aperta la finestra
// delle scelte: alla prima installazione (quale versione, quale pacchetto,
// dove), per un programma fermo su una versione scelta dall'utente, e quando
// la release ha più pacchetti adatti fra cui CentralHub non sa decidere.
function daChiedere(v) {
  // con una cartella d'archivio che ha già qualcosa si può scegliere di installare da lì
  return !v.installato.presente || v.installato.fissata || v.scelta || (!!v.cartellaArchivio && !!v.archiviata);
}

function disegnaRepo(v) {
  const archivio = stato.modo === "archivio";
  const lavora = !!v.fase;
  const esitoModo = archivio ? v.esitoArchivio : v.esitoUpdate;

  // primo LED: esito dell'ultimo lavoro in questa modalità
  let led1 = "", t1 = tr("Mai eseguito", "Never run", "Nunca ejecutado");
  if (lavora) { led1 = "running"; t1 = tr("In corso", "Running", "En curso"); }
  else if (esitoModo) { led1 = esitoModo.ok ? "success" : "failed"; t1 = esitoModo.ok ? tr("Ultimo lavoro riuscito", "Last job succeeded", "Último trabajo correcto") : tr("Ultimo lavoro non riuscito", "Last job failed", "Último trabajo fallido"); }
  // secondo LED: aggiornato / da aggiornare
  const agg = aggiornato(v);
  let led2 = "", t2 = seguito(v) ? tr("Non controllato", "Not checked", "Sin comprobar") : (archivio ? tr("Non archiviato", "Not archived", "No archivado") : tr("Non installato", "Not installed", "No instalado"));
  if (agg === "si") { led2 = "success"; t2 = tr("Aggiornato", "Up to date", "Actualizado"); }
  else if (agg === "no") { led2 = "failed"; t2 = tr("Da aggiornare", "To update", "Por actualizar"); }

  const visto = v.vistaIl ? new Date(v.vistaIl) : null;
  const quandoVisto = visto && !isNaN(visto) ? tr("Controllata il ", "Checked on ", "Comprobado el ") + visto.toLocaleString(loc()) : tr("Non ancora controllata", "Not checked yet", "Aún sin comprobar");
  const versioni = [`<span class="${agg === "no" ? "nuova" : ""}" title="${esc(quandoVisto)}">${tr("Ultima release", "Latest release", "Última versión")} <b>${esc(v.ultimaRelease || "…")}</b></span>`];
  if (archivio) {
    versioni.push(`<span>${tr("Archiviata", "Archived", "Archivado")} <b>${esc(v.cartellaArchivio ? (v.archiviata || tr("nessuna", "none", "ninguna")) : "—")}</b></span>`);
  } else {
    let inst = "no";
    if (v.installato.presente) {
      inst = v.installato.nostro ? v.installato.tag : (v.installato.versione || tr("sì, versione sconosciuta", "yes, unknown version", "sí, versión desconocida"));
      inst += " · " + (v.installato.tipo === "installatore" ? tr("dal suo installatore", "by its own installer", "por su propio instalador") : v.installato.tipo === "deb" ? tr("pacchetto .deb (apt)", ".deb package (apt)", "paquete .deb (apt)") : v.installato.tipo === "pkg" ? tr("pacchetto .pkg", ".pkg package", "paquete .pkg") : ambitoNome(v.installato.ambito));
      if (v.installato.fissata) inst += tr(" · versione scelta da te", " · version chosen by you", " · versión elegida por ti");
    } else if (v.ambito) {
      inst += tr(" · andrà: ", " · destination: ", " · destino: ") + ambitoNome(v.ambito);
    }
    versioni.push(`<span>${tr("Installato", "Installed", "Instalado")} <b>${esc(inst)}</b></span>`);
    if (v.integrita === "ok") {
      versioni.push(`<span title="${esc(tr("Gli SHA-256 dei file installati sono quelli annotati da CentralHub al momento dell'installazione", "The SHA-256 of the installed files are those recorded by CentralHub at install time", "Los SHA-256 de los archivos instalados son los que CentralHub anotó al instalar"))}">${tr("Integrità", "Integrity", "Integridad")} <b>ok</b></span>`);
    } else if (v.integrita === "diversa") {
      versioni.push(`<span class="diversa" title="${esc(tr("Diversi da come CentralHub li ha installati: ", "Different from how CentralHub installed them: ", "Distintos de como los instaló CentralHub: ") + (v.integritaFile || []).join(", "))}">${tr("Integrità", "Integrity", "Integridad")} <b>${tr("file diversi", "files differ", "archivos distintos")}</b></span>`);
    }
  }

  let esito = "", classe = "";
  if (lavora) {
    classe = "lavoro";
    esito = fase(v.fase);
    if (v.fase === "download" && v.file) {
      esito += " · " + v.file + " · " + dimensione(v.fatti) + (v.totale > 0 ? tr(" di ", " of ", " de ") + dimensione(v.totale) : "");
    }
  } else if (v.manca) {
    classe = "errore"; esito = tr("Manca la chiave di accesso di questo repository privato: finché non c'è, non si può controllare, archiviare né installare.", "The access key of this private repository is missing: until it is added, you cannot check, archive or install.", "Falta la clave de acceso de este repositorio privado: mientras no esté, no se puede comprobar, archivar ni instalar.");
  } else if (v.errore) {
    classe = "errore"; esito = v.errore;
  } else if (esitoModo) {
    classe = esitoModo.ok ? "" : "errore";
    esito = quando(esitoModo.quando) + " · " + esitoModo.messaggio;
  } else if (!archivio && v.installabile === "no") {
    esito = tr("L'ultima release non ha un pacchetto installabile su questo sistema.", "The latest release has no package that can be installed on this system.", "La última versión no tiene un paquete instalable en este sistema.");
  }

  let avanzamento = "";
  if (lavora) {
    const pct = v.fase === "download" && v.totale > 0 ? Math.min(100, (v.fatti / v.totale) * 100) : -1;
    avanzamento = pct < 0
      ? `<div class="progress indeterminate"><div class="progress-fill"></div></div>`
      : `<div class="progress"><div class="progress-fill" style="width:${pct.toFixed(1)}%"></div></div>`;
  }

  const a = azione(v);
  const principale = lavora
    ? `<button class="btn danger-ghost" data-az="annulla">${tr("Interrompi", "Stop", "Interrumpir")}</button>`
    : `<button class="btn ${a.fatto ? "" : "primary"}" data-az="${a.az || ""}" ${a.fatto ? "disabled" : ""}>${esc(a.testo)}</button>`;

  const percorso = archivio ? v.cartellaArchivio : (v.installato.presente ? v.installato.percorso : "");
  const secondari = [];
  secondari.push(`<button class="btn ghost small" data-az="controlla" ${lavora ? "disabled" : ""} title="${esc(tr("Chiede a GitHub se per questo repository è uscita una release nuova, senza fare altro", "Asks GitHub whether a new release is out for this repository, nothing else", "Pregunta a GitHub si hay una versión nueva de este repositorio, sin hacer nada más"))}">${tr("Controlla", "Check", "Comprobar")}</button>`);
  secondari.push(`<button class="btn ghost small" data-az="repo" title="${esc(tr("Apre nel browser la pagina del progetto su GitHub", "Opens the project page on GitHub in the browser", "Abre en el navegador la página del proyecto en GitHub"))}">${tr("Vai al repo", "Open repo", "Ir al repo")}</button>`);
  if (v.haNote) secondari.push(`<button class="btn ghost small" data-az="novita" title="${esc(tr("Le note dell'ultima release", "The notes of the latest release", "Las notas de la última versión"))}">${tr("Novità", "What's new", "Novedades")}</button>`);
  if (percorso) secondari.push(`<button class="btn ghost small" data-az="apri" title="${esc(percorso)}">${tr("Cartella", "Folder", "Carpeta")}</button>`);
  if (!archivio && !v.installato.presente && v.installabile !== "no" && !v.manca) {
    secondari.push(`<button class="btn ghost small" data-az="segui" ${lavora ? "disabled" : ""} title="${esc(tr("I programmi seguiti vengono installati e aggiornati da «Aggiorna tutti»", "Followed programs are installed and updated by “Update all”", "Los programas seguidos se instalan y actualizan con «Actualizar todos»"))}">${v.aggiorna ? tr("Non seguire", "Don't follow", "No seguir") : tr("Segui", "Follow", "Seguir")}</button>`);
  }
  if (!archivio && v.installato.presente) {
    secondari.push(`<button class="btn ghost small" data-az="disinstalla" ${lavora ? "disabled" : ""} title="${esc(tr("Toglie il programma dal computer", "Removes the program from the computer", "Quita el programa del equipo"))}">${tr("Disinstalla", "Uninstall", "Desinstalar")}</button>`);
  }
  secondari.push(`<button class="btn ghost small" data-az="modifica" ${lavora ? "disabled" : ""}>${tr("Modifica", "Edit", "Editar")}</button>`);
  secondari.push(`<button class="btn ghost small" data-az="rimuovi" ${lavora ? "disabled" : ""} title="${esc(tr("Toglie il repository dalla lista, con la sua chiave: non cancella niente dal disco", "Removes the repository from the list, with its key: nothing is deleted from disk", "Quita el repositorio de la lista, con su clave: no borra nada del disco"))}">${tr("Togli", "Remove", "Quitar")}</button>`);

  const el = document.createElement("article");
  el.className = "card" + (seguito(v) || lavora ? "" : " spenta");
  el.dataset.id = v.id;
  el.dataset.tag = v.tag || "";
  el.innerHTML = `
    <div class="led-colonna">
      <span class="led-riga" title="${esc(t1)}"><span class="status-dot ${led1}"></span>${esc(t1)}</span>
      <span class="led-riga" title="${esc(t2)}"><span class="status-dot ${led2}"></span>${esc(t2)}</span>
    </div>
    <div class="card-body">
      <div class="card-title"><h3>${esc(v.nome)}</h3><span class="card-repo">${esc(v.repo)}</span>${v.firmaRichiesta ? `<span class="etichetta" title="${esc(tr("La firma di SHA256SUMS.txt si controlla sempre; per questo repository una release non firmata si rifiuta", "The signature of SHA256SUMS.txt is always checked; for this repository an unsigned release is refused", "La firma de SHA256SUMS.txt se comprueba siempre; en este repositorio se rechaza una versión sin firmar"))}">${tr("firma richiesta", "signature required", "firma obligatoria")}</span>` : ""}${v.privato ? `<span class="etichetta ${v.manca ? "manca" : ""}" title="${esc(v.manca ? tr("Repository privato: manca la chiave di accesso", "Private repository: the access key is missing", "Repositorio privado: falta la clave de acceso") : tr("Repository privato, con la sua chiave di accesso", "Private repository, with its access key", "Repositorio privado, con su clave de acceso"))}">${v.manca ? tr("privato · manca la chiave", "private · key missing", "privado · falta la clave") : tr("privato", "private", "privado")}</span>` : ""}</div>
      <div class="card-versioni">${versioni.join("")}</div>
      ${percorso ? `<div class="card-path" title="${esc(percorso)}">&#x202A;${esc(percorso)}&#x202C;</div>` : ""}
      <div class="card-esito ${classe}">${esc(esito)}</div>
      ${avanzamento}
    </div>
    <div class="card-actions">
      ${principale}
      <button type="button" class="btn ghost altre" data-az="altre" aria-expanded="false" aria-label="${tr("Altre azioni", "More actions", "Más acciones")}">•••</button>
    </div>
    <div class="secondarie" hidden>${secondari.join("")}</div>`;
  return el;
}

function visibili() {
  const cerca = stato.cerca.trim().toLowerCase();
  return stato.ordine.map((i) => stato.repo.get(i))
    .filter((v) => stato.tag === null || (v.tag || "") === stato.tag)
    .filter((v) => !stato.soloAgg || aggiornato(v) === "no")
    .filter((v) => !cerca || [v.nome, v.repo, v.tag].some((s) => (s || "").toLowerCase().includes(cerca)));
}

function disegnaLista() {
  const lista = $("lista");
  const viste = visibili();
  // gruppi per tag, in ordine alfabetico; in fondo quelli senza tag
  const gruppi = new Map();
  for (const v of viste) {
    const t = v.tag || "";
    if (!gruppi.has(t)) gruppi.set(t, []);
    gruppi.get(t).push(v);
  }
  const chiavi = [...gruppi.keys()].sort((a, b) => (a === "") - (b === "") || a.localeCompare(b, "it", { sensitivity: "base" }));
  const nodi = [];
  for (const k of chiavi) {
    if (chiavi.length > 1 || k !== "") {
      const h = document.createElement("div");
      h.className = "group-header";
      h.innerHTML = `${esc(k || tr("Senza tag", "No tag", "Sin etiqueta"))}<span class="conto">${gruppi.get(k).length}</span>`;
      nodi.push(h);
    }
    for (const v of gruppi.get(k)) nodi.push(disegnaRepo(v));
  }
  lista.replaceChildren(...nodi);
  $("vuoto").hidden = stato.ordine.length > 0;
  lista.hidden = stato.ordine.length === 0;
}

function disegnaTag() {
  const tutti = [...new Set([...stato.repo.values()].map((v) => v.tag || ""))].filter((t) => t !== "")
    .sort((a, b) => a.localeCompare(b, "it", { sensitivity: "base" }));
  if (stato.tag !== null && !tutti.includes(stato.tag)) stato.tag = null;
  const box = $("tag-chips");
  if (tutti.length === 0) { box.replaceChildren(); return; }
  const chip = (testo, valore) => {
    const b = document.createElement("button");
    b.className = "chip" + (stato.tag === valore ? " active" : "");
    b.textContent = testo;
    b.addEventListener("click", () => { stato.tag = valore; ridisegna(); });
    return b;
  };
  box.replaceChildren(chip(tr("Tutti", "All", "Todos"), null), ...tutti.map((t) => chip(t, t)));
  $("repo-tag-noti").replaceChildren(...tutti.map((t) => { const o = document.createElement("option"); o.value = t; return o; }));
}

function aggiornaBarre() {
  const archivio = stato.modo === "archivio";
  document.querySelectorAll("#modo button").forEach((b) => b.classList.toggle("active", b.dataset.modo === stato.modo));
  $("suite-title").textContent = archivio ? tr("Archiviazione", "Archive", "Archivo") : tr("Aggiornamenti", "Updates", "Actualizaciones");
  $("btn-tutti-testo").textContent = archivio ? tr("Archivia tutti", "Archive all", "Archivar todos") : tr("Aggiorna tutti", "Update all", "Actualizar todos");
  $("btn-tutti").title = archivio
    ? tr("Scarica l'ultima release di ogni repository che ha una cartella d'archivio", "Downloads the latest release of every repository that has an archive folder", "Descarga la última versión de cada repositorio que tiene carpeta de archivo")
    : tr("Installa e aggiorna i programmi già installati e quelli seguiti", "Installs and updates the programs already installed and the followed ones", "Instala y actualiza los programas ya instalados y los seguidos");
  $("modo-nota").innerHTML = archivio
    ? tr("<strong>Archiviazione</strong>: ogni release in una sottocartella della cartella scelta, con tutti i suoi pacchetti come file separati. Non installa niente.", "<strong>Archive</strong>: each release in a subfolder of the chosen folder, with all its packages as separate files. Installs nothing.", "<strong>Archivo</strong>: cada versión en una subcarpeta de la carpeta elegida, con todos sus paquetes como archivos separados. No instala nada.")
    : tr("<strong>Aggiornamenti</strong>: installa e aggiorna i programmi su questo computer. Lavora su quelli già installati e su quelli che scegli di seguire.", "<strong>Update</strong>: installs and updates programs on this computer. It works on those already installed and on those you choose to follow.", "<strong>Actualizaciones</strong>: instala y actualiza los programas en este equipo. Trabaja con los ya instalados y con los que eliges seguir.");

  const viste = [...stato.repo.values()];
  const lavorano = viste.filter((v) => v.fase).length;
  const seguiti = viste.filter(seguito);
  $("btn-tutti").disabled = seguiti.length === 0 || lavorano > 0;
  $("btn-controlla").disabled = viste.length === 0 || lavorano > 0;
  const daFare = seguiti.filter((v) => aggiornato(v) === "no").length;
  const st = $("stato-testo");
  st.classList.toggle("busy", lavorano > 0);
  if (lavorano > 0) st.textContent = lavorano === 1 ? tr("Un repository al lavoro…", "One repository working…", "Un repositorio trabajando…") : lavorano + tr(" repository al lavoro…", " repositories working…", " repositorios trabajando…");
  else if (daFare > 0) st.textContent = (daFare === 1 ? tr("Uno da aggiornare", "One to update", "Uno por actualizar") : daFare + tr(" da aggiornare", " to update", " por actualizar")) + (archivio ? tr(" in archivio", " in the archive", " en el archivo") : "");
  else if (seguiti.length > 0 && seguiti.every((v) => aggiornato(v) === "si")) st.textContent = tr("Tutto aggiornato", "All up to date", "Todo actualizado");
  else st.textContent = tr("Pronto", "Ready", "Listo");
}

function ridisegna(id) {
  if (id) {
    const v = stato.repo.get(id);
    const vecchio = $("lista").querySelector(`[data-id="${CSS.escape(id)}"]`);
    // la sola scheda, se il repository resta dov'è (stesso tag, stesso filtro)
    if (v && vecchio && vecchio.dataset.tag === (v.tag || "")) {
      const nuovo = disegnaRepo(v);
      // Mantieni il bersaglio del mouse e il focus fra due eventi di avanzamento.
      if (!vecchio.querySelector(".secondarie").hidden) mostraAzioni(nuovo, true);
      vecchio.className = nuovo.className;
      for (const parte of Array.from(nuovo.children)) {
        const prima = vecchio.querySelector("." + parte.className);
        if (prima.isEqualNode(parte)) continue;
        if (parte.classList.contains("card-body")) {
          const barra = prima.querySelector(".progress");
          const dopo = parte.querySelector(".progress");
          if (barra && dopo && barra.className === dopo.className) {
            if (dopo.firstElementChild.hasAttribute("style")) {
              barra.firstElementChild.setAttribute("style", dopo.firstElementChild.getAttribute("style"));
            }
          }
          const esito = prima.querySelector(".card-esito");
          const testo = parte.querySelector(".card-esito");
          esito.className = testo.className;
          esito.textContent = testo.textContent;
          if (prima.isEqualNode(parte)) continue;
        }
        prima.replaceWith(parte);
      }
      aggiornaBarre();
      return;
    }
  }
  disegnaTag();
  disegnaLista();
  aggiornaBarre();
}

function metti(v) {
  if (!stato.repo.has(v.id)) stato.ordine.push(v.id);
  stato.repo.set(v.id, v);
}

async function ricarica() {
  const p = await api().Stato();
  stato.panoramica = p;
  stato.repo.clear();
  stato.ordine = [];
  p.repo.forEach(metti);
  $("versione").textContent = p.versione;
  $("file-config").textContent = (p.prova ? tr("modalità di prova · ", "test mode · ", "modo de prueba · ") : "") + p.fileConfig;
  $("file-config").title = tr("File della configurazione: ", "Configuration file: ", "Archivo de configuración: ") + p.fileConfig;
  for (const id of ["amb-utente", "amb2-utente", "amb3-utente"]) $(id).textContent = p.cartelle.utente;
  for (const id of ["amb-sistema", "amb2-sistema", "amb3-sistema"]) $(id).textContent = p.cartelle.sistema + tr(" (permessi di amministratore)", " (administrator rights)", " (permisos de administrador)");
  ridisegna();
}

// ---- conferma e scelta dell'ambito -------------------------------------------

function conferma(titolo, corpoHtml, ok) {
  return new Promise((risolvi) => {
    $("conf-titolo").textContent = titolo;
    $("conf-corpo").innerHTML = corpoHtml;
    $("conf-ok").textContent = ok;
    $("dlg-conferma").hidden = false;
    const chiudi = (esito) => {
      $("dlg-conferma").hidden = true;
      $("conf-ok").onclick = $("conf-annulla").onclick = null;
      risolvi(esito);
    };
    $("conf-ok").onclick = () => chiudi(true);
    $("conf-annulla").onclick = () => chiudi(false);
  });
}

// chiediAmbito chiede dove installare un programma: "utente", "sistema",
// oppure "" se l'utente rinuncia.
function chiediAmbito(v) {
  return new Promise((risolvi) => {
    $("ambito-titolo").textContent = tr("Dove installo " + v.nome + "?", "Where do I install " + v.nome + "?", "¿Dónde instalo " + v.nome + "?");
    $("dlg-ambito").hidden = false;
    const chiudi = (esito) => {
      $("dlg-ambito").hidden = true;
      $("ambito-scelta").onclick = $("ambito-annulla").onclick = null;
      risolvi(esito);
    };
    $("ambito-scelta").onclick = (ev) => {
      const b = ev.target.closest("button[data-ambito]");
      if (b) chiudi(b.dataset.ambito);
    };
    $("ambito-annulla").onclick = () => chiudi("");
  });
}

// ---- azioni sui repository ---------------------------------------------------

async function imposta(v, cambi) {
  const nuova = await api().ImpostaLocale(v.id, locale(v, cambi));
  metti(nuova);
  ridisegna();
  return nuova;
}

// chiediInstallazione fa scegliere da dove installare (GitHub o, se il
// repository ha un'archivio con qualcosa di installabile, l'archivio), quale
// versione, quale pacchetto e (alla prima installazione) dove. Restituisce
// { opzioni: { tag, asset, tipo, da }, ambito } oppure null se l'utente rinuncia.
// Se non c'è niente da scegliere non apre nessuna finestra.
function chiediInstallazione(v, scelte) {
  const installato = v.installato.presente;
  // un programma già installato resta del suo genere: per cambiarlo va prima disinstallato
  // un'app di macOS arriva sia da uno zip sia da un .dmg: si aggiorna con l'uno o con l'altro
  const genere = (t) => (t === "app" || t === "dmg" ? "app" : t);
  const adatti = (r) => {
    if (!installato) return r.pacchetti;
    const esatti = r.pacchetti.filter((p) => p.tipo === v.installato.tipo);
    return esatti.length > 0 ? esatti : r.pacchetti.filter((p) => genere(p.tipo) === genere(v.installato.tipo));
  };
  const sorgenti = {
    github: (scelte.release || []).filter((r) => adatti(r).length > 0),
    archivio: (scelte.archivio || []).filter((r) => adatti(r).length > 0),
  };
  if (sorgenti.github.length === 0 && sorgenti.archivio.length === 0) {
    return Promise.reject(new Error(tr("Nessuna release ha un pacchetto dello stesso genere di quello installato: per cambiare genere il programma va prima disinstallato.", "No release has a package of the same kind as the installed one: to change kind, the program must be uninstalled first.", "Ninguna versión tiene un paquete del mismo tipo que el instalado: para cambiar de tipo hay que desinstalar antes el programa.")));
  }
  // di default si installa da GitHub; l'archivio è una scelta
  let da = sorgenti.github.length > 0 ? "github" : "archivio";
  let release = sorgenti[da];
  let r = release.find((x) => x.ultima) || release[0];
  const predefinito = (x) => { const p = adatti(x); return p.length === 1 ? p[0] : (p.find((y) => y.consigliato) || null); };
  let pacchetto = predefinito(r);
  let ambito = v.ambito || "";
  const serveAmbito = () => !installato && pacchetto && pacchetto.tipo !== "installatore" && pacchetto.tipo !== "deb" && pacchetto.tipo !== "pkg";
  if (sorgenti.archivio.length === 0 && release.length === 1 && adatti(r).length === 1 && !(serveAmbito() && !ambito)) {
    return Promise.resolve({ opzioni: { tag: r.tag, asset: pacchetto.nome, tipo: pacchetto.tipo, da: "github" }, ambito });
  }

  return new Promise((risolvi) => {
    $("inst-titolo").textContent = (installato ? tr("Aggiorna ", "Update ", "Actualizar ") : tr("Installa ", "Install ", "Instalar ")) + v.nome;
    $("inst-ok").textContent = installato ? tr("Aggiorna", "Update", "Actualizar") : tr("Installa", "Install", "Instalar");
    $("inst-avviso").textContent = scelte.avviso || "";
    $("inst-avviso").hidden = !scelte.avviso;
    const sel = $("inst-versione");
    const entrambe = sorgenti.github.length > 0 && sorgenti.archivio.length > 0;
    $("inst-campo-da").hidden = !entrambe;

    const disegnaVersioni = () => {
      $("inst-versioni-nota").textContent = (da === "archivio" ? tr("dell'archivio, ", "from the archive, ", "del archivo, ") : "") +
        (release.length === 1 ? tr("c'è solo questa", "only this one", "solo hay esta") : release.length + tr(" release, dalla più recente", " releases, newest first", " versiones, de la más reciente"));
      sel.replaceChildren(...release.map((x) => {
        const o = document.createElement("option");
        o.value = x.tag;
        const data = x.pubblicata ? new Date(x.pubblicata) : null;
        o.textContent = x.tag + (x.ultima ? (da === "archivio" ? tr(" · la più recente", " · the newest", " · la más reciente") : tr(" · ultima", " · latest", " · última")) : "") + (x.prerelease ? " · prerelease" : "") +
          (installato && v.installato.tag === x.tag ? tr(" · installata", " · installed", " · instalada") : "") +
          (data && !isNaN(data) ? " · " + data.toLocaleDateString(loc()) : "");
        return o;
      }));
      sel.value = r.tag;
      sel.disabled = release.length === 1;
    };

    const disegna = () => {
      document.querySelectorAll("#inst-da button").forEach((b) => {
        b.classList.toggle("active", b.dataset.da === da);
        b.disabled = sorgenti[b.dataset.da].length === 0;
      });
      const p = adatti(r);
      $("inst-pacchetti-nota").textContent = p.length === 1 ? tr("(questa versione ne ha uno solo per questo computer)", "(this version has only one for this computer)", "(esta versión solo tiene uno para este equipo)") : tr("(scegli quale)", "(choose which)", "(elige cuál)");
      $("inst-pacchetti").replaceChildren(...p.map((x) => {
        const b = document.createElement("button");
        const t = tipi()[x.tipo] || [x.tipo, ""];
        b.className = pacchetto && pacchetto.nome === x.nome && pacchetto.tipo === x.tipo ? "active" : "";
        b.innerHTML = `<strong>${esc(t[0])}</strong><span>${esc(x.nome)} · ${esc(dimensione(x.dimensione))}</span><em>${esc(t[1])}</em>`;
        b.addEventListener("click", () => { pacchetto = x; disegna(); });
        return b;
      }));
      $("inst-campo-ambito").hidden = !serveAmbito();
      document.querySelectorAll("#inst-ambito button").forEach((b) => b.classList.toggle("active", b.dataset.ambito === ambito));
      $("inst-ok").disabled = !pacchetto || (serveAmbito() && !ambito);
    };
    const chiudi = (esito) => {
      $("dlg-installa").hidden = true;
      sel.onchange = $("inst-ambito").onclick = $("inst-da").onclick = $("inst-ok").onclick = $("inst-annulla").onclick = null;
      risolvi(esito);
    };
    sel.onchange = () => { r = release.find((x) => x.tag === sel.value); pacchetto = predefinito(r); disegna(); };
    $("inst-da").onclick = (ev) => {
      const b = ev.target.closest("button[data-da]");
      if (!b || b.disabled || b.dataset.da === da) return;
      da = b.dataset.da;
      release = sorgenti[da];
      r = release.find((x) => x.ultima) || release[0];
      pacchetto = predefinito(r);
      disegnaVersioni();
      disegna();
    };
    $("inst-ambito").onclick = (ev) => {
      const b = ev.target.closest("button[data-ambito]");
      if (b) { ambito = b.dataset.ambito; disegna(); }
    };
    $("inst-ok").onclick = () => chiudi({ opzioni: { tag: r.tag, asset: pacchetto.nome, tipo: pacchetto.tipo, da }, ambito: serveAmbito() ? ambito : v.ambito });
    $("inst-annulla").onclick = () => chiudi(null);
    disegnaVersioni();
    disegna();
    $("dlg-installa").hidden = false;
  });
}

// aggiorna installa un programma o lo aggiorna. Restituisce vero se il
// lavoro è partito.
async function aggiorna(v) {
  const opzioni = { tag: "", asset: "", tipo: "", da: "", sostituisci: false };
  try {
    if (daChiedere(v)) {
      const scelte = await api().Scelte(v.id);
      v = stato.repo.get(v.id) || v;
      const scelta = await chiediInstallazione(v, scelte);
      if (!scelta) return false;
      if (scelta.ambito && scelta.ambito !== v.ambito) v = await imposta(v, { ambito: scelta.ambito });
      Object.assign(opzioni, scelta.opzioni);
    }
    if (v.installato.presente && !v.installato.nostro) {
      opzioni.sostituisci = await conferma(tr("Sostituire il programma?", "Replace the program?", "¿Sustituir el programa?"),
        tr(`Sul computer c'è già <strong>${esc(v.nome)}</strong>, ma non l'ha installato CentralHub`, `This computer already has <strong>${esc(v.nome)}</strong>, but CentralHub did not install it`, `En el equipo ya está <strong>${esc(v.nome)}</strong>, pero no lo instaló CentralHub`) +
        (v.installato.versione
          ? tr(` (versione ${esc(v.installato.versione)}).`, ` (version ${esc(v.installato.versione)}).`, ` (versión ${esc(v.installato.versione)}).`)
          : tr(" e non se ne conosce la versione.", " and its version is unknown.", " y no se conoce su versión.")) +
        `<span class="path">${esc(v.installato.percorso)}</span>` +
        tr(`Verrà sostituito con la release scelta, nello stesso posto: la copia attuale viene <strong>cancellata</strong>.`, `It will be replaced with the chosen release, in the same place: the current copy is <strong>deleted</strong>.`, `Se sustituirá por la versión elegida, en el mismo sitio: la copia actual se <strong>borra</strong>.`),
        tr("Sostituisci", "Replace", "Sustituir"));
      if (!opzioni.sostituisci) return false;
    }
    await api().Aggiorna(v.id, opzioni);
    return true;
  } catch (e) { barra(messaggio(e), true); return false; }
}

// disinstalla toglie il programma dal computer, dopo aver detto cosa
// verrà tolto e aver chiesto se tenere le sue impostazioni.
async function disinstalla(v) {
  try {
    const info = await api().InfoRimozione(v.id);
    const i = info.installato;
    let corpo = `<strong>${esc(v.nome)}</strong>` + tr(" viene tolto dal computer", " is removed from the computer", " se quita del equipo");
    if (i.tipo === "installatore") {
      corpo += tr(`: lo fa il suo disinstallatore, che CentralHub avvia. Se apre una finestra, va seguita.`, `: its own uninstaller does it, and CentralHub starts it. If it opens a window, follow it.`, `: lo hace su propio desinstalador, que CentralHub inicia. Si abre una ventana, hay que seguirla.`);
    } else if (i.tipo === "deb") {
      corpo += tr(`, con apt: il sistema chiederà i permessi di amministratore.`, `, with apt: the system will ask for administrator rights.`, `, con apt: el sistema pedirá permisos de administrador.`);
    } else if (i.tipo === "pkg") {
      corpo += tr(`: CentralHub toglie i file che il pacchetto ha installato (il sistema chiederà la password di amministratore) e poi lo fa dimenticare al sistema.`, `: CentralHub removes the files the package installed (the system will ask for the administrator password) and then makes the system forget it.`, `: CentralHub quita los archivos que instaló el paquete (el sistema pedirá la contraseña de administrador) y después hace que el sistema lo olvide.`) + `<span class="path">${esc(i.percorso || "")}</span>`;
    } else {
      corpo += tr(`, con la sua voce nel menu dei programmi.`, `, with its entry in the programs menu.`, `, con su entrada en el menú de programas.`) + `<span class="path">${esc(i.percorso)}</span>`;
      if (i.ambito === "sistema" && stato.panoramica.sistema !== "darwin") corpo += tr(`È installato per tutto il computer: il sistema chiederà i permessi di amministratore. `, `It is installed for the whole computer: the system will ask for administrator rights. `, `Está instalado para todo el equipo: el sistema pedirá permisos de administrador. `);
    }
    if (!i.nostro) corpo += tr(` Non l'ha installato CentralHub.`, ` CentralHub did not install it.`, ` No lo instaló CentralHub.`);
    // dopo il riquadro del percorso basta un a capo; dopo una frase ne servono due
    const stacco = corpo.endsWith("</span>") ? "<br>" : "<br><br>";
    if (info.dati.length > 0) {
      corpo += stacco + tr(`Sul computer ci sono anche le sue impostazioni e i suoi dati:`, `The computer also holds its settings and data:`, `En el equipo también están sus ajustes y sus datos:`) +
        info.dati.map((d) => `<span class="path">${esc(d)}</span>`).join("") +
        `<label class="switch-row"><span>${tr("Sposta nel cestino anche impostazioni e dati", "Also move settings and data to the trash", "Mover a la papelera también ajustes y datos")}</span><input type="checkbox" id="dis-dati" /><i></i></label>` +
        tr(`Se non lo attivi restano dove sono, e reinstallando il programma li ritrovi.`, `If you do not turn it on they stay where they are, and you find them again if you reinstall the program.`, `Si no lo activas se quedan donde están, y al reinstalar el programa los vuelves a encontrar.`);
    } else {
      corpo += stacco + tr(`Non ho trovato impostazioni o dati di questo programma da togliere.`, `I found no settings or data of this program to remove.`, `No he encontrado ajustes ni datos de este programa que quitar.`);
    }
    corpo += `<br><br>` + tr(`Il repository resta nella lista di CentralHub.`, `The repository stays in the CentralHub list.`, `El repositorio sigue en la lista de CentralHub.`);
    if (!await conferma(tr("Disinstallare " + v.nome + "?", "Uninstall " + v.nome + "?", "¿Desinstalar " + v.nome + "?"), corpo, tr("Disinstalla", "Uninstall", "Desinstalar"))) return;
    const dati = $("dis-dati");
    await api().Disinstalla(v.id, !!(dati && dati.checked));
  } catch (e) { barra(messaggio(e), true); }
}

async function scegliCartellaArchivio(v) {
  try {
    const d = await api().ScegliCartella(tr("Cartella d'archivio di ", "Archive folder of ", "Carpeta de archivo de ") + v.nome, v.cartellaArchivio);
    if (d) await imposta(v, { cartellaArchivio: d });
  } catch (e) { barra(messaggio(e), true); }
}

async function rimuovi(v) {
  const ok = await conferma(tr("Togliere il repository?", "Remove the repository?", "¿Quitar el repositorio?"),
    tr(`<strong>${esc(v.nome)}</strong> viene tolto dalla lista di CentralHub. Dal disco non si cancella niente: le release archiviate e il programma installato restano dove sono.`,
      `<strong>${esc(v.nome)}</strong> is removed from the CentralHub list. Nothing is deleted from the disk: the archived releases and the installed program stay where they are.`,
      `<strong>${esc(v.nome)}</strong> se quita de la lista de CentralHub. No se borra nada del disco: las versiones archivadas y el programa instalado se quedan donde están.`),
    tr("Togli dalla lista", "Remove from the list", "Quitar de la lista"));
  if (!ok) return;
  try {
    await api().RimuoviRepo(v.id);
    stato.repo.delete(v.id);
    stato.ordine = stato.ordine.filter((i) => i !== v.id);
    ridisegna();
  } catch (e) { barra(messaggio(e), true); }
}

function mostraAzioni(scheda, aperte) {
  scheda.querySelector(".secondarie").hidden = !aperte;
  scheda.querySelector(".altre").setAttribute("aria-expanded", String(aperte));
}

$("lista").addEventListener("keydown", (ev) => {
  const scheda = ev.target.closest(".card");
  if (ev.key !== "Escape" || !scheda || scheda.querySelector(".secondarie").hidden) return;
  mostraAzioni(scheda, false);
  scheda.querySelector(".altre").focus();
});

$("lista").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-az]");
  if (!b) return;
  const v = stato.repo.get(b.closest(".card").dataset.id);
  if (!v) return;
  const errore = (e) => barra(messaggio(e), true);
  switch (b.dataset.az) {
    case "altre": mostraAzioni(b.closest(".card"), b.getAttribute("aria-expanded") !== "true"); break;
    case "aggiorna": aggiorna(v); break;
    case "archivia": api().Archivia(v.id).catch(errore); break;
    case "cartella-archivio": scegliCartellaArchivio(v); break;
    case "annulla": api().Annulla(v.id); break;
    case "apri": api().ApriCartella(stato.modo === "archivio" ? v.cartellaArchivio : cartellaDi(v.installato.percorso)).catch(errore); break;
    case "segui": imposta(v, { aggiorna: !v.aggiorna }).catch(errore); break;
    case "disinstalla": disinstalla(v); break;
    case "modifica": apriRepo(v); break;
    case "rimuovi": rimuovi(v); break;
    case "controlla": api().Controlla(v.id); break;
    case "repo": api().VaiAlRepo(v.id).catch(errore); break;
    case "novita": mostraNovita(v); break;
  }
});

// cartellaDi restituisce la cartella che contiene un percorso.
function cartellaDi(p) {
  const i = Math.max(p.lastIndexOf("/"), p.lastIndexOf("\\"));
  return i > 0 ? p.slice(0, i) : p;
}

$("modo").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-modo]");
  if (!b) return;
  stato.modo = b.dataset.modo;
  localStorage.setItem("modo", stato.modo);
  ridisegna();
});
// aggiornaTutti: prima di partire fa le domande che servono per i programmi
// seguiti e non ancora installati: dove installarli, se non è mai stato
// scelto, e quale pacchetto, se la release ne ha più d'uno adatto. Quelli
// partono subito, uno per uno; se per uno si rinuncia, quel programma si
// salta e gli altri proseguono.
async function aggiornaTutti() {
  const daChiarire = [...stato.repo.values()].filter((v) =>
    v.aggiorna && !v.installato.presente && (!v.ambito || v.scelta) && v.installabile !== "no" && !v.fase);
  try {
    for (const v of daChiarire) {
      if (v.scelta) { await aggiorna(v); continue; }
      const ambito = await chiediAmbito(v);
      if (ambito) await imposta(v, { ambito });
    }
    await api().AggiornaTutti();
  } catch (e) { barra(messaggio(e), true); }
}

$("btn-tutti").addEventListener("click", () => (stato.modo === "archivio" ? api().ArchiviaTutti() : aggiornaTutti()));
$("btn-controlla").addEventListener("click", () => api().ControllaTutti());
$("cerca").addEventListener("input", () => { stato.cerca = $("cerca").value; disegnaLista(); });
$("filtro-agg").addEventListener("click", () => {
  stato.soloAgg = !stato.soloAgg;
  $("filtro-agg").classList.toggle("active", stato.soloAgg);
  disegnaLista();
});

// mostraNovita apre le note dell'ultima release, come testo semplice (sono
// scritte da altri: niente HTML e niente link cliccabili).
async function mostraNovita(v) {
  try {
    const n = await api().Novita(v.id);
    $("nov-titolo").textContent = v.nome + " · " + (n.nome || n.tag);
    $("nov-testo").textContent = n.testo || tr("Questa release non ha note.", "This release has no notes.", "Esta versión no tiene notas.");
    $("dlg-novita").hidden = false;
  } catch (e) { barra(messaggio(e), true); }
}
$("nov-chiudi").addEventListener("click", () => { $("dlg-novita").hidden = true; });

// ---- licenze ---------------------------------------------------------------------
// Si aprono con il clic sul numero di versione (e, su macOS, dal menu «Informazioni su CentralHub e licenze…»). I testi sono incorporati
// nel programma: funzionano senza rete. I gruppi sono chiusi di serie; ogni componente ha la sua riga e il suo testo.
const licenze = { aperti: new Set(), catalogo: null };

function disegnaLicenze() {
  const c = licenze.catalogo, box = $("lic-elenco");
  box.textContent = "";
  c.gruppi.forEach((g, i) => {
    const gr = document.createElement("div"); gr.className = "lic-gruppo";
    const aperto = licenze.aperti.has(i);
    const t = document.createElement("button"); t.type = "button"; t.className = "lic-testa";
    const fr = document.createElement("span"); fr.className = "freccia"; fr.textContent = aperto ? "▼" : "▶";
    const ti = document.createElement("span"); ti.textContent = g.titolo;
    const n = document.createElement("span"); n.className = "conta"; n.textContent = g.voci.length;
    t.append(fr, ti, n);
    t.addEventListener("click", () => { if (licenze.aperti.has(i)) licenze.aperti.delete(i); else licenze.aperti.add(i); disegnaLicenze(); });
    gr.append(t);
    if (aperto) g.voci.forEach((v) => {
      const r = document.createElement("div"); r.className = "lic-riga"; r.title = v.come || "";
      const nome = document.createElement("span"); nome.className = "nome"; nome.textContent = v.nome;
      const tipo = document.createElement("span"); tipo.className = "tipo"; tipo.textContent = v.licenza;
      const b = document.createElement("button"); b.type = "button"; b.className = "btn ghost"; b.textContent = tr("Leggi", "Read", "Leer");
      b.addEventListener("click", () => leggiLicenza(v));
      r.append(nome, tipo, b); gr.append(r);
    });
    box.append(gr);
  });
}

async function leggiLicenza(v) {
  try {
    const testo = await api().TestoLicenza(v.k);
    $("lic-voce").textContent = v.nome + " · " + v.licenza;
    $("lic-testo").textContent = testo;
    $("lic-elenco").hidden = true; $("lic-nota").hidden = true; $("lic-lettura").hidden = false;
  } catch (e) { barra(messaggio(e), true); }
}

async function apriLicenze() {
  try {
    licenze.catalogo = await api().Licenze();
    $("lic-titolo").textContent = "CentralHub " + licenze.catalogo.versione + " · " + tr("Licenze", "Licenses", "Licencias");
    $("lic-nota").textContent = licenze.catalogo.raccolta
      ? tr("Qui sono i testi di licenza di tutto ciò che sta dentro CentralHub. Aprendo un gruppo vedi i componenti; «Leggi» mostra il testo intero. Non serve la rete.", "Here are the license texts of everything inside CentralHub. Opening a group shows its components; “Read” shows the full text. No network needed.", "Aquí están los textos de licencia de todo lo que hay dentro de CentralHub. Al abrir un grupo ves los componentes; «Leer» muestra el texto completo. No hace falta red.")
      : tr("Questa copia è stata compilata a mano senza la raccolta delle licenze: ne mostra solo una parte.", "This copy was built by hand without the license collection: it shows only a part.", "Esta copia se compiló a mano sin la recopilación de licencias: muestra solo una parte.");
    $("lic-nota").hidden = false; $("lic-elenco").hidden = false; $("lic-lettura").hidden = true;
    disegnaLicenze();
    $("dlg-licenze").hidden = false;
  } catch (e) { barra(messaggio(e), true); }
}
$("versione").addEventListener("click", apriLicenze);
$("lic-indietro").addEventListener("click", () => { $("lic-lettura").hidden = true; $("lic-elenco").hidden = false; $("lic-nota").hidden = false; });
$("lic-chiudi").addEventListener("click", () => { $("dlg-licenze").hidden = true; });

// ---- finestra del repository -------------------------------------------------

function mostraAmbito() {
  document.querySelectorAll("#repo-ambito button").forEach((b) => b.classList.toggle("active", b.dataset.ambito === stato.ambito));
}

function mostraChiave() {
  const priv = $("repo-privato").checked;
  $("repo-campo-chiave").hidden = !priv;
  const v = stato.inModifica ? stato.repo.get(stato.inModifica) : null;
  $("repo-chiave-nota").textContent = v && v.conChiave
    ? tr("C'è già una chiave salvata: lasciala vuota per tenerla, scrivine una per sostituirla.", "A key is already saved: leave it empty to keep it, type one to replace it.", "Ya hay una clave guardada: déjalo vacío para mantenerla, escribe una para sustituirla.")
    : tr("Si salva solo su questo computer, in un file che puoi leggere solo tu. Non viene mai mostrata.", "It is saved only on this computer, in a file that only you can read. It is never shown.", "Se guarda solo en este equipo, en un archivo que solo tú puedes leer. Nunca se muestra.");
}

function apriRepo(v) {
  stato.inModifica = v ? v.id : null;
  $("repo-titolo").textContent = v ? v.nome : tr("Nuovo repository", "New repository", "Nuevo repositorio");
  $("repo-repo").value = v ? v.repo : "";
  $("repo-nome").value = v ? v.nome : "";
  $("repo-privato").checked = v ? v.privato : false;
  $("repo-firma").checked = v ? v.pretendiFirma : false;
  $("repo-chiave").value = "";
  mostraChiave();
  $("repo-tag").value = v ? v.tag : (stato.tag || "");
  $("repo-cartella").value = v ? v.cartellaArchivio : "";
  $("repo-aggiorna").checked = v ? v.aggiorna : false;
  stato.pacchetti = v ? [...(v.pacchettiArchivio || [])] : [];
  $("repo-tieni").value = v && v.tieniVersioni > 0 ? v.tieniVersioni : "";
  mostraPacchetti();
  mostraTieni();
  $("repo-asset").value = v ? (v.asset || "") : "";
  stato.ambito = v ? v.ambito : "";
  mostraAmbito();
  $("repo-errore").hidden = true;
  $("dlg-repo").hidden = false;
  // chi arriva da «Aggiungi la chiave…» vuole scrivere la chiave
  (v && v.manca ? $("repo-chiave") : $("repo-repo")).focus();
}

$("repo-privato").addEventListener("change", mostraChiave);
$("btn-aggiungi").addEventListener("click", () => apriRepo(null));
$("repo-annulla").addEventListener("click", () => { $("dlg-repo").hidden = true; });
$("repo-ambito").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-ambito]");
  if (!b) return;
  stato.ambito = stato.ambito === b.dataset.ambito ? "" : b.dataset.ambito; // un secondo clic toglie la scelta
  mostraAmbito();
});
$("repo-scegli").addEventListener("click", async () => {
  try {
    const d = await api().ScegliCartella(tr("Cartella d'archivio", "Archive folder", "Carpeta de archivo"), $("repo-cartella").value);
    if (d) $("repo-cartella").value = d;
  } catch (e) { /* finestra chiusa */ }
});
$("repo-salva").addEventListener("click", async () => {
  const privato = $("repo-privato").checked;
  const errore = (testo) => { $("repo-errore").textContent = testo; $("repo-errore").hidden = false; };
  const tieniTesto = $("repo-tieni").value.trim();
  const tieni = tieniTesto === "" ? 0 : Number(tieniTesto);
  if (!Number.isInteger(tieni) || tieni < 0 || tieni > 1000) {
    errore(tr("Le versioni da tenere vanno da 1 a 1000 (vuoto = tienile tutte).", "The versions to keep go from 1 to 1000 (empty = keep all).", "Las versiones que conservar van de 1 a 1000 (vacío = conservarlas todas)."));
    return;
  }
  const l = {
    tag: $("repo-tag").value, cartellaArchivio: $("repo-cartella").value, aggiorna: $("repo-aggiorna").checked, ambito: stato.ambito,
    pacchettiArchivio: stato.pacchetti, tieniVersioni: tieni,
  };
  try {
    // prima di salvare un limite più stretto si dice cosa finirebbe nel Cestino alla prossima archiviazione
    const v0 = stato.inModifica ? stato.repo.get(stato.inModifica) : null;
    if (v0 && tieni > 0 && tieni !== (v0.tieniVersioni || 0) && v0.cartellaArchivio && v0.cartellaArchivio === l.cartellaArchivio) {
      const da = await api().AnteprimaPotatura(v0.id, tieni);
      if (da.length > 0) {
        const elenco = da.slice(0, 8).map((d) => `<span class="path">${esc(d)}</span>`).join("") +
          (da.length > 8 ? tr(`…e altre ${da.length - 8}`, `…and ${da.length - 8} more`, `…y ${da.length - 8} más`) : "");
        const ok = await conferma(tr("Pulire l'archivio?", "Clean the archive?", "¿Limpiar el archivo?"),
          tr(`Si tengono le <strong>${tieni}</strong> versioni più recenti, più quella installata. Alla prossima archiviazione di <strong>${esc(v0.nome)}</strong> queste <strong>${da.length}</strong> vanno nel Cestino (non si cancellano):`,
            `The <strong>${tieni}</strong> newest versions are kept, plus the installed one. At the next archiving of <strong>${esc(v0.nome)}</strong> these <strong>${da.length}</strong> go to the Trash (they are not deleted):`,
            `Se conservan las <strong>${tieni}</strong> versiones más recientes, más la instalada. En el próximo archivado de <strong>${esc(v0.nome)}</strong> estas <strong>${da.length}</strong> van a la Papelera (no se borran):`) + elenco,
          tr("Salva", "Save", "Guardar"));
        if (!ok) return;
      }
    }
    const nuova = await api().SalvaRepo(Object.assign({
      id: stato.inModifica || "", nome: $("repo-nome").value, repo: $("repo-repo").value, asset: $("repo-asset").value,
      privato, pretendiFirma: $("repo-firma").checked, token: privato ? $("repo-chiave").value : "",
    }, l));
    $("repo-chiave").value = "";
    metti(nuova);
    $("dlg-repo").hidden = true;
    ridisegna();
    api().Controlla(nuova.id);
  } catch (e) {
    $("repo-errore").textContent = messaggio(e);
    $("repo-errore").hidden = false;
  }
});


// ---- pacchetti da archiviare e pulizia dell'archivio ----------------------------------

function mostraPacchetti() {
  const n = stato.pacchetti.length;
  $("repo-pacchetti").value = n === 0
    ? tr("tutti i file della release", "all the files of the release", "todos los archivos de la versión")
    : n === 1 ? tr("1 file scelto", "1 file chosen", "1 archivo elegido") : n + tr(" file scelti", " files chosen", " archivos elegidos");
  const nuovo = !stato.inModifica;
  $("repo-pacchetti-scegli").disabled = nuovo;
  $("repo-pacchetti-nota").hidden = !nuovo;
  $("repo-pacchetti-nota").textContent = tr("Salva prima il repository: poi potrai scegliere i file.", "Save the repository first: then you can choose the files.", "Guarda primero el repositorio: después podrás elegir los archivos.");
}

function mostraTieni() {
  $("repo-tieni-nota").textContent = tr("Si tengono sempre la versione installata e quella appena archiviata. Prima di salvare un limite nuovo ti dico cosa finirebbe nel Cestino.",
    "The installed version and the one just archived are always kept. Before saving a new limit I tell you what would go to the Trash.",
    "Siempre se conservan la versión instalada y la recién archivada. Antes de guardar un límite nuevo te digo qué iría a la Papelera.");
}

// scegliPacchetti apre l'elenco dei file dell'ultima release (pacchetti e sorgenti) con una casella ciascuno.
// La scelta si salva per «forma» (nome senza numero di versione): vale anche per le release future.
async function scegliPacchetti() {
  if (!stato.inModifica) return;
  const v = stato.repo.get(stato.inModifica);
  const erroreRepo = (e) => { $("repo-errore").textContent = messaggio(e); $("repo-errore").hidden = false; };
  let el;
  try { el = await api().PacchettiDaArchiviare(stato.inModifica); } catch (e) { erroreRepo(e); return; }
  const viste = new Set();
  const forme = (el.pacchetti || []).filter((p) => !viste.has(p.forma) && viste.add(p.forma));
  if (forme.length === 0) {
    erroreRepo(tr("L'ultima release non ha file da archiviare.", "The latest release has no files to archive.", "La última versión no tiene archivos que archivar."));
    return;
  }
  $("repo-errore").hidden = true;
  const scelti = new Set(stato.pacchetti.length ? stato.pacchetti : forme.map((p) => p.forma));
  $("pac-titolo").textContent = tr("Pacchetti da archiviare", "Packages to archive", "Paquetes a archivar") + (v ? " · " + v.nome : "");
  $("pac-errore").hidden = true;
  const disegna = () => {
    $("pac-elenco").replaceChildren(...forme.map((p) => {
      const r = document.createElement("label");
      r.className = "switch-row";
      const sp = document.createElement("span");
      sp.textContent = p.nome;
      const em = document.createElement("em");
      em.textContent = [p.sorgente ? tr("sorgenti", "sources", "fuentes") : "", p.dimensione > 0 ? dimensione(p.dimensione) : ""].filter(Boolean).join(" · ");
      sp.append(em);
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = scelti.has(p.forma);
      cb.addEventListener("change", () => { if (cb.checked) scelti.add(p.forma); else scelti.delete(p.forma); $("pac-errore").hidden = true; });
      r.append(sp, cb, document.createElement("i"));
      return r;
    }));
  };
  const chiudi = () => { $("dlg-pacchetti").hidden = true; $("pac-ok").onclick = $("pac-annulla").onclick = $("pac-tutti").onclick = null; };
  $("pac-tutti").onclick = () => { forme.forEach((p) => scelti.add(p.forma)); disegna(); };
  $("pac-annulla").onclick = chiudi;
  $("pac-ok").onclick = () => {
    if (scelti.size === 0) {
      $("pac-errore").textContent = tr("Scegli almeno un file.", "Choose at least one file.", "Elige al menos un archivo.");
      $("pac-errore").hidden = false;
      return;
    }
    stato.pacchetti = scelti.size === forme.length ? [] : forme.filter((p) => scelti.has(p.forma)).map((p) => p.forma);
    mostraPacchetti();
    chiudi();
  };
  disegna();
  $("dlg-pacchetti").hidden = false;
}
$("repo-pacchetti-scegli").addEventListener("click", scegliPacchetti);

// ---- lingua ---------------------------------------------------------------------------

function traduciTutto() {
  traduciStatico();
  $("vuoto-hint").innerHTML = tr("Premi <strong>Aggiungi repository</strong> e indica un repository di GitHub.", "Press <strong>Add repository</strong> and give a GitHub repository.", "Pulsa <strong>Añadir repositorio</strong> e indica un repositorio de GitHub.");
  mostraTieni();
  mostraPacchetti();
  if (stato.panoramica) ricarica().catch((e) => barra(messaggio(e), true));
}

$("lingue").addEventListener("click", (ev) => {
  const b = ev.target.closest("button[data-lingua]");
  if (!b || b.dataset.lingua === lingua) return;
  lingua = b.dataset.lingua;
  localStorage.setItem("lingua", lingua);
  traduciTutto();
});

// ---- importa, esporta, registro ----------------------------------------------

// Esportare chiede se mettere nel file anche le chiavi: due pulsanti, nessuno
// preselezionato.
$("btn-esporta").addEventListener("click", () => {
  // le chiavi si contano dai repository che si vedono: il conteggio della panoramica si aggiorna solo all'avvio
  const n = [...stato.repo.values()].filter((v) => v.conChiave).length;
  $("esp-corpo").innerHTML = tr("Il file JSON contiene i repository, i tag e le impostazioni.", "The JSON file contains the repositories, tags and settings.", "El archivo JSON contiene los repositorios, las etiquetas y los ajustes.") +
    (n > 0
      ? tr(`<br><br>Hai ${n === 1 ? "una chiave" : n + " chiavi"} di accesso. <strong>Con le chiavi</strong> il file è un backup completo, ma chiunque lo legga può usarle: va tenuto come una password. <strong>Senza le chiavi</strong> c'è tutto il resto, e chi lo importa vede quali repository ne chiedono una.`,
          `<br><br>You have ${n === 1 ? "one access key" : n + " access keys"}. <strong>With the keys</strong> the file is a complete backup, but anyone who reads it can use them: keep it like a password. <strong>Without the keys</strong> everything else is there, and whoever imports it sees which repositories need one.`,
          `<br><br>Tienes ${n === 1 ? "una clave" : n + " claves"} de acceso. <strong>Con las claves</strong> el archivo es una copia completa, pero cualquiera que lo lea puede usarlas: hay que guardarlo como una contraseña. <strong>Sin las claves</strong> está todo lo demás, y quien lo importe ve qué repositorios piden una.`)
      : tr(`<br><br>Non hai salvato nessuna chiave di accesso: il file non ne conterrà.`, `<br><br>You have saved no access key: the file will contain none.`, `<br><br>No has guardado ninguna clave de acceso: el archivo no tendrá ninguna.`));
  $("esp-con").disabled = n === 0;
  $("dlg-esporta").hidden = false;
});
$("esp-annulla").addEventListener("click", () => { $("dlg-esporta").hidden = true; });
async function esporta(conChiavi) {
  $("dlg-esporta").hidden = true;
  try {
    const f = await api().Esporta(conChiavi);
    if (f) barra(tr("Configurazione esportata ", "Configuration exported ", "Configuración exportada ") + (conChiavi ? tr("con le chiavi", "with the keys", "con las claves") : tr("senza le chiavi", "without the keys", "sin las claves")) + tr(" in ", " to ", " en ") + f);
  } catch (e) { barra(messaggio(e), true); }
}
$("esp-senza").addEventListener("click", () => esporta(false));
$("esp-con").addEventListener("click", () => esporta(true));

$("btn-importa").addEventListener("click", async () => {
  const ok = await conferma(tr("Importare una configurazione?", "Import a configuration?", "¿Importar una configuración?"),
    tr("I repository del file vengono <strong>aggiunti</strong> alla lista; quelli già presenti si completano con le impostazioni del file. Non si toglie niente, e una chiave che hai già resta se il file non ne porta una. I repository privati senza chiave compaiono subito, con l'avviso che manca. Della configurazione attuale resta una copia accanto al suo file (<strong>config.json.bak</strong>).",
      "The repositories in the file are <strong>added</strong> to the list; those already present are completed with the settings in the file. Nothing is removed, and a key you already have stays if the file carries none. Private repositories without a key appear immediately, with a notice that the key is missing. A copy of the current configuration stays next to its file (<strong>config.json.bak</strong>).",
      "Los repositorios del archivo se <strong>añaden</strong> a la lista; los que ya están se completan con los ajustes del archivo. No se quita nada, y una clave que ya tienes se mantiene si el archivo no trae una. Los repositorios privados sin clave aparecen enseguida, con el aviso de que falta. De la configuración actual queda una copia junto a su archivo (<strong>config.json.bak</strong>)."),
    tr("Scegli il file…", "Choose the file…", "Elegir el archivo…"));
  if (!ok) return;
  try {
    const u = await api().Importa();
    if (!u) return;
    await ricarica();
    const parti = [];
    if (u.aggiunti) parti.push(u.aggiunti === 1 ? tr("aggiunto un repository", "added one repository", "añadido un repositorio") : tr("aggiunti " + u.aggiunti + " repository", "added " + u.aggiunti + " repositories", "añadidos " + u.aggiunti + " repositorios"));
    if (u.aggiornati) parti.push(u.aggiornati === 1 ? tr("completato uno già presente", "completed one already present", "completado uno ya presente") : tr("completati " + u.aggiornati + " già presenti", "completed " + u.aggiornati + " already present", "completados " + u.aggiornati + " ya presentes"));
    if (u.saltati) parti.push(u.saltati + tr(" saltati perché un altro ha lo stesso nome", " skipped because another has the same name", " omitidos porque otro tiene el mismo nombre"));
    let testo = parti.length ? parti.join(", ") : tr("nessun repository nel file", "no repository in the file", "ningún repositorio en el archivo");
    testo = testo[0].toUpperCase() + testo.slice(1);
    if (u.senzaChiave) testo += ". " + (u.senzaChiave === 1 ? tr("Uno è privato e senza chiave", "One is private and has no key", "Uno es privado y sin clave") : u.senzaChiave + tr(" sono privati e senza chiave", " are private and have no key", " son privados y sin clave")) + tr(": aggiungila da «Aggiungi la chiave…».", ": add it from “Add the key…”.", ": añádela desde «Añadir la clave…».");
    barra(testo);
    api().ControllaTutti();
  } catch (e) { barra(messaggio(e), true); }
});

function registro(aperto) { $("log-panel").hidden = !aperto; }
$("btn-log").addEventListener("click", () => registro($("log-panel").hidden));
$("btn-log-chiudi").addEventListener("click", () => registro(false));
$("btn-log-pulisci").addEventListener("click", () => { $("log-body").textContent = ""; });

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("dlg-conferma").hidden) $("conf-annulla").click();
  else if (!$("dlg-pacchetti").hidden) $("pac-annulla").click();
  else if (!$("dlg-esporta").hidden) $("esp-annulla").click();
  else if (!$("dlg-installa").hidden) $("inst-annulla").click();
  else if (!$("dlg-ambito").hidden) $("ambito-annulla").click();
  else if (!$("dlg-licenze").hidden) { if (!$("lic-lettura").hidden) $("lic-indietro").click(); else $("lic-chiudi").click(); }
  else if (!$("dlg-repo").hidden) $("dlg-repo").hidden = true;
});

// Un file lasciato cadere sulla finestra non deve sostituire l'interfaccia.
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

// Autoverifica di CentralHub (internal/autoverifica): parte dopo il primo disegno
// e non blocca niente. Se i file sono diversi dall'originale compare anche un avviso.
async function mostraAutoverifica() {
  try {
    const s = await api().AutoverificaProgramma();
    const el = $("integrita");
    el.textContent = s.titolo;
    el.title = s.dettaglio || s.titolo;
    el.dataset.esito = s.esito;
    el.hidden = false;
    if (s.esito === "diversi" || s.esito === "firma_non_valida") {
      barra(s.titolo + ". " + (s.dettaglio || ""), true);
    }
  } catch (e) { /* nessuna riga: verifica non disponibile */ }
}

// ---- avvio ---------------------------------------------------------------------

async function avvia() {
  traduciTutto();
  window.runtime.EventsOn("repo", (v) => { metti(v); ridisegna(v.id); });
  window.runtime.EventsOn("log", riga);
  window.runtime.EventsOn("apri-licenze", apriLicenze);
  await ricarica();
  // All'apertura: c'è qualcosa da aggiornare? Solo se l'ultimo controllo è
  // di più di un'ora fa (quelli pubblici sempre: il sito non conta); «Controlla» lo fa sempre.
  api().ControllaAllApertura();
  api().VerificaIntegrita();
  setTimeout(mostraAutoverifica, 600);
}

avvia().catch((e) => barra(tr("Avvio non riuscito: ", "Start failed: ", "Fallo al arrancar: ") + messaggio(e), true));
