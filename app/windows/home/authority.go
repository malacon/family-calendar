package main

import (
	"bytes"
	"context"
	"crypto/ecdsa"
	"crypto/rand"
	"crypto/x509"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"regexp"
	"time"

	"golang.org/x/crypto/acme"
)

// No configurable external URL, redirects, IP challenge or HTTP listener.
// A new subscriber agreement requires an updated review screen.
const agreement = "https://letsencrypt.org/documents/LE-SA-v1.8-July-06-2026.pdf"
const dnsURL = "https://lancert.dev"
const agent = "FamilyCalendar-Home/1"

var label = regexp.MustCompile("^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$")
var user = regexp.MustCompile("^[a-fA-F0-9]{8}(-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}$")
var password = regexp.MustCompile("^[!-~]{1,512}$")

func validRegistration(r registration) bool {
	return label.MatchString(r.Subdomain) && r.Hostname == r.Subdomain+suffix &&
		r.FullDomain == "_acme-challenge."+r.Hostname && user.MatchString(r.Username) &&
		password.MatchString(r.Password)
}
func client(h *home) *http.Client {
	return &http.Client{Timeout: 20 * time.Second, Transport: authorityTransport(h),
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
}

// Lancert v2. Never surface service response bodies in the display or its logs.
func dnsRequest(ctx context.Context, path string, credential *registration, payload map[string]string, result any) error {
	var body io.Reader
	expected := http.StatusCreated
	if payload != nil {
		raw, err := json.Marshal(payload)
		if err != nil {
			return errors.New("Check the address settings.")
		}
		body = bytes.NewReader(raw)
		expected = http.StatusOK
	}
	failed := errors.New("The address service did not confirm the request. Check the internet connection and retry later.")
	req, err := http.NewRequestWithContext(ctx, "POST", dnsURL+path, body)
	if err != nil {
		return failed
	}
	req.Header.Set("User-Agent", agent)
	if credential != nil {
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-Api-User", credential.Username)
		req.Header.Set("X-Api-Key", credential.Password)
	}
	resp, err := client(nil).Do(req)
	if err != nil {
		return failed
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusTooManyRequests {
		return errors.New("The address service is busy. Wait before trying again.")
	}
	if resp.StatusCode != expected || resp.Header.Get("X-Lancert-API-Version") != "2" ||
		json.NewDecoder(io.LimitReader(resp.Body, 8192)).Decode(result) != nil {
		return failed
	}
	return nil
}

func register(ctx context.Context, ip string) (registration, error) {
	var reg registration
	if err := dnsRequest(ctx, "/register/"+ip, nil, nil, &reg); err != nil {
		return registration{}, err
	}
	if !validRegistration(reg) {
		return registration{}, errors.New("The address service returned an invalid home name.")
	}
	return reg, nil
}

func disable(ctx context.Context, reg registration) error {
	var response struct{ Status string }
	err := dnsRequest(ctx, "/disable", &reg, map[string]string{"subdomain": reg.Subdomain}, &response)
	if err != nil {
		return err
	}
	if response.Status != "disabled" {
		return errors.New("The address is still registered. Try removing it again.")
	}
	return nil
}

func proveDNS(ctx context.Context, ca *acme.Client, reg registration, auth *acme.Authorization) error {
	failed := errors.New("The certificate authority could not check this home address. Wait a few minutes and retry.")
	if auth.Identifier.Type != "dns" || auth.Identifier.Value != reg.Hostname || auth.Wildcard {
		return failed
	}
	if auth.Status == acme.StatusValid {
		return nil
	}
	for _, challenge := range auth.Challenges {
		if challenge.Type != "dns-01" {
			continue
		}
		txt, err := ca.DNS01ChallengeRecord(challenge.Token)
		if err != nil {
			return failed
		}
		var answer struct{ TXT string }
		err = dnsRequest(ctx, "/update", &reg, map[string]string{"subdomain": reg.Subdomain, "txt": txt}, &answer)
		if err != nil {
			return err
		}
		if answer.TXT != txt {
			return failed
		}
		// Confirm publication before asking the CA to spend a validation attempt.
		wait, stop := context.WithTimeout(ctx, 65*time.Second)
		defer stop()
		for {
			values, err := lookupTXT(wait, reg.FullDomain)
			if err == nil {
				for _, observed := range values {
					if observed == txt {
						if _, err = ca.Accept(ctx, challenge); err != nil {
							return failed
						}
						if _, err = ca.WaitAuthorization(ctx, auth.URI); err != nil {
							return failed
						}
						return nil
					}
				}
			}
			if !pause(wait, 3*time.Second) {
				return errors.New("The DNS check is still waiting. Check your connection and retry this address later.")
			}
		}
	}
	return failed
}

func issue(ctx context.Context, h *home) error {
	failed := errors.New("Could not get a trusted certificate. Check the internet connection and Windows clock. Retry later with the saved address.")
	acct, err := x509.ParsePKCS8PrivateKey(h.AccountKey)
	account, ok := acct.(*ecdsa.PrivateKey)
	if err != nil || !ok {
		return failed
	}
	ca := &acme.Client{Key: account, DirectoryURL: acme.LetsEncryptURL, HTTPClient: client(h), UserAgent: agent}
	directory, err := ca.Discover(ctx)
	if err != nil {
		return failed
	}
	if directory.Terms != agreement {
		return errors.New("The certificate agreement has changed. Update Family Calendar before renewing this address.")
	}
	if _, err = ca.Register(ctx, &acme.Account{}, func(terms string) bool { return terms == agreement }); err != nil &&
		!errors.Is(err, acme.ErrAccountAlreadyExists) {
		return failed
	}
	name := h.DNS.Hostname
	order, err := ca.AuthorizeOrder(ctx, acme.DomainIDs(name))
	if err != nil {
		return failed
	}
	for _, url := range order.AuthzURLs {
		auth, err := ca.GetAuthorization(ctx, url)
		if err != nil {
			return failed
		}
		if err = proveDNS(ctx, ca, h.DNS, auth); err != nil {
			return err
		}
	}
	ready, err := ca.WaitOrder(ctx, order.URI)
	if err != nil {
		return failed
	}
	key, err := freshKey()
	if err != nil {
		return failed
	}
	signing, err := x509.ParsePKCS8PrivateKey(key)
	if err != nil {
		return failed
	}
	csr, err := x509.CreateCertificateRequest(rand.Reader, &x509.CertificateRequest{DNSNames: []string{name}}, signing)
	if err != nil {
		return failed
	}
	chain, _, err := ca.CreateCertFromOrder(ctx, ready, csr, true)
	if err != nil || len(chain) == 0 {
		return failed
	}
	h.Chain = chain
	h.PrivateKey = key
	return nil
}
