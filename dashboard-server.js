// Dashboard backend — perma-login Google OAuth (refresh token flow)
// No npm dependencies. Run: node dashboard-server.js
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const url = require('url');
const querystring = require('querystring');

const PORT = parseInt(process.env.PORT || '5173', 10);
const ROOT = __dirname;
const TOKEN_FILE  = path.join(ROOT, '.gc-token.json');
const CONFIG_FILE = path.join(ROOT, '.gc-config.json');

const GOOGLE_AUTH_URL  = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/tasks',
  'openid',
  'email'
].join(' ');
const REDIRECT_URI = `http://localhost:${PORT}/oauth/callback`;

// ====== Storage ======
function loadJson(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function saveJson(file, obj) { fs.writeFileSync(file, JSON.stringify(obj, null, 2)); }
function loadConfig()  { return loadJson(CONFIG_FILE) || {}; }
function saveConfig(c) { saveJson(CONFIG_FILE, c); }
function loadTokens()  { return loadJson(TOKEN_FILE); }
function saveTokens(t) { saveJson(TOKEN_FILE, t); }
function clearTokens() { try { fs.unlinkSync(TOKEN_FILE); } catch {} }

// ====== HTTPS POST helper ======
function httpsPost(targetUrl, body) {
  return new Promise((resolve, reject) => {
    const u = new URL(targetUrl);
    const req = https.request({
      hostname: u.hostname,
      path: u.pathname + (u.search || ''),
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(body)
      }
    }, (res) => {
      let data = '';
      res.on('data', d => data += d);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

// ====== Token helpers ======
async function exchangeCode(code) {
  const c = loadConfig();
  const body = querystring.stringify({
    code,
    client_id: c.client_id,
    client_secret: c.client_secret,
    redirect_uri: REDIRECT_URI,
    grant_type: 'authorization_code'
  });
  const r = await httpsPost(GOOGLE_TOKEN_URL, body);
  if (r.status !== 200) throw new Error('Token exchange failed: ' + JSON.stringify(r.body));
  return r.body;
}

async function refreshAccessToken(refresh_token) {
  const c = loadConfig();
  const body = querystring.stringify({
    refresh_token,
    client_id: c.client_id,
    client_secret: c.client_secret,
    grant_type: 'refresh_token'
  });
  const r = await httpsPost(GOOGLE_TOKEN_URL, body);
  if (r.status !== 200) throw new Error('Token refresh failed: ' + JSON.stringify(r.body));
  return r.body;
}

async function getValidAccessToken() {
  const tokens = loadTokens();
  if (!tokens) return null;
  // Buffer of 60 s before expiry
  if (tokens.expiry && Date.now() < tokens.expiry - 60000) return tokens.access_token;
  if (!tokens.refresh_token) return null;
  try {
    const r = await refreshAccessToken(tokens.refresh_token);
    tokens.access_token = r.access_token;
    tokens.expiry = Date.now() + (r.expires_in - 60) * 1000;
    if (r.refresh_token) tokens.refresh_token = r.refresh_token; // some flows rotate
    saveTokens(tokens);
    return tokens.access_token;
  } catch (e) {
    console.error('[refresh] failed', e.message);
    // If refresh token revoked, clear
    if (String(e.message).includes('invalid_grant')) clearTokens();
    return null;
  }
}

// ====== Static file server ======
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js':   'application/javascript; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
  '.txt':  'text/plain; charset=utf-8',
};
function serveStatic(req, res) {
  let p = url.parse(req.url).pathname;
  if (p === '/') p = '/dashboard.html';
  // Prevent serving sensitive files
  if (p === '/.gc-token.json' || p === '/.gc-config.json' || p.startsWith('/.')) {
    res.writeHead(403); res.end('forbidden'); return;
  }
  const filePath = path.join(ROOT, p.slice(1));
  if (!filePath.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('not found'); return; }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}

// ====== Body parser ======
function readBody(req) {
  return new Promise((resolve, reject) => {
    let buf = '';
    req.on('data', d => buf += d);
    req.on('end', () => {
      try { resolve(buf ? JSON.parse(buf) : {}); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

// ====== HTTP server ======
const server = http.createServer(async (req, res) => {
  const u = url.parse(req.url, true);
  const method = req.method;

  try {
    // ---- OAuth flow ----
    if (u.pathname === '/oauth/start') {
      const c = loadConfig();
      if (!c.client_id || !c.client_secret) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h1>OAuth není nastaveno</h1><p>Otevři dashboard a vyplň Client ID + Client Secret.</p>');
        return;
      }
      const params = querystring.stringify({
        client_id: c.client_id,
        redirect_uri: REDIRECT_URI,
        response_type: 'code',
        scope: SCOPES,
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true'
      });
      res.writeHead(302, { Location: `${GOOGLE_AUTH_URL}?${params}` });
      res.end();
      return;
    }

    if (u.pathname === '/oauth/callback') {
      const code = u.query.code;
      const err  = u.query.error;
      if (err)  { res.writeHead(400); res.end('OAuth error: ' + err); return; }
      if (!code) { res.writeHead(400); res.end('no code'); return; }
      try {
        const t = await exchangeCode(code);
        if (!t.refresh_token) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end('<h1>Chybí refresh token</h1><p>Google ho nedodal. Přejdi na <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>, smaž oprávnění aplikace, a přihlas se znovu.</p>');
          return;
        }
        const tokens = {
          access_token:  t.access_token,
          refresh_token: t.refresh_token,
          expiry: Date.now() + (t.expires_in - 60) * 1000,
          scope: t.scope,
          obtained_at: Date.now()
        };
        saveTokens(tokens);
        // Friendly redirect
        res.writeHead(302, { Location: '/dashboard.html?signed_in=1' });
        res.end();
      } catch (e) {
        res.writeHead(500); res.end('OAuth callback error: ' + e.message);
      }
      return;
    }

    // ---- API ----
    if (u.pathname === '/api/gc-status') {
      const tokens = loadTokens();
      const config = loadConfig();
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({
        signedIn: !!tokens && !!tokens.refresh_token,
        hasConfig: !!(config.client_id && config.client_secret),
        clientId: config.client_id || null
      }));
      return;
    }

    if (u.pathname === '/api/gc-token') {
      const token = await getValidAccessToken();
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ access_token: token, signedIn: !!token }));
      return;
    }

    if (u.pathname === '/api/gc-logout' && method === 'POST') {
      clearTokens();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (u.pathname === '/api/gc-config' && method === 'POST') {
      const body = await readBody(req);
      const cid = (body.client_id || '').trim();
      const sec = (body.client_secret || '').trim();
      if (!cid || !sec) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Client ID a Client Secret jsou povinné' }));
        return;
      }
      saveConfig({ client_id: cid, client_secret: sec });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    // ---- Static ----
    serveStatic(req, res);
  } catch (e) {
    console.error('[server]', e);
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('server error: ' + e.message);
  }
});

server.listen(PORT, () => {
  const banner = `
=================================================
  Dashboard:   http://localhost:${PORT}/dashboard.html
  OAuth start: http://localhost:${PORT}/oauth/start
  Status:      ${loadTokens() ? 'PŘIHLÁŠEN ✅' : 'NEPŘIHLÁŠEN'}
  Config:      ${loadConfig().client_id ? 'NASTAVENO ✅' : 'CHYBÍ — nastav v dashboardu'}
=================================================
`;
  console.log(banner);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n❌ Port ${PORT} je obsazený. Ukončit starý server (Task Manager → node.exe) nebo restart Windows.`);
    process.exit(1);
  }
  throw e;
});
