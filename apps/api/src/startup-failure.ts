import { createServer } from 'node:http';

/**
 * Turns a start-up error into a short message that is safe to show anyone:
 * connection strings, passwords and keys are cut out.
 */
export function safeStartupMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const msg = raw
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s'"]+/gi, '[address hidden]')
    .replace(/(password|secret|key|token)\s*[=:]\s*\S+/gi, '$1=[hidden]')
    .split('\n')[0]
    .slice(0, 300);
  if (/password authentication failed|SASL|28P01/i.test(raw)) {
    return 'The database password is wrong. Copy a fresh connection string from Neon into DATABASE_URL and redeploy.';
  }
  if (/ENOTFOUND|getaddrinfo|ECONNREFUSED|timeout|terminating connection/i.test(raw)) {
    return `The API can't reach the database. Check DATABASE_URL in Vercel and that the Neon project is running. (${msg})`;
  }
  if (/Missing required environment variables/i.test(raw)) return `${msg}. Add them in Vercel, then redeploy.`;
  return `The API could not start: ${msg}`;
}

/**
 * If the API can't start (wrong database password, missing setting), keep a
 * tiny server running that answers every request with the reason, so the
 * website shows it instead of a bare "500".
 */
export function serveStartupFailure(err: unknown, port: number) {
  const message = safeStartupMessage(err);
  console.error('Divinifyy API failed to start:', err);
  createServer((_req, res) => {
    res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ code: 'STARTUP_FAILED', message }));
  }).listen(port);
}
