//go:build !calendarqa

package main

import (
	"context"
	"crypto/x509"
	"net"
	"net/http"
	"net/netip"
)

const suffix = ".lancert.dev"

func bindAddress(ip string) string                      { return ip }
func localPeer(peer netip.Addr, subnet *net.IPNet) bool { return onHomeSubnet(peer, subnet) }
func trustedRoots(home) *x509.CertPool                  { return nil }
func testAnchor(home) []byte                            { return nil }
func resolveHome(ctx context.Context, host string, _ netip.Addr) ([]netip.Addr, error) {
	return net.DefaultResolver.LookupNetIP(ctx, "ip", host)
}
func lookupTXT(ctx context.Context, name string) ([]string, error) {
	return net.DefaultResolver.LookupTXT(ctx, name)
}
func authorityTransport(_ *home) http.RoundTripper { return &http.Transport{Proxy: nil} }
