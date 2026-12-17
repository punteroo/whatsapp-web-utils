import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import { createServer, type Server } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

/** A request the extension made to one of the services. */
export interface ReceivedRequest {
  url: string;
  headers: IncomingMessage['headers'];
  body: string;
}

/** The answer a service gives. */
export interface Reply {
  status?: number;
  body: unknown;
  delayMs?: number;
}

/** Stands in for WhatsApp Web, Groq and Gemini, so tests never reach the real ones. */
export class FakeServices {
  /** Every request made to Groq and Gemini, from first to last. */
  public readonly requests: Array<ReceivedRequest> = [];

  /** The answer to each address. The key is the host followed by the path. */
  public readonly replies = new Map<string, Reply>();

  #server!: Server;

  /**
   * Starts listening.
   *
   * @returns {Promise<number>} The port where every service is available.
   */
  public async start(): Promise<number> {
    const folder = mkdtempSync(join(tmpdir(), 'wwu-')),
      key = join(folder, 'key.pem'),
      cert = join(folder, 'cert.pem');

    // The extension only talks over HTTPS, so a throwaway certificate is needed.
    execFileSync(
      'openssl',
      `req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost -keyout ${key} -out ${cert}`.split(
        ' ',
      ),
      { stdio: 'ignore' },
    );

    const page = await build({
      entryPoints: ['test/e2e/fixtures/whatsapp.tsx'],
      bundle: true,
      write: false,
      jsx: 'automatic',
      define: { 'process.env.NODE_ENV': '"production"' },
    });

    const html = `<!doctype html><body style="background:#efeae2;font-family:sans-serif"><div id="app"></div><script>${page.outputFiles[0]!.text}</script>`;

    this.#server = createServer(
      { key: readFileSync(key), cert: readFileSync(cert) },
      async (request, response) => {
        const host = request.headers.host!.split(':')[0]!;

        if (host === 'web.whatsapp.com') {
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.end(html);
          return;
        }

        const chunks: Array<Buffer> = [];
        for await (const chunk of request) chunks.push(chunk);

        const url = host + request.url!,
          reply = this.replies.get(url);

        this.requests.push({
          url,
          headers: request.headers,
          body: Buffer.concat(chunks).toString(),
        });

        if (reply?.delayMs)
          await new Promise((resolve) => setTimeout(resolve, reply.delayMs));

        response.statusCode = reply ? (reply.status ?? 200) : 404;
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify(reply?.body ?? {}));
      },
    );

    await new Promise<void>((resolve) => this.#server.listen(0, resolve));

    return (this.#server.address() as { port: number }).port;
  }

  /** Stops listening. */
  public stop(): void {
    this.#server.closeAllConnections();
    this.#server.close();
  }
}
