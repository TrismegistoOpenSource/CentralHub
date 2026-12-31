// SPDX-License-Identifier: MIT

package installa

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

// alteraRegistro scrive a mano la voce del registro, come potrebbe farlo un file alterato o corrotto.
func alteraRegistro(t *testing.T, p *prova, r Registro) {
	t.Helper()
	b, _ := json.Marshal(r)
	if err := os.MkdirAll(p.reg, 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(fileRegistro(p.reg, "Prova"), b, 0o600); err != nil {
		t.Fatal(err)
	}
}

// A2 (revisione 10/11/2026): un registro alterato non deve far cancellare ciò che sta fuori dalle cartelle di installazione.
func TestRegistroAlteratoNonVaACancellazioni(t *testing.T) {
	p := nuovaProva(t)
	vittima := filepath.Join(p.base, "documenti-importanti")
	scrivi(t, filepath.Join(vittima, "tesi.txt"), "non toccare")
	scrivi(t, filepath.Join(p.c.Utente, "Prova.AppImage"), "vero")
	for nome, r := range map[string]Registro{
		"fuori dalle cartelle":       {Nome: "Prova", Ambito: Utente, Percorso: vittima},
		"con ..":                     {Nome: "Prova", Ambito: Utente, Percorso: filepath.Join(p.c.Utente, "..", "documenti-importanti")},
		"la cartella stessa":         {Nome: "Prova", Ambito: Utente, Percorso: p.c.Utente},
		"nome diverso dall'atteso":   {Nome: "Prova", Ambito: Utente, Percorso: filepath.Join(p.c.Utente, "Altro.AppImage")},
		"ambito vuoto":               {Nome: "Prova", Percorso: filepath.Join(p.c.Utente, "Prova.AppImage")},
		"ambito dell'altra cartella": {Nome: "Prova", Ambito: Sistema, Percorso: filepath.Join(p.c.Utente, "Prova.AppImage")},
		"percorso relativo":          {Nome: "Prova", Ambito: Utente, Percorso: "Prova.AppImage"},
	} {
		alteraRegistro(t, p, r)
		s := LeggiStato(p.reg, "Prova", "linux", p.c)
		if s.Nostro && s.Percorso == r.Percorso && r.Percorso != filepath.Join(p.c.Utente, "Prova.AppImage") {
			t.Errorf("%s: il registro alterato è stato creduto: %+v", nome, s)
		}
		if s.Nostro && s.Percorso == vittima {
			t.Errorf("%s: la cartella fuori dall'installazione risulta del programma", nome)
		}
		// la disinstallazione, comunque vada, lascia in pace la vittima
		_, _ = Disinstalla(Rimozione{Nome: "Prova", Cartelle: p.c, CartellaRegistro: p.reg, GOOS: "linux",
			Cestina: func(string, string) error { return nil }, privilegiato: func(string, string) error { return nil }})
		if !esiste(filepath.Join(vittima, "tesi.txt")) {
			t.Fatalf("%s: la disinstallazione ha cancellato un file fuori dall'installazione", nome)
		}
		scrivi(t, filepath.Join(p.c.Utente, "Prova.AppImage"), "vero")
	}
	// il registro giusto continua a funzionare
	alteraRegistro(t, p, Registro{Nome: "Prova", Ambito: Utente, Percorso: filepath.Join(p.c.Utente, "Prova.AppImage"), Tag: "v1"})
	if s := LeggiStato(p.reg, "Prova", "linux", p.c); !s.Nostro || s.Tag != "v1" {
		t.Errorf("registro giusto non riconosciuto: %+v", s)
	}
}

func TestRegistroMacAccettaSoloAppNellaCartella(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("crea collegamenti simbolici: su Windows serve la Modalità sviluppatore")
	}
	p := nuovaProva(t)
	scriviApp(t, p.c.Sistema, "NomeDelPacchetto", "1.0")
	alteraRegistro(t, p, Registro{Nome: "Prova", Ambito: Sistema, Percorso: filepath.Join(p.c.Sistema, "NomeDelPacchetto.app"), Tag: "v1"})
	if s := LeggiStato(p.reg, "Prova", "darwin", p.c); !s.Nostro || s.Tag != "v1" {
		t.Errorf("l'app col nome preso dal pacchetto va riconosciuta: %+v", s)
	}
	// una cartella che non è un'app, o sta più in là, no
	vittima := filepath.Join(p.base, "altrove.app")
	scrivi(t, filepath.Join(vittima, "x"), "x")
	alteraRegistro(t, p, Registro{Nome: "Prova", Ambito: Sistema, Percorso: vittima})
	if s := LeggiStato(p.reg, "Prova", "darwin", p.c); s.Nostro {
		t.Errorf("app fuori dalla cartella: %+v", s)
	}
	scrivi(t, filepath.Join(p.c.Sistema, "sotto", "X.app", "x"), "x")
	alteraRegistro(t, p, Registro{Nome: "Prova", Ambito: Sistema, Percorso: filepath.Join(p.c.Sistema, "sotto", "X.app")})
	if s := LeggiStato(p.reg, "Prova", "darwin", p.c); s.Nostro {
		t.Errorf("app in una sottocartella: %+v", s)
	}
}

func TestChiaviDiPacchettoOstili(t *testing.T) {
	for _, k := range []struct {
		chiave string
		ok     bool
	}{
		{"com.example.app", true}, {"com.a.b,com.a.c", true}, {"", false}, {"-rf", false}, {"a;rm -rf /", false}, {"a b", false}, {"a,,b", false},
	} {
		if chiavePkgValida(k.chiave) != k.ok {
			t.Errorf("chiavePkgValida(%q) != %v", k.chiave, k.ok)
		}
	}
}

