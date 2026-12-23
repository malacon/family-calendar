import { createServer } from 'node:net';
import { request } from 'node:https';
import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { action, button, expect, top, setting } from './windows/fixtures.ts';

export const homeName = 'cedar.test';
export const companion = 'https://' + homeName + ':8748/';
export const installer = 'https://' + homeName + ':8749/';
export const homeNetwork = (folder: string, changes: Record<string, string> = {}) =>
  writeFile(path.join(folder, 'home-network.json'), JSON.stringify({ profile: 'private', ...changes }));

export async function reservePort(port: 8748 | 8749) {
  const server = createServer((socket) => socket.end());
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return async () => {
    expect(server.listening).toBe(true);
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  };
}

export async function startAtHome(p: Page, folder: string, options: Record<string, string> = {}) {
  await homeNetwork(folder, options);
  await button(p, 'Settings').click();
  await setting(p, 'Phone companion');
  await action(p, 'Start sharing').click();
  await top(p)
    .getByRole('checkbox', { name: /I agree/ })
    .check();
  await action(p, 'Create address and share').click();
  await expect(top(p).getByLabel('Companion address')).toHaveText(companion, { timeout: 12000 });
}

// Loopback only. Validate the real TLS handshake, including name and trust, using
// the disposable certificate from this test profile. Don't modify Windows trust.
export async function visit(
  folder: string,
  url: string,
  headers: Record<string, string> = {},
  body?: string,
) {
  const dest = new URL(url);
  if (dest.hostname !== homeName || !['8748', '8749'].includes(dest.port))
    throw Error('Unexpected test URL');
  const ca = await readFile(path.join(folder, 'home-test-ca.pem'));
  return new Promise<{
    status: number;
    text: string;
    bytes: Buffer;
    expires: number;
    headers: import('node:http').IncomingHttpHeaders;
  }>((resolve, reject) => {
    const req = request(
      {
        host: '127.0.0.1',
        servername: dest.hostname,
        port: dest.port,
        ca,
        agent: false,
        path: dest.pathname + dest.search,
        method: body ? 'POST' : 'GET',
        headers: {
          Host: dest.host,
          ...headers,
          ...(body ? { 'Content-Length': String(Buffer.byteLength(body)) } : {}),
        },
        timeout: 12000,
      },
      (res) => {
        const expires = Date.parse(
          (res.socket as import('node:tls').TLSSocket).getPeerCertificate().valid_to,
        );
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () =>
          resolve({
            status: res.statusCode!,
            get text() {
              return this.bytes.toString();
            },
            bytes: Buffer.concat(chunks),
            expires,
            headers: res.headers,
          }),
        );
        res.on('error', reject);
      },
    );
    req.on('timeout', () => req.destroy(Error('Timed out waiting for local HTTPS')));
    req.on('error', reject);
    req.end(body);
  });
}

// The browser uses the reserved test hostname. Relay its actual requests to
// the test listener with a trust root limited to this one profile and socket.
export async function browseAtHome(page: Page, folder: string, onCookie?: (header: string) => void) {
  await page.route(companion + '**', async (route) => {
    const incoming = route.request();
    const original = await incoming.allHeaders();
    const forwarded: Record<string, string> = {};
    for (const h of ['origin', 'cookie', 'content-type']) {
      if (original[h]) forwarded[h] = original[h];
    }
    // WebKit on Windows intercepts before adding Cookie to the request.
    // Use its URL-scoped cookie jar only for this same-origin test relay.
    if (
      !forwarded.cookie &&
      page.context().browser()?.browserType().name() === 'webkit' &&
      incoming.url() === companion + 'exchange' &&
      original.origin === new URL(companion).origin
    ) {
      const cookies = await page.context().cookies(incoming.url());
      if (cookies.length) forwarded.cookie = cookies.map((c) => c.name + '=' + c.value).join('; ');
    }
    let response;
    try {
      response = await visit(folder, incoming.url(), forwarded, incoming.postData() ?? undefined);
    } catch (error) {
      // A phone keeps polling while sharing is stopped. It sees a refused connection.
      if ((error as NodeJS.ErrnoException).code !== 'ECONNREFUSED') throw error;
      return route.abort('connectionrefused');
    }
    for (const header of response.headers['set-cookie'] ?? []) onCookie?.(header);
    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(response.headers)) {
      if (!value || ['transfer-encoding', 'connection', 'content-length'].includes(key)) continue;
      headers[key] = String(value);
    }
    await route.fulfill({ status: response.status, headers, body: response.bytes });
  });
}
