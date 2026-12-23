package main

import (
	"bufio"
	"bytes"
	"crypto/ecdsa"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"net/netip"
	"os"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
)

func serverCertificate(saved home) (tls.Certificate, error) {
	fail := errors.New("The home certificate could not be verified. Check the clock and renew the address.")
	if len(saved.Chain) == 0 {
		return tls.Certificate{}, fail
	}
	leaf, err := x509.ParseCertificate(saved.Chain[0])
	if err != nil || leaf.IsCA || leaf.VerifyHostname(saved.DNS.Hostname) != nil {
		return tls.Certificate{}, fail
	}
	key, err := x509.ParsePKCS8PrivateKey(saved.PrivateKey)
	signer, ok := key.(*ecdsa.PrivateKey)
	if err != nil || !ok || !signer.PublicKey.Equal(leaf.PublicKey) {
		return tls.Certificate{}, fail
	}
	opts := x509.VerifyOptions{DNSName: saved.DNS.Hostname, Roots: trustedRoots(saved), Intermediates: x509.NewCertPool()}
	for _, raw := range saved.Chain[1:] {
		extra, err := x509.ParseCertificate(raw)
		if err != nil {
			return tls.Certificate{}, fail
		}
		opts.Intermediates.AddCert(extra)
	}
	if _, err := leaf.Verify(opts); err != nil {
		return tls.Certificate{}, fail
	}
	return tls.Certificate{Certificate: saved.Chain, PrivateKey: key, Leaf: leaf}, nil
}

// No client controls the destination, the proxy credentials, or the set of
// headers relayed to Windows. The two origins still have separate allowlists.
type route struct {
	local, authority, secret string
	companion                bool
	subnet                   *net.IPNet
	transport                *http.Transport
	active                   chan struct{}
}

func (r *route) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	peer, err := netip.ParseAddrPort(req.RemoteAddr)
	if err != nil || !localPeer(peer.Addr(), r.subnet) || req.Host != r.authority ||
		req.URL.IsAbs() || req.URL.Host != "" || req.URL.RawPath != "" ||
		!strings.HasPrefix(req.RequestURI, "/") || strings.HasPrefix(req.RequestURI, "//") ||
		len(req.RequestURI) > 8192 || len(req.TransferEncoding) != 0 ||
		req.ContentLength < 0 || req.ContentLength > 128<<10 ||
		(req.Method != "GET" && req.Method != "POST") ||
		(req.Method == "GET" && req.ContentLength != 0) {
		w.WriteHeader(403)
		return
	}
	for key := range req.Header {
		if strings.HasPrefix(key, "X-Forwarded-") || key == "Forwarded" || key == "Via" ||
			key == "Upgrade" || key == "X-Family-Link" {
			w.WriteHeader(403)
			return
		}
	}
	if req.Method == "POST" && (len(req.Header.Values("Origin")) != 1 ||
		req.Header.Get("Origin") != "https://"+r.authority ||
		len(req.Header.Values("Content-Type")) != 1 || req.Header.Get("Content-Type") != "application/json") {
		w.WriteHeader(403)
		return
	}
	select {
	case r.active <- struct{}{}:
		defer func() { <-r.active }()
	default:
		w.WriteHeader(503)
		return
	}
	var body io.Reader
	if req.ContentLength > 0 {
		data, err := io.ReadAll(http.MaxBytesReader(w, req.Body, 128<<10))
		if err != nil || int64(len(data)) != req.ContentLength {
			w.WriteHeader(400)
			return
		}
		body = bytes.NewReader(data)
	}
	next, err := http.NewRequestWithContext(req.Context(), req.Method, r.local+req.RequestURI, body)
	if err != nil {
		w.WriteHeader(400)
		return
	}
	for _, key := range []string{"Origin", "Content-Type"} {
		if values := req.Header.Values(key); len(values) > 0 {
			next.Header[key] = values
		}
	}
	// Cookies are shared across ports. Keep the launch ticket out of the
	// separate Family lists installer, static assets and Google callbacks.
	if r.companion {
		var names []string
		switch {
		case req.Method == "POST" && req.RequestURI == "/exchange":
			names = []string{"__Host-family-icon", "__Host-family-icon-blocked"}
		case req.Method == "GET" && req.URL.Path == "/google-return":
			names = []string{"family-consent"}
		}
		for _, name := range names {
			if cookie, err := req.Cookie(name); err == nil {
				next.AddCookie(cookie)
			}
		}
	}
	next.Header.Set("X-Family-Link", r.secret)
	response, err := r.transport.RoundTrip(next)
	if err != nil {
		w.WriteHeader(503)
		return
	}
	defer response.Body.Close()
	for _, key := range []string{"Content-Type", "Content-Length", "Content-Security-Policy", "Referrer-Policy", "X-Content-Type-Options", "Set-Cookie", "Location"} {
		if values := response.Header.Values(key); len(values) > 0 {
			w.Header()[key] = values
		}
	}
	w.WriteHeader(response.StatusCode)
	_, _ = io.Copy(w, response.Body)
}