// M7 (revisione 10/11/2026): uno zip che aperto occuperebbe troppo spazio non si apre (bomba di decompressione).
func TestEstraiZipRifiutaLeBombe(t *testing.T) {
	prima := tettoZip
	tettoZip = 4096
	t.Cleanup(func() { tettoZip = prima })
	base := t.TempDir()
	z := filepath.Join(base, "bomba.zip")
	creaZip(t, z, map[string]string{"grande.bin": string(make([]byte, 10000))}) // poche decine di byte compressi
	dest := filepath.Join(base, "dest")
	if err := EstraiZip(z, dest); err == nil {
		t.Fatal("uno zip che aperto supera il tetto non va aperto")
	}
	if esiste(dest) {
		t.Error("niente deve essere scritto prima di aver controllato la dimensione")
	}
	// somma di più file piccoli
	creaZip(t, z, map[string]string{"a.bin": string(make([]byte, 3000)), "b.bin": string(make([]byte, 3000))})
	if err := EstraiZip(z, dest); err == nil {
		t.Error("conta il totale, non il singolo file")
	}
	// sotto il tetto si apre
	creaZip(t, z, map[string]string{"a.bin": string(make([]byte, 1000))})
	if err := EstraiZip(z, dest); err != nil {
		t.Errorf("zip piccolo: %v", err)
	}
}

// M3 (revisione 10/11/2026): se l'installazione di sistema su Linux fallisce, la versione vecchia resta dov'è.
func TestScriptLinuxSistemaNonPerdeLaVersioneVecchia(t *testing.T) {
	if _, err := exec.LookPath("sh"); err != nil {
		t.Skip("serve sh")
	}
	base := t.TempDir()
	bersaglio := filepath.Join(base, "opt", "Prova", "Prova.AppImage")
	scrivi(t, bersaglio, "versione vecchia")
	// il pacchetto nuovo non c'è (come un disco pieno o un permesso negato al primo passo)
	sh := ScriptLinuxSistema(filepath.Join(base, "non-esiste.AppImage"), bersaglio, "", filepath.Join(base, "v.desktop"), filepath.Join(base, "app", "prova.desktop"))
	if out, err := exec.Command("sh", "-c", sh).CombinedOutput(); err == nil {
		t.Fatalf("lo script doveva fallire: %s", out)
	}
	if b, err := os.ReadFile(bersaglio); err != nil || string(b) != "versione vecchia" {
		t.Fatalf("la versione vecchia è andata persa: %q %v", b, err)
	}
	if esiste(bersaglio + ".nuovo") {
		t.Error("il file temporaneo non è stato tolto")
	}
	// riuscito (install -D è di GNU: solo dove c'è)
	if runtime.GOOS != "linux" {
		return
	}
	nuovoPacchetto := filepath.Join(base, "nuovo.AppImage")
	scrivi(t, nuovoPacchetto, "versione nuova")
	scrivi(t, filepath.Join(base, "v.desktop"), "[Desktop Entry]")
	sh = ScriptLinuxSistema(nuovoPacchetto, bersaglio, "", filepath.Join(base, "v.desktop"), filepath.Join(base, "app", "prova.desktop"))
	if out, err := exec.Command("sh", "-c", sh).CombinedOutput(); err != nil {
		t.Fatalf("installazione: %v %s", err, out)
	}
	if b, _ := os.ReadFile(bersaglio); string(b) != "versione nuova" || esiste(bersaglio+".nuovo") {
		t.Errorf("dopo l'installazione: %q", b)
	}
}

// R6 (revisione 10/11/2026): in un'immagine disco un collegamento chiamato «*.app» non è un'app.
func TestSoloCartelleScartaIColllegamenti(t *testing.T) {
	base := t.TempDir()
	vera := filepath.Join(base, "Vera.app")
	if err := os.MkdirAll(vera, 0o755); err != nil {
		t.Fatal(err)
	}
	finta := filepath.Join(base, "Finta.app")
	if err := os.Symlink("/Applications", finta); err != nil {
		t.Skip("niente collegamenti qui")
	}
	got := soloCartelle([]string{vera, finta, filepath.Join(base, "NonEsiste.app")})
	if len(got) != 1 || got[0] != vera {
		t.Errorf("soloCartelle = %v", got)
	}
}

// R5: un processo che nomina soltanto il percorso (un editor, «tail -f») non fa credere che il programma sia aperto.
func TestInEsecuzioneVuoleIlProgrammaNonUnaMenzione(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("pgrep non c'è")
	}
	if _, err := exec.LookPath("pgrep"); err != nil {
		t.Skip("serve pgrep")
	}
	percorso := filepath.Join(t.TempDir(), "Prova.AppImage")
	// 1. la riga di comando nomina il percorso, ma il programma è un altro
	menzione := exec.Command("sh", "-c", "sleep 20; : "+percorso)
	if err := menzione.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { menzione.Process.Kill(); menzione.Wait() })
	if inEsecuzione(percorso, runtime.GOOS) {
		t.Error("un processo che nomina soltanto il percorso non è il programma")
	}
	// 2. il programma vero: la riga di comando comincia con il suo percorso
	vero := exec.Command("bash", "-c", `exec -a "$0" sleep 20`, percorso)
	if err := vero.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { vero.Process.Kill(); vero.Wait() })
	time.Sleep(300 * time.Millisecond)
	if !inEsecuzione(percorso, runtime.GOOS) {
		t.Error("il programma aperto non è stato riconosciuto")
	}
}
