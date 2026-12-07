// Local-only preview for the static site and its DogBot API. Node 22+.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { parseEnv } = require('util');
const dogbot = require('../api/dogbot');
const root = path.resolve(__dirname, '..');
const port = Number(process.argv[2] || 8126);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.xml': 'application/xml', '.txt': 'text/plain', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

function loadSettings() {
    const file = path.join(root, '.env.local');
    if (!fs.existsSync(file)) return;
    const settings = parseEnv(fs.readFileSync(file, 'utf8'));
    for (const name of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'DOGBOT_FREE_TIER_CONFIRMED']) {
        if (Object.hasOwn(settings, name)) process.env[name] = settings[name];
    }
}

http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    let pathname;
    try { pathname = decodeURIComponent(new URL(req.url, `http://localhost:${port}`).pathname); }
    catch { res.writeHead(400); return res.end('Bad request'); }
    if (pathname === '/api/dogbot') {
        res.status = code => { res.statusCode = code; return res; };
        res.json = data => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(data)); };
        let bytes = 0;
        const chunks = [];
        try {
            for await (const chunk of req) {
                bytes += chunk.length;
                if (bytes > 12000) { res.status(413).json({ error: 'Request too large' }); return; }
                chunks.push(chunk);
            }
            req.body = Buffer.concat(chunks).toString('utf8');
            loadSettings();
            await dogbot(req, res);
        } catch { if (!res.writableEnded) res.status(500).json({ error: 'Preview unavailable' }); }
        return;
    }
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405); return res.end(); }
    const parts = pathname.split(/[\\/]/);
    if (parts.some(part => part.startsWith('.')) || ['api', 'lib', 'scripts', 'tests', 'admin'].includes(parts[1])) {
        res.writeHead(404); return res.end('Not found');
    }
    let file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    if (!path.extname(file) && fs.existsSync(file + '.html')) file += '.html';
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!types[path.extname(file)] || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.setHeader('Content-Type', types[path.extname(file)]);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
}).listen(port, 'localhost', () => console.log(`DogBot preview: http://localhost:${port}`));
