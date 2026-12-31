// SPDX-License-Identifier: MIT

package scarica

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestFormaPacchettoNonDipendeDallaVersione(t *testing.T) {
	a := FormaPacchetto("App-1.2.0-Windows.zip", "v1.2.0")
	b := FormaPacchetto("App-1.3.0-Windows.zip", "v1.3.0")
	if a != b || a != "app-{v}-windows.zip" {
		t.Errorf("forme: %q %q", a, b)
	}
	if FormaPacchetto("App-v1.2.0-sorgente.tar.gz", "v1.2.0") != FormaPacchetto("App-v1.3.0-sorgente.tar.gz", "v1.3.0") {
		t.Error("anche i sorgenti hanno la stessa forma fra una release e l'altra")
	}
	if FormaPacchetto("App-Linux-x86_64.AppImage", "v1.2.0") != "app-linux-x86_64.appimage" {
		t.Error("senza numero di versione nel nome la forma è il nome in minuscolo")
	}
	if FormaPacchetto("A.zip", "") != "a.zip" {
		t.Error("tag vuoto")
	}
}

func TestArchiviaSoloIPacchettiScelti(t *testing.T) {
	f := nuovoFinto(t)
	f.aggiungi("App-Windows.zip", strings.Repeat("W", 1000))
	f.aggiungi("App-Linux-x86_64.AppImage", "appimage")
	c := f.client("")
	r, _ := c.Ultima(context.Background(), "a/App")
	master := filepath.Join(t.TempDir(), "master")
	ris, err := ScaricaScelti(context.Background(), c, "a/App", r, master, nil, []string{"app-windows.zip"})
	if err != nil {
		t.Fatal(err)
	}
	if strings.Join(ris.File, " ") != "App-Windows.zip" {
		t.Errorf("file archiviati: %v", ris.File)
	}
	if got := strings.Join(elenco(t, ris.Cartella), " "); got != ".centralhub-archivio .centralhub-sha256.txt App-Windows.zip" {
		t.Errorf("nella cartella: %s", got)
	}
	// una scelta che non trova niente in questa release non crea cartelle a metà
	r2 := *r
	r2.Tag = "v1.3.0"
	if _, err := ScaricaScelti(context.Background(), c, "a/App", &r2, master, nil, []string{"non-c-e.zip"}); err == nil || !strings.Contains(err.Error(), "nessuno dei pacchetti scelti") {
		t.Errorf("scelta senza pacchetti: %v", err)
	}
	if n := strings.Join(elenco(t, master), " "); n != "v1.2.0" {
		t.Errorf("nella master: %q", n)
	}
	// l'elenco per l'interfaccia dice cosa c'è, anche i sorgenti
	var nomi []string
	for _, p := range ElencoPacchetti(c, "a/App", r) {
		nomi = append(nomi, p.Forma)
	}
	if got := strings.Join(nomi, " "); got != "app-linux-x86_64.appimage app-windows.zip app-{v}-sorgente.zip app-{v}-sorgente.tar.gz" {
		t.Errorf("elenco: %s", got)
	}
}

// creaRelease prepara in una master la cartella di una release archiviata da CentralHub.
func creaRelease(t *testing.T, master, nome string, nostra bool, quando time.Time) {
	t.Helper()
	d := filepath.Join(master, nome)
	if err := os.MkdirAll(d, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(d, "App-"+nome+".zip"), []byte("x"), 0o644); err != nil {
		t.Fatal(err)
	}
	if nostra {
		if err := os.WriteFile(filepath.Join(d, nomeMarcaArchivio), nil, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	os.Chtimes(d, quando, quando)
}

func TestPotaTieneLeUltimeELeProtette(t *testing.T) {
	master := t.TempDir()
	for _, v := range []string{"v1.0.0", "v1.1.0", "v1.2.0", "v1.3.0", "v1.4.0"} {
		creaRelease(t, master, v, true, time.Now())
	}
	if got := DaPotare(master, 0, "v1.4.0"); len(got) != 0 {
		t.Errorf("spento: %v", got)
	}
	if got := DaPotare(master, 5, "v1.4.0"); len(got) != 0 {
		t.Errorf("tutte dentro il numero: %v", got)
	}
	// ne tengo 2: v1.4.0 e v1.3.0; la versione installata (v1.0.0) resta anche se è la più vecchia
	got := strings.Join(DaPotare(master, 2, "v1.0.0", "v1.4.0"), " ")
	if got != "v1.2.0 v1.1.0" {
		t.Errorf("da potare: %q", got)
	}
	var nelCestino []string
	tolte, err := Pota(master, 2, func(p string) error {
		nelCestino = append(nelCestino, filepath.Base(p))
		return os.RemoveAll(p)
	}, "v1.0.0", "v1.4.0")
	if err != nil || strings.Join(tolte, " ") != "v1.1.0 v1.2.0" || len(nelCestino) != 2 {
		t.Fatalf("potatura: %v %v %v", tolte, nelCestino, err)
	}
	if left := strings.Join(Scaricate(master), " "); left != "v1.4.0 v1.3.0 v1.0.0" {
		t.Errorf("restano: %q", left)
	}
	if _, err := Pota(master, 1, nil); err == nil {
		t.Error("senza cestino non si toglie niente")
	}
}

func TestPotaNonToccaCartelleCheNonSonoNostre(t *testing.T) {
	master := t.TempDir()
	creaRelease(t, master, "v1.0.0", true, time.Now())
	creaRelease(t, master, "v2.0.0", true, time.Now())
	// una cartella dell'utente accanto alle release: niente marca, niente somme, niente sorgenti
	creaRelease(t, master, "v0.1-documenti-miei", false, time.Now().Add(-time.Hour))
	// una release archiviata prima della marca: ha i sorgenti
	creaRelease(t, master, "v0.9.0", false, time.Now().Add(-time.Hour))
	os.WriteFile(filepath.Join(master, "v0.9.0", "App-v0.9.0-sorgente.zip"), []byte("s"), 0o644)
	// un file sciolto
	os.WriteFile(filepath.Join(master, "v0.0.1"), []byte("x"), 0o644)
	var toccate []string
	tolte, err := Pota(master, 1, func(p string) error { toccate = append(toccate, filepath.Base(p)); return nil })
	if err != nil {
		t.Fatal(err)
	}
	if strings.Join(tolte, " ") != "v0.9.0 v1.0.0" {
		t.Errorf("tolte: %v", tolte)
	}
	for _, n := range toccate {
		if n == "v0.1-documenti-miei" || n == "v0.0.1" {
			t.Errorf("una cartella che non è un'archiviazione di CentralHub è finita nel Cestino: %s", n)
		}
	}
	// un errore del cestino ferma tutto e dice cosa era già andato
	creaRelease(t, master, "v3.0.0", true, time.Now())
	n := 0
	tolte, err = Pota(master, 1, func(p string) error {
		if n++; n == 2 {
			return fmt.Errorf("cestino pieno")
		}
		return nil
	})
	if err == nil || len(tolte) != 1 {
		t.Errorf("errore del cestino: %v %v", tolte, err)
	}
}
