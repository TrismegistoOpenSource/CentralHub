package scarica

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"centralhub/internal/github"
)

func TestCambiataStessaEtichetta(t *testing.T) {
	d := t.TempDir()
	uno, due := strings.Repeat("a", 64), strings.Repeat("b", 64)
	r := func(somma string) *github.Release {
		return &github.Release{Tag: "mcp-formato1", Assets: []github.Asset{{Nome: "neuron-mcp.json", Digest: "sha256:" + somma}}}
	}
	if Cambiata(d, r(uno)) {
		t.Fatal("non ancora archiviata")
	}
	dir := filepath.Join(d, NomeCartella("mcp-formato1"))
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	if Cambiata(d, r(due)) {
		t.Fatal("senza somme annotate non si sa")
	}
	if err := os.WriteFile(filepath.Join(dir, nomeSommeArchivio), []byte(uno+"  neuron-mcp.json\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	if Cambiata(d, r(uno)) || !Cambiata(d, r(due)) {
		t.Fatal("confronto delle somme sbagliato")
	}
}

// Le copie restano tutte con la potatura spenta; accesa, toglie le più vecchie e tiene quella in uso.
func TestCopieEPotatura(t *testing.T) {
	d := t.TempDir()
	crea := func(nome string, eta int) {
		p := filepath.Join(d, nome)
		if err := os.MkdirAll(p, 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(p, nomeMarcaArchivio), nil, 0o644); err != nil {
			t.Fatal(err)
		}
		q := time.Now().Add(-time.Duration(eta) * time.Hour)
		if err := os.Chtimes(p, q, q); err != nil {
			t.Fatal(err)
		}
	}
	dest := filepath.Join(d, "mcp-formato1")
	crea("mcp-formato1", 48)
	nome := NomeCopia(dest)
	if !reCopia.MatchString(nome) {
		t.Fatal(nome)
	}
	if err := os.Rename(dest, nome); err != nil {
		t.Fatal(err)
	}
	vecchia := filepath.Base(nome)
	crea("mcp-formato1", 1)
	if n := Scaricate(d); strings.Join(n, " ") != "mcp-formato1 "+vecchia {
		t.Fatal(n)
	}
	if da := DaPotare(d, 0, "mcp-formato1"); len(da) != 0 {
		t.Fatal(da)
	}
	if da := DaPotare(d, 1, "mcp-formato1"); strings.Join(da, " ") != vecchia {
		t.Fatal(da)
	}
}
