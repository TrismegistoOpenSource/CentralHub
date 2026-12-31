package main

import "testing"

func TestEtichettaDiVersione(t *testing.T) {
	for tag, vuole := range map[string]bool{"v0.4.1": true, "3.1.0": true, "mcp-formato1": false, "motore-ia-abi6": false, "hf-6ea3e3a": false} {
		if etichettaDiVersione(tag) != vuole {
			t.Error(tag)
		}
	}
}
