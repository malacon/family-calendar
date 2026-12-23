//go:build calendarqa

// The test build never contacts a DNS provider or CA and only listens on
// loopback. Exercise the same HTTP client, CSR, certificate verification,
// encrypted state and HTTPS listener with a per-profile test certificate.
package main

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/rand"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/netip"
	"os"
	"strconv"
	"time"
)

const suffix = ".test"
const target = "cedar.test"
const ownerID = "f22a9b75-1ecc-4a2a-ae19-42ddd4fab169"
const testPassword = "test-only-DNS-credential"

var trial = map[string]string{}

func init() {
	_ = json.Unmarshal([]byte(os.Getenv("FAMILY_CALENDAR_TRIAL_NETWORK")), &trial)
}
func bindAddress(string) string { return "127.0.0.1" }
func localPeer(peer netip.Addr, subnet *net.IPNet) bool {
	phone := trial["peer"]
	if phone == "" {
		phone = "192.168.50.21"
	}
	address, err := netip.ParseAddr(phone)
	return err == nil && peer.IsLoopback() && onHomeSubnet(address, subnet)
}
func resolveHome(_ context.Context, host string, ip netip.Addr) ([]netip.Addr, error) {
	if host != target || trial["dns"] == "blocked" {
		return nil, errors.New("blocked")
	}
	if trial["dns"] == "changed" {
		ip = netip.MustParseAddr("192.168.50.91")
	}
	return []netip.Addr{ip}, nil
}
func testAnchor(h home) []byte {
	if len(h.Chain) != 2 {
		return nil
	}
	return pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: h.Chain[1]})
}
func trustedRoots(h home) *x509.CertPool {
	pool := x509.NewCertPool()
	pool.AppendCertsFromPEM(testAnchor(h))
	return pool
}

var challengeTXT string

func lookupTXT(_ context.Context, name string) ([]string, error) {
	if name != "_acme-challenge."+target {
		return nil, errors.New("bad name")
	}
	return []string{challengeTXT}, nil
}

type trialCA struct {
	profile  *home
	approved bool
	chain    []byte
	nonce    int
}

func authorityTransport(h *home) http.RoundTripper { return &trialCA{profile: h} }

type obj = map[string]any

