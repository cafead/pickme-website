// Shows the iPad app's browser copy with a test cafe behind it, for screenshots and click tests in the cloud.
//   (cd ipad && npx expo export --platform web --output-dir /tmp/web) ; node tests/ipad/web.js [port 4000] [cafe http://localhost:3111] [/tmp/web]
const http = require('http');
const fs = require('fs');
const path = require('path');

const [, , port = '4000', cafe = 'http://localhost:3111', dir = '/tmp/web'] = process.argv;
const at = new URL(cafe);
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.ttf': 'font/ttf', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.css': 'text/css' };
http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(dir, path.normalize(p));
  if (p !== '/' && f.startsWith(dir) && fs.existsSync(f) && fs.statSync(f).isFile()) { res.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); return; }
  if (p === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); fs.createReadStream(path.join(dir, 'index.html')).pipe(res); return; }
  const up = http.request({ host: at.hostname, port: at.port, path: req.url, method: req.method, headers: { ...req.headers, host: at.host } }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
  up.on('error', () => { res.writeHead(502); res.end(); });
  req.pipe(up);
}).listen(Number(port), () => console.log(`http://localhost:${port} -> ${cafe}`));
