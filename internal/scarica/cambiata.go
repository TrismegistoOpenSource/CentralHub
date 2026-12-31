package scarica

import (
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"centralhub/internal/github"
)

// reCopia riconosce la coda di una copia tenuta, la data di quando fu archiviata: «tag-2026-12-27» (e «-2» nello stesso giorno).
var reCopia = regexp.MustCompile(`-\d{4}-\d{2}-\d{2}(-\d+)?$`)

// NomeCopia dà il primo nome libero per la copia vecchia di dest, con la data della cartella.
func NomeCopia(dest string) string {
	quando := time.Now()
	if fi, err := os.Stat(dest); err == nil {
		quando = fi.ModTime()
	}
	base := dest + "-" + quando.Format("2006-01-02")
	p := base
	for n := 2; ; n++ {
		if _, err := os.Lstat(p); err != nil {
			return p
		}
		p = base + "-" + strconv.Itoa(n)
	}
}

// senzaData toglie la data solo se accanto c'è la cartella d'origine: un tag che finisce con una data resta com'è.
func senzaData(nome string, presenti map[string]bool) string {
	if base := reCopia.ReplaceAllString(nome, ""); presenti[base] {
		return base
	}
	return nome
}

// Cambiata dice se la release archiviata ha oggi file diversi sotto la stessa etichetta (un modulo ripubblicato):
// confronta le somme annotate all'archiviazione con quelle che GitHub dà adesso.
// Senza somme (archivio non nostro, o release senza digest) non si può sapere: resta valida.
func Cambiata(cartella string, r *github.Release) bool {
	if r == nil || !Presente(cartella, r.Tag) {
		return false
	}
	b, err := os.ReadFile(filepath.Join(cartella, NomeCartella(r.Tag), nomeSommeArchivio))
	if err != nil || len(b) > 1<<20 {
		return false
	}
	somme := github.AnalizzaSomme(string(b))
	for _, a := range r.Assets {
		prima, noto := somme[a.Nome]
		ora, si := strings.CutPrefix(strings.ToLower(a.Digest), "sha256:")
		if noto && si && !strings.EqualFold(prima, ora) {
			return true
		}
	}
	return false
}
