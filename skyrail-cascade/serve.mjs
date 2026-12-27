import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const html = readFileSync(new URL('./index.html', import.meta.url));

export function handler(req, res) {
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
  if (!['/', '/index.html'].includes(req.url.split('?')[0])) return res.writeHead(404).end();
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': html.length,
    'Cache-Control': 'no-cache',
  });
  res.end(req.method === 'HEAD' ? undefined : html);
}

export function localAddress(interfaces) {
  const names = Object.keys(interfaces).sort((a, b) => Number(b === 'en0') - Number(a === 'en0'));
  for (const name of names) {
    if (/^(lo|utun|bridge|docker|veth|tun|tap|wg)/i.test(name)) continue;
    const addr = interfaces[name]?.find(
      (a) => a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address),
    );
    if (addr) return addr.address;
  }
}

function serve() {
  const host = localAddress(networkInterfaces());
  if (!host) {
    console.error('请先让电脑和手机连上同一个局域网 Wi-Fi，再启动服务。');
    process.exitCode = 1;
    return;
  }
  const server = createServer(handler);
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE' && !server.listening && err.port === 8766) {
      server.listen(0, host);
      return;
    }
    console.error('启动失败：' + err.message);
    process.exitCode = 1;
  });
  server.on('listening', () => {
    const url = `http://${host}:${server.address().port}/`;
    console.log('\n  Skyrail Cascade · 天空滑道（手机与电脑需在同一 Wi-Fi）');
    console.log('  用手机相机扫码或在浏览器打开以下地址：\n');
    const qr = spawnSync('qrencode', ['-t', 'ANSIUTF8', '-m', '2', url], { encoding: 'utf8' });
    if (qr.status === 0) console.log(qr.stdout);
    console.log(`  ${url}\n  按 Control + C 停止分享。\n`);
  });
  server.listen(8766, host);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) serve();
