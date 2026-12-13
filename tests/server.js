// Static server for the tests, with switches to simulate a stalled network and a newer release.
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let slow = false, release = '';
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/__slow') { slow = url.searchParams.get('on') === '1'; return res.end('ok'); }
  if (url.pathname === '/__release') { release = url.searchParams.get('v') || ''; return res.end('ok'); }
  const isPage = url.pathname === '/' || url.pathname === '/index.html';
  const file = path.join(root, isPage ? 'index.html' : path.normalize(url.pathname));
  if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
  const send = () => fs.readFile(file, 'utf8', (err, body) => {
    if (err) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
    if (isPage && release) body = body.replace(/id="appVersion">[^<]*</, 'id="appVersion">' + release + '<');
    res.end(/\.(png)$/.test(file) ? fs.readFileSync(file) : body);
  });
  if (slow && isPage) setTimeout(send, 20000); else send();
}).listen(Number(process.env.PORT || 8124));
