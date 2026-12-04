import { createServer, request, type IncomingHttpHeaders } from 'node:http';
import { readFileSync } from 'node:fs';
import { demoDirectory, localhostRunOrigin, ngrokFreeOrigin, readDemoFiles } from '../backend/src/demo-files.ts';

const { config } = readDemoFiles(demoDirectory());
const ngrok = process.argv[2] === '--ngrok';
const publicOrigin = ngrok ? config.ngrokOrigin : config.publicOrigin;
const validOrigin = ngrok ? ngrokFreeOrigin : localhostRunOrigin;
if (!config.publicEditing || !publicOrigin || !validOrigin.test(publicOrigin) || !config.edgeOriginHost) {
  throw new Error('Configure the selected public HTTPS origin before starting the relay.');
}
const initialHost = new URL(publicOrigin).host;
const tunnelLog = ngrok ? undefined : process.env.JOURNEYIQ_PUBLIC_TUNNEL_LOG;
const originHost = config.edgeOriginHost;

function activeHost() {
  if (!tunnelLog) return initialHost;
  try {
    const log = readFileSync(tunnelLog, 'utf8');
    const announced = [...log.matchAll(/tunneled with tls termination, https:\/\/([a-z0-9-]+\.app\.lhr\.life)/g)].at(-1);
    return announced?.[1] ?? initialHost;
  } catch { return undefined; }
}

function withoutHopHeaders(headers: IncomingHttpHeaders) {
  const copy = { ...headers };
  const connection = typeof copy.connection === 'string' ? copy.connection.split(',').map(value => value.trim().toLowerCase()) : [];
  for (const name of [...connection, 'connection', 'host', 'keep-alive', 'proxy-authenticate',
    'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade']) delete copy[name];
  return copy;
}

const relay = createServer((incoming, outgoing) => {
  const publicHost = activeHost();
  const forwardedProtocol = incoming.headers['x-forwarded-proto'];
  if (!publicHost || incoming.headers.host !== publicHost || (forwardedProtocol && forwardedProtocol !== 'https') ||
      !incoming.url?.startsWith('/') || incoming.url.startsWith('//')) {
    outgoing.writeHead(400).end('Use the configured HTTPS workspace address.');
    return;
  }
  const upstream = request({
    host: '127.0.0.1', port: 5180, path: incoming.url, method: incoming.method,
    headers: { ...withoutHopHeaders(incoming.headers), host: originHost, 'x-forwarded-proto': 'https', 'x-forwarded-host': publicHost },
    timeout: 20000,
  }, response => {
    outgoing.writeHead(response.statusCode ?? 502, withoutHopHeaders(response.headers));
    response.pipe(outgoing);
  });
  upstream.on('timeout', () => upstream.destroy());
  upstream.on('error', () => {
    if (outgoing.headersSent) outgoing.destroy();
    else outgoing.writeHead(502).end('JourneyIQ is temporarily unavailable.');
  });
  outgoing.on('close', () => { if (!outgoing.writableFinished) upstream.destroy(); });
  incoming.pipe(upstream);
});
relay.requestTimeout = 20000;
relay.headersTimeout = 12000;
const relayPort = ngrok ? 5182 : 5181;
relay.listen(relayPort, '127.0.0.1', () => console.log(`JourneyIQ public relay listening on loopback port ${relayPort}.`));
