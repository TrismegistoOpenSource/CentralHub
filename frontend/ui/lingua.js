// SPDX-License-Identifier: MIT

"use strict";

// Lingue dell'interfaccia: italiano (di serie), inglese, spagnolo.
// - tr(it, en, es) sceglie il testo nella lingua attuale (per i testi disegnati da app.js);
// - DIZIONARIO traduce i testi fissi di index.html (chiave = testo italiano, senza spazi ai bordi).
// I messaggi che arrivano dal lato Go (errori, registro, esiti) restano in italiano.
const LINGUE = ["it", "en", "es"];
const LOCALI = { it: "it-IT", en: "en-GB", es: "es-ES" };

let lingua = (() => {
  const s = localStorage.getItem("lingua");
  if (LINGUE.includes(s)) return s;
  const n = (navigator.language || "it").slice(0, 2).toLowerCase();
  return LINGUE.includes(n) ? n : "it";
})();

function tr(it, en, es) {
  return lingua === "en" ? en : lingua === "es" ? es : it;
}
const loc = () => LOCALI[lingua];

const DIZIONARIO = {
  "Informazioni e licenze": ["Information and licenses", "Información y licencias"],
  "Aggiunge alla lista i repository di un file JSON (con le loro chiavi, se il file le contiene)": ["Adds to the list the repositories of a JSON file (with their keys, if the file contains them)", "Añade a la lista los repositorios de un archivo JSON (con sus claves, si el archivo las contiene)"],
  "Esporta repository, tag e impostazioni in un file JSON, con o senza le chiavi di accesso": ["Exports repositories, tags and settings to a JSON file, with or without the access keys", "Exporta repositorios, etiquetas y ajustes a un archivo JSON, con o sin las claves de acceso"],
  "Mostra o nascondi il registro": ["Show or hide the log", "Mostrar u ocultar el registro"],
  "Importa": ["Import", "Importar"],
  "Esporta": ["Export", "Exportar"],
  "Registro": ["Log", "Registro"],
  "Lingua": ["Language", "Idioma"],
  "Installa e aggiorna i programmi su questo computer": ["Installs and updates programs on this computer", "Instala y actualiza programas en este equipo"],
  "Scarica tutti i pacchetti di ogni release in una cartella": ["Downloads all packages of every release into a folder", "Descarga todos los paquetes de cada versión en una carpeta"],
  "Aggiornamenti": ["Updates", "Actualizaciones"],
  "Archiviazione": ["Archive", "Archivo"],
  "Aggiorna tutti": ["Update all", "Actualizar todos"],
  "Cerca…": ["Search…", "Buscar…"],
  "Filtra per nome, repository o tag": ["Filter by name, repository or tag", "Filtrar por nombre, repositorio o etiqueta"],
  "Da aggiornare": ["To update", "Por actualizar"],
  "Mostra solo i repository con una release più nuova di quella installata o archiviata": ["Shows only repositories with a release newer than the installed or archived one", "Muestra solo los repositorios con una versión más nueva que la instalada o archivada"],
  "Controlla": ["Check", "Comprobar"],
  "Chiede di nuovo a GitHub l'ultima release di ogni repository": ["Asks GitHub again for the latest release of every repository", "Vuelve a pedir a GitHub la última versión de cada repositorio"],
  "Aggiungi repository": ["Add repository", "Añadir repositorio"],
  "Nessun repository.": ["No repositories.", "Ningún repositorio."],
  "Pulisci": ["Clear", "Limpiar"],
  "Chiudi": ["Close", "Cerrar"],
  "Pronto": ["Ready", "Listo"],
  "Repository di GitHub": ["GitHub repository", "Repositorio de GitHub"],
  "(proprietario/nome, o l'indirizzo copiato dal browser)": ["(owner/name, or the address copied from the browser)", "(propietario/nombre, o la dirección copiada del navegador)"],
  "Nome": ["Name", "Nombre"],
  "(vuoto = nome del repository)": ["(empty = repository name)", "(vacío = nombre del repositorio)"],
  "Repository privato": ["Private repository", "Repositorio privado"],
  "(serve una chiave di accesso)": ["(needs an access key)", "(necesita una clave de acceso)"],
  "Rifiuta le release non firmate": ["Refuse unsigned releases", "Rechazar las versiones sin firmar"],
  "(la firma si controlla sempre; qui si pretende anche che ci sia. Si accende da sola appena CentralHub vede una release firmata di questo repository)": ["(the signature is always checked; here its presence is also required. It turns on by itself as soon as CentralHub sees a signed release of this repository)", "(la firma se comprueba siempre; aquí además se exige que exista. Se activa sola en cuanto CentralHub ve una versión firmada de este repositorio)"],
  "Chiave di accesso": ["Access key", "Clave de acceso"],
  "(token GitHub in sola lettura, meglio uno solo per questo repository)": ["(read-only GitHub token, preferably one only for this repository)", "(token de GitHub de solo lectura, mejor uno solo para este repositorio)"],
  "Tag": ["Tag", "Etiqueta"],
  "(per raggruppare i repository nella lista)": ["(to group repositories in the list)", "(para agrupar los repositorios en la lista)"],
  "Archiviazione: cartella": ["Archive: folder", "Archivo: carpeta"],
  "(una sottocartella per ogni release; vuota = non si archivia)": ["(one subfolder per release; empty = no archiving)", "(una subcarpeta por versión; vacía = no se archiva)"],
  "Pacchetti da archiviare": ["Packages to archive", "Paquetes a archivar"],
  "(vale anche per le release future)": ["(it also applies to future releases)", "(vale también para las versiones futuras)"],
  "Versioni da tenere in archivio": ["Versions to keep in the archive", "Versiones que conservar en el archivo"],
  "(vuoto = tienile tutte; le più vecchie vanno nel Cestino, mai cancellate)": ["(empty = keep all; older ones go to the Trash, never deleted)", "(vacío = conservarlas todas; las más antiguas van a la Papelera, nunca se borran)"],
  "Spunta i file che vuoi nell'archivio. La scelta vale anche per le release future: il numero di versione nel nome non conta.": ["Tick the files you want in the archive. The choice also applies to future releases: the version number in the name does not matter.", "Marca los archivos que quieres en el archivo. La elección vale también para las versiones futuras: el número de versión del nombre no cuenta."],
  "Tutti": ["All", "Todos"],
  "Fatto": ["Done", "Hecho"],
  "Scegli…": ["Choose…", "Elegir…"],
  "Update: tieni aggiornato questo programma": ["Update: keep this program up to date", "Update: mantener actualizado este programa"],
  "Dove installarlo su questo computer": ["Where to install it on this computer", "Dónde instalarlo en este equipo"],
  "Solo per me": ["Only for me", "Solo para mí"],
  "Per tutto il computer": ["For the whole computer", "Para todo el equipo"],
  "Pacchetto da installare": ["Package to install", "Paquete a instalar"],
  "(facoltativo: CentralHub lo riconosce da solo dal nome)": ["(optional: CentralHub recognizes it by itself from the name)", "(opcional: CentralHub lo reconoce solo por el nombre)"],
  "per esempio *-Linux-x86_64.AppImage": ["for example *-Linux-x86_64.AppImage", "por ejemplo *-Linux-x86_64.AppImage"],
  "Annulla": ["Cancel", "Cancelar"],
  "Salva": ["Save", "Guardar"],
  "Esporta la configurazione": ["Export the configuration", "Exportar la configuración"],
  "Senza le chiavi": ["Without the keys", "Sin las claves"],
  "Con le chiavi": ["With the keys", "Con las claves"],
  "Si sceglie una volta per programma; si può cambiare da «Modifica».": ["You choose once per program; you can change it from “Edit”.", "Se elige una vez por programa; se puede cambiar desde «Editar»."],
  "Da dove installare": ["Where to install from", "Desde dónde instalar"],
  "Da GitHub": ["From GitHub", "Desde GitHub"],
  "l'ultima release o quella che scegli": ["the latest release or the one you choose", "la última versión o la que elijas"],
  "Dall'archivio": ["From the archive", "Desde el archivo"],
  "dalla cartella d'archivio, senza rete": ["from the archive folder, without network", "desde la carpeta de archivo, sin red"],
  "Versione": ["Version", "Versión"],
  "Pacchetto": ["Package", "Paquete"],
  "Dove installarlo": ["Where to install it", "Dónde instalarlo"],
  "(si può cambiare da «Modifica»)": ["(you can change it from “Edit”)", "(se puede cambiar desde «Editar»)"],
  "Licenze": ["Licenses", "Licencias"],
  "← Indietro": ["← Back", "← Atrás"],
};

