package main

import (
	"context"
	"errors"
	"net"
	"net/netip"
	"time"
)

// Never follow a different hostname destination or switch to plaintext when
// the router rejects an answer containing a private address.
func checkName(parent context.Context, host string, expected netip.Addr) error {
	ctx, cancel := context.WithTimeout(parent, 10*time.Second)
	defer cancel()
	for attempt := 0; attempt < 3; attempt++ {
		addresses, err := resolveHome(ctx, host, expected)
		if err == nil && len(addresses) > 0 {
			for _, addr := range addresses {
				if addr.Unmap() != expected {
					return errors.New("DNS points to a different device. Check the home network before sharing.")
				}
			}
			return nil
		}
		if attempt < 2 && !pause(ctx, time.Second) {
			break
		}
	}
	return errors.New("DNS could not find the home address. Give it a minute, check your router’s private DNS rules and try again. Never bypass a certificate warning.")
}

func pause(ctx context.Context, delay time.Duration) bool {
	select {
	case <-ctx.Done():
		return false
	case <-time.After(delay):
		return true
	}
}

func onHomeSubnet(peer netip.Addr, subnet *net.IPNet) bool {
	return peer.Is4() && peer.IsPrivate() && subnet.Contains(net.IP(peer.AsSlice()))
}