func serve(c command, saved home) error {
	upstream, err := netip.ParseAddrPort(strings.TrimPrefix(c.Local, "http://"))
	ip, mask := net.ParseIP(c.IP).To4(), net.IPMask(net.ParseIP(c.Mask).To4())
	ones, bits := mask.Size()
	if err != nil || !strings.HasPrefix(c.Local, "http://") || upstream.Addr().String() != "127.0.0.1" ||
		upstream.Port() == 0 || (c.Port != 8748 && c.Port != 8749) || len(c.Secret) != 64 ||
		ip == nil || !ip.IsPrivate() || bits != 32 || ones < 8 || ones > 30 {
		return errors.New("No suitable home network connection was found.")
	}
	port := strconv.Itoa(c.Port)
	site := saved.DNS.Hostname
	cert, err := serverCertificate(saved)
	if err != nil {
		return err
	}
	listener, err := net.Listen("tcp4", net.JoinHostPort(bindAddress(c.IP), port))
	if err != nil {
		return errors.New("Home network port " + port + " is already in use or unavailable. The other service has been left alone.")
	}
	defer listener.Close()
	handler := &route{
		local: c.Local, authority: site + ":" + port, secret: c.Secret,
		companion: c.Port == 8748,
		subnet:    &net.IPNet{IP: ip.Mask(mask), Mask: mask},
		active:    make(chan struct{}, 12),
		transport: &http.Transport{
			DialContext:        (&net.Dialer{Timeout: 2 * time.Second}).DialContext,
			DisableCompression: true, DisableKeepAlives: true, ResponseHeaderTimeout: 20 * time.Second,
		},
	}
	server := &http.Server{
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 12 * time.Second,
		WriteTimeout: 30 * time.Second, IdleTimeout: 20 * time.Second,
		MaxHeaderBytes: 16 << 10, Handler: handler, ErrorLog: log.New(io.Discard, "", 0),
	}
	var active atomic.Pointer[tls.Certificate]
	active.Store(&cert)
	policy := &tls.Config{MinVersion: tls.VersionTLS12, GetCertificate: func(hello *tls.ClientHelloInfo) (*tls.Certificate, error) {
		current := active.Load()
		peer, err := netip.ParseAddrPort(hello.Conn.RemoteAddr().String())
		if err != nil || !localPeer(peer.Addr(), handler.subnet) || !strings.EqualFold(hello.ServerName, site) || !time.Now().Before(current.Leaf.NotAfter) {
			return nil, errors.New("not a home connection")
		}
		return current, nil
	}}
	if err := report(reply{Host: site}); err != nil {
		return err
	}
	// Closing the input pipe or the parent job ends only this instance.
	go func() {
		defer server.Close()
		// A renewal can replace only the certificate for the same home.
		// Existing requests and approvals continue on the original connection.
		in := bufio.NewScanner(os.Stdin)
		in.Buffer(make([]byte, 4096), 256<<10)
		for in.Scan() {
			if len(bytes.TrimSpace(in.Bytes())) == 0 {
				continue
			}
			var msg struct{ State []byte }
			var next home
			if json.Unmarshal(in.Bytes(), &msg) != nil || json.Unmarshal(msg.State, &next) != nil ||
				next.Address != c.IP || next.DNS.Hostname != site {
				return
			}
			updated, err := serverCertificate(next)
			if err != nil {
				return
			}
			active.Store(&updated)
			if report(reply{Host: site, Expires: updated.Leaf.NotAfter.UTC().Format(time.RFC3339)}) != nil {
				return
			}
		}
	}()
	_ = server.Serve(tls.NewListener(listener, policy))
	return nil
}
