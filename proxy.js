/**
 * Palmindo CORS Proxy — Render.com ready
 * Deploy: https://render.com → New Web Service → connect GitHub repo
 */
const http = require('http');
const url  = require('url');

const PORT      = process.env.PORT || 3000;   // Render inject PORT otomatis
const ODOO_HOST = '210.79.190.129';
const ODOO_PORT = 10019;

const CORS = {
  'Access-Control-Allow-Origin'      : '*',
  'Access-Control-Allow-Methods'     : 'GET, POST, PUT, DELETE, OPTIONS, PATCH',
  'Access-Control-Allow-Headers'     : 'Content-Type, Authorization, Cookie, X-Requested-With',
  'Access-Control-Allow-Credentials' : 'true',
  'Access-Control-Expose-Headers'    : 'Set-Cookie',
};

let cookieJar = '';
function mergeCookies(a, b) {
  if (!b) return a;
  const map = {};
  (a + '; ' + b).split(';').forEach(c => {
    const [k, ...v] = c.trim().split('=');
    if (k) map[k.trim()] = v.join('=').trim();
  });
  return Object.entries(map).map(([k, v]) => `${k}=${v}`).join('; ');
}

http.createServer((req, res) => {

  // Health check untuk Render
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', odoo: `${ODOO_HOST}:${ODOO_PORT}` }));
    return;
  }

  // CORS preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    res.end();
    return;
  }

  // Forward ke Odoo
  let chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => {
    const body   = Buffer.concat(chunks);
    const cookie = mergeCookies(cookieJar, req.headers['cookie'] || '');

    const opts = {
      hostname        : ODOO_HOST,
      port            : ODOO_PORT,
      path            : req.url,
      method          : req.method,
      headers         : {
        ...req.headers,
        host            : `${ODOO_HOST}:${ODOO_PORT}`,
        'content-length': body.length,
        cookie,
      },
    };

    const pr = http.request(opts, pres => {
      (pres.headers['set-cookie'] || []).forEach(c => {
        cookieJar = mergeCookies(cookieJar, c.split(';')[0]);
      });

      const headers = { ...pres.headers, ...CORS };
      delete headers['transfer-encoding'];
      res.writeHead(pres.statusCode, headers);
      pres.pipe(res);

      console.log(`[${new Date().toLocaleTimeString()}] ${req.method} ${req.url.slice(0,60)} → ${pres.statusCode}`);
    });

    pr.on('error', err => {
      console.error('Proxy error:', err.message);
      res.writeHead(502, { ...CORS, 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });

    pr.write(body);
    pr.end();
  });

}).listen(PORT, () => {
  console.log(`✅ Palmindo Proxy running on port ${PORT}`);
  console.log(`   Forwarding → http://${ODOO_HOST}:${ODOO_PORT}`);
});
