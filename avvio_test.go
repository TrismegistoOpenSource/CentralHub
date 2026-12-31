package main

import (
	"testing"
	"time"
)

// La finestra può chiedere l'elenco prima che la configurazione sia letta: deve aspettare, non ricevere un elenco vuoto.
func TestStatoAspettaLaConfigurazione(t *testing.T) {
	t.Setenv("CENTRALHUB_CONFIG_DIR", t.TempDir())
	a := NuovaApp()
	a.pronto = make(chan struct{})
	fatto := make(chan struct{})
	go func() { a.Stato(); close(fatto) }()
	select {
	case <-fatto:
		t.Fatal("ha risposto prima di aver letto la configurazione")
	case <-time.After(200 * time.Millisecond):
	}
	close(a.pronto)
	select {
	case <-fatto:
	case <-time.After(5 * time.Second):
		t.Fatal("non risponde")
	}
}