// Le parti di pagina disegnate da app.js si traducono da sole: qui non si toccano.
const ESCLUSI = "#lista, #log-body, #nov-testo, #lic-elenco, #lic-testo, #esp-corpo, #conf-corpo, script, style";

// traduciStatico riscrive i testi fissi della pagina nella lingua attuale. Ricorda il testo
// italiano originale di ogni nodo, così si può tornare indietro o passare da una lingua all'altra.
function traduciStatico() {
  const da = (it) => {
    const m = DIZIONARIO[it];
    return !m ? it : lingua === "en" ? m[0] : lingua === "es" ? m[1] : it;
  };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const nodi = [];
  while (w.nextNode()) nodi.push(w.currentNode);
  for (const n of nodi) {
    if (n.parentElement && n.parentElement.closest(ESCLUSI)) continue;
    if (n.__it === undefined) {
      const t = n.nodeValue.trim();
      if (!DIZIONARIO[t]) continue;
      n.__it = n.nodeValue;
    }
    const sorgente = n.__it;
    const t = sorgente.trim();
    n.nodeValue = sorgente.replace(t, da(t));
  }
  document.querySelectorAll("[title], [placeholder]").forEach((el) => {
    if (el.closest("#lista")) return;
    for (const a of ["title", "placeholder"]) {
      if (!el.hasAttribute(a)) continue;
      const k = "it" + a;
      if (el.dataset[k] === undefined) {
        if (!DIZIONARIO[el.getAttribute(a)]) continue;
        el.dataset[k] = el.getAttribute(a);
      }
      el.setAttribute(a, da(el.dataset[k]));
    }
  });
  document.documentElement.lang = lingua;
  document.querySelectorAll("#lingue button").forEach((b) => b.classList.toggle("active", b.dataset.lingua === lingua));
}
