// The child accepts one command and, for an active listener, certificate
// updates over its parent's anonymous pipe. Only the desktop handles the
// protected state file. No credentials are placed on the command line.
package main

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"errors"
	"io"
	"net/netip"
	"os"
	"time"
)

type command struct {
	Action, IP, Mask, Local, Secret string
	State                           []byte
	Port                            int
}

type reply struct {
	Disabled bool   `json:"disabled,omitempty"`
	Host     string `json:"host,omitempty"`
	Renew    string `json:"renew,omitempty"`
	Expires  string `json:"expires,omitempty"`
	State    []byte `json:"state,omitempty"`
	Error    string `json:"error,omitempty"`
	TestCA   []byte `json:"testCA,omitempty"`
}

// The DNS authorization and the ACME account are saved before ordering the
// first certificate. Retries therefore keep the same name and paired origin.
type registration struct {
	Hostname, Username, Password, Subdomain, FullDomain string
}

type home struct {
	Address    string
	DNS        registration
	AccountKey []byte
	Chain      [][]byte
	PrivateKey []byte
}

func freshKey() ([]byte, error) {
	key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, err
	}
	return x509.MarshalPKCS8PrivateKey(key)
}

func process(ctx context.Context, c command) error {
	ip, err := netip.ParseAddr(c.IP)
	if err != nil || !ip.Is4() || !ip.IsPrivate() {
		return errors.New("Choose a private IPv4 home connection.")
	}
	var saved home
	if c.Action == "register" {
		saved.Address = c.IP
		saved.AccountKey, err = freshKey()
		if err != nil {
			return errors.New("Could not prepare a certificate request.")
		}
		saved.DNS, err = register(ctx, c.IP)
		if err != nil {
			return err
		}
	} else {
		if json.Unmarshal(c.State, &saved) != nil || saved.Address != c.IP || !validRegistration(saved.DNS) {
			return errors.New("Windows could not check this home address. Sharing stays off.")
		}
		switch c.Action {
		case "issue":
			if err := issue(ctx, &saved); err != nil {
				return err
			}
		case "disable":
			if err := disable(ctx, saved.DNS); err != nil {
				return err
			}
			return report(reply{Host: saved.DNS.Hostname, Disabled: true})
		case "serve":
			if err := checkName(ctx, saved.DNS.Hostname, ip); err != nil {
				return err
			}
			return serve(c, saved)
		default:
			return errors.New("Unknown address request.")
		}
	}
	data, err := json.Marshal(saved)
	if err != nil {
		return errors.New("Could not keep the home address.")
	}
	out := reply{Host: saved.DNS.Hostname, State: data}
	if len(saved.Chain) > 0 {
		cert, err := serverCertificate(saved)
		if err != nil {
			return err
		}
		window := cert.Leaf.NotAfter.Sub(cert.Leaf.NotBefore) / 3
		out.Renew = cert.Leaf.NotAfter.Add(-window).UTC().Format(time.RFC3339)
		out.Expires = cert.Leaf.NotAfter.UTC().Format(time.RFC3339)
		out.TestCA = testAnchor(saved)
	}
	return report(out)
}

func report(res reply) error {
	return json.NewEncoder(os.Stdout).Encode(res)
}

func main() {
	ctx, cancel := context.WithTimeout(context.Background(), 130*time.Second)
	defer cancel()
	var c command
	if json.NewDecoder(io.LimitReader(os.Stdin, 256<<10)).Decode(&c) != nil {
		os.Exit(2)
	}
	if err := process(ctx, c); err != nil {
		_ = report(reply{Error: err.Error()})
		os.Exit(1)
	}
}