func (ca *trialCA) RoundTrip(r *http.Request) (*http.Response, error) {
	prefix := "https://acme-v02.api.letsencrypt.org"
	res := &http.Response{StatusCode: 200, Header: make(http.Header), Request: r}
	var value any
	bad := errors.New("Unexpected test request")
	switch r.URL.Host {
	case "lancert.dev":
		res.Header.Set("X-Lancert-API-Version", "2")
		if r.Method != "POST" {
			return nil, bad
		}
		if r.URL.Path == "/register/192.168.50.20" {
			if trial["service"] == "down" {
				return nil, bad
			}
			res.StatusCode = 201
			value = obj{"hostname": target, "username": ownerID, "password": testPassword, "subdomain": "cedar", "fulldomain": "_acme-challenge." + target}
		} else {
			var post map[string]string
			if r.Header.Get("X-Api-User") != ownerID || r.Header.Get("X-Api-Key") != testPassword ||
				json.NewDecoder(r.Body).Decode(&post) != nil || post["subdomain"] != "cedar" {
				return nil, bad
			}
			switch r.URL.Path {
			case "/update":
				if len(post["txt"]) != 43 {
					return nil, bad
				}
				challengeTXT = post["txt"]
				value = obj{"txt": challengeTXT}
			case "/disable":
				if trial["service"] == "down" {
					return nil, bad
				}
				value = obj{"status": "disabled"}
			default:
				return nil, bad
			}
		}
	case "acme-v02.api.letsencrypt.org":
		if trial["certificate"] == "waiting" {
			<-r.Context().Done()
			return nil, bad
		}
		if trial["certificate"] == "unavailable" || (trial["renewal"] == "down" && len(ca.profile.Chain) > 0) {
			return nil, bad
		}
		ca.nonce++
		res.Header.Set("Replay-Nonce", base64.RawURLEncoding.EncodeToString([]byte(strconv.Itoa(ca.nonce))))
		id := obj{"type": "dns", "value": target}
		order := obj{"identifiers": []obj{id}, "authorizations": []string{prefix + "/auth"}, "finalize": prefix + "/finalize"}
		switch r.URL.Path {
		case "/directory":
			value = obj{"newNonce": prefix + "/nonce", "newAccount": prefix + "/account", "newOrder": prefix + "/new", "meta": obj{"termsOfService": agreement}}
		case "/nonce":
			value = obj{}
		case "/account":
			res.Header.Set("Location", prefix+"/account/1")
			res.StatusCode = 201
			if len(ca.profile.Chain) > 0 {
				res.StatusCode = 200
			}
			value = obj{"status": "valid"}
		case "/new":
			res.Header.Set("Location", prefix+"/order")
			res.StatusCode = 201
			order["status"] = "pending"
			value = order
		case "/auth":
			status := "pending"
			if ca.approved {
				status = "valid"
			}
			value = obj{"identifier": id, "status": status, "challenges": []obj{{"type": "dns-01", "url": prefix + "/challenge", "token": "sample-proof", "status": status}}}
		case "/challenge":
			if challengeTXT == "" {
				return nil, bad
			}
			ca.approved = true
			value = obj{"type": "dns-01", "status": "valid", "url": prefix + "/challenge"}
		case "/order", "/finalize":
			if !ca.approved {
				return nil, bad
			}
			order["status"] = "ready"
			if r.URL.Path == "/finalize" {
				if err := ca.sign(r); err != nil {
					return nil, err
				}
			}
			if ca.chain != nil {
				order["status"] = "valid"
				order["certificate"] = prefix + "/cert"
			}
			value = order
		case "/cert":
			res.Header.Set("Content-Type", "application/pem-certificate-chain")
			res.Body = io.NopCloser(bytes.NewReader(ca.chain))
			return res, nil
		default:
			return nil, bad
		}
	default:
		return nil, bad
	}
	data, err := json.Marshal(value)
	res.Body = io.NopCloser(bytes.NewReader(data))
	return res, err
}

// Read the requested public key and sign only the reserved test hostname.
func (ca *trialCA) sign(r *http.Request) error {
	var envelope struct{ Payload string }
	var payload struct{ CSR string }
	if err := json.NewDecoder(r.Body).Decode(&envelope); err != nil {
		return err
	}
	raw, err := base64.RawURLEncoding.DecodeString(envelope.Payload)
	if err != nil {
		return err
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return err
	}
	der, err := base64.RawURLEncoding.DecodeString(payload.CSR)
	if err != nil {
		return err
	}
	req, err := x509.ParseCertificateRequest(der)
	if err != nil || req.CheckSignature() != nil || len(req.DNSNames) != 1 || req.DNSNames[0] != target {
		return errors.New("bad test request")
	}
	caKey, err := x509.ParsePKCS8PrivateKey(ca.profile.AccountKey)
	if err != nil {
		return err
	}
	root := &x509.Certificate{SerialNumber: big.NewInt(1), NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().AddDate(0, 6, 0),
		IsCA: true, BasicConstraintsValid: true, KeyUsage: x509.KeyUsageCertSign}
	root.Subject.CommonName = "Family Calendar temporary test CA"
	anchor, err := x509.CreateCertificate(rand.Reader, root, root, &caKey.(*ecdsa.PrivateKey).PublicKey, caKey)
	if err != nil {
		return err
	}
	leaf := &x509.Certificate{SerialNumber: big.NewInt(2), NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().AddDate(0, 2, 0),
		DNSNames: []string{target}, KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}}
	if trial["certificate"] == "due" && len(ca.profile.Chain) == 0 {
		leaf.NotBefore = time.Now().Add(-72 * time.Hour)
		leaf.NotAfter = time.Now().Add(24 * time.Hour)
	}
	cert, err := x509.CreateCertificate(rand.Reader, leaf, root, req.PublicKey, caKey)
	if err != nil {
		return err
	}
	for _, item := range [][]byte{cert, anchor} {
		ca.chain = append(ca.chain, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: item})...)
	}
	return nil
}
