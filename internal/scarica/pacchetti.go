// SPDX-License-Identifier: MIT

package scarica

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"centralhub/internal/github"
)

// nomeMarcaArchivio è un file vuoto che CentralHub scrive in ogni release che archivia. Serve alla potatura: tocca solo cartelle che
// riconosce come proprie, mai altre cartelle che l'utente avesse messo accanto.
const nomeMarcaArchivio = ".centralhub-archivio"

// FormaPacchetto è il nome di un pacchetto senza il numero di versione, così la scelta fatta su una release vale anche per le
// successive: «App-1.2.0-Windows.zip» e «App-1.3.0-Windows.zip» hanno la stessa forma «app-{v}-windows.zip».
func FormaPacchetto(nome, tag string) string {
	f := strings.ToLower(nome)
	senzaV := strings.TrimPrefix(strings.ToLower(tag), "v")
	for _, t := range []string{strings.ToLower(tag), senzaV, NomeCartella(strings.ToLower(tag))} {
		if t != "" {
			f = strings.ReplaceAll(f, t, "{v}")
		}
	}
	return f
}

// Pacchetto è un file di una release che si può archiviare.
type Pacchetto struct {
	Nome       string `json:"nome"`
	Forma      string `json:"forma"`
	Dimensione int64  `json:"dimensione"` // 0 = non nota (archivi dei sorgenti)
	Sorgente   bool   `json:"sorgente"`
}

// ElencoPacchetti dice quali file si archiviano di una release (gli asset e gli archivi dei sorgenti), nell'ordine in cui si scaricano.
func ElencoPacchetti(c *github.Client, repo string, r *github.Release) []Pacchetto {
	elenco, _ := elencoSorgenti(c, repo, r)
	out := make([]Pacchetto, 0, len(elenco))
	for _, s := range elenco {
		out = append(out, Pacchetto{Nome: s.nome, Forma: FormaPacchetto(s.nome, r.Tag), Dimensione: s.dimensione, Sorgente: !s.asset})
	}
	return out
}

// filtra tiene solo i file la cui forma è fra quelle scelte; scelte vuote = tutti.
func filtra(elenco []sorgente, tag string, scelte []string) []sorgente {
	if len(scelte) == 0 {
		return elenco
	}
	voglio := map[string]bool{}
	for _, f := range scelte {
		voglio[f] = true
	}
	var out []sorgente
	for _, s := range elenco {
		if voglio[FormaPacchetto(s.nome, tag)] {
			out = append(out, s)
		}
	}
	return out
}

// ---- potatura ----------------------------------------------------------------

// eArchivioNostro dice se una cartella della master è una release archiviata da CentralHub: ha la marca, o l'elenco delle somme, o
// un archivio dei sorgenti (le archiviazioni di prima della marca li avevano sempre). Qualunque altra cartella non è una release.
func eArchivioNostro(cartella, nome string) bool {
	d := filepath.Join(cartella, nome)
	for _, m := range []string{nomeMarcaArchivio, nomeSommeArchivio} {
		if fi, err := os.Lstat(filepath.Join(d, m)); err == nil && fi.Mode().IsRegular() {
			return true
		}
	}
	voci, err := os.ReadDir(d)
	if err != nil {
		return false
	}
	for _, v := range voci {
		if n := strings.ToLower(v.Name()); !v.IsDir() && (strings.HasSuffix(n, "-sorgente.zip") || strings.HasSuffix(n, "-sorgente.tar.gz")) {
			return true
		}
	}
	return false
}

// DaPotare dice quali release si toglierebbero tenendone tieni (le più recenti), più quelle protette (la versione installata, quella
// appena archiviata). Conta e tocca solo le cartelle che sono release di CentralHub. tieni < 1 = non si toglie niente.
func DaPotare(cartella string, tieni int, protette ...string) []string {
	if tieni < 1 {
		return nil
	}
	proteggi := map[string]bool{}
	for _, p := range protette {
		if p != "" {
			proteggi[NomeCartella(p)] = true
			proteggi[p] = true
		}
	}
	var nostre []string
	for _, n := range Scaricate(cartella) {
		if eArchivioNostro(cartella, n) {
			nostre = append(nostre, n)
		}
	}
	if len(nostre) <= tieni {
		return nil
	}
	var da []string
	for _, n := range nostre[tieni:] {
		if !proteggi[n] {
			da = append(da, n)
		}
	}
	return da
}

// Pota toglie dalla master le release che DaPotare indica, mandandole al Cestino con cestina (mai cancellazioni dirette). Restituisce
// quelle tolte; si ferma al primo errore, dicendo quali erano già andate.
func Pota(cartella string, tieni int, cestina func(percorso string) error, protette ...string) ([]string, error) {
	if cestina == nil {
		return nil, errors.New("senza un cestino non si toglie niente")
	}
	var tolte []string
	for _, n := range DaPotare(cartella, tieni, protette...) {
		if n != filepath.Base(n) || strings.HasPrefix(n, ".") {
			continue
		}
		if err := cestina(filepath.Join(cartella, n)); err != nil {
			return tolte, fmt.Errorf("%s non si è potuta mettere nel Cestino: %w", n, err)
		}
		tolte = append(tolte, n)
	}
	sort.Strings(tolte)
	return tolte, nil
}
