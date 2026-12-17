import express from 'express';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const OWNER_EMAILS = new Set(['adsonkaleber@gmail.com', 'adsonkalebe@gmail.com']);

const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const COUNTS_FILE = path.join(UPLOADS_DIR, 'download-counts.json');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

let downloadCounts = {};
try {
  if (fs.existsSync(COUNTS_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(COUNTS_FILE, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      downloadCounts = parsed;
    }
  }
} catch {
  downloadCounts = {};
}

let firebaseApiKey = '';
let firebaseProjectId = '';
let firebaseDatabaseId = '(default)';
try {
  const cfgRaw = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw);
  firebaseApiKey = String(cfg?.apiKey || '');
  firebaseProjectId = String(cfg?.projectId || '');
  firebaseDatabaseId = String(cfg?.firestoreDatabaseId || '(default)') || '(default)';
} catch {
  firebaseApiKey = '';
}

const ALLOWED_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.ico',
  '.mp4',
  '.webm',
  '.mov',
  '.zip',
  '.rar',
  '.7z',
  '.ffx',
  '.aep',
  '.mogrt',
  '.pdf',
]);

const blockedPaths = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
  '/firebase.json',
  '/firebase-blueprint.json',
  '/firestore.rules',
  '/security_spec.md',
  '/eslint.config.js',
  '/Executar-Setup-GitHub-v2.bat',
  '/Setup-GitHub-v2.ps1',
  '/CNAME',
  '/README.md',
  '/uploads/download-counts.json',
]);

const LEGACY_REDIRECTS = new Map([
  ['/index.html', '/'],
  ['/projetos.html', '/projetos'],
  ['/servicos.html', '/servicos'],
  ['/downloads.html', '/downloads'],
  ['/comunidade.html', '/comunidade'],
  ['/contato.html', '/contato'],
]);

async function verifyGoogleAdminToken(idToken) {
  if (!idToken || !firebaseApiKey) return null;
  const endpoint = `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  const user = Array.isArray(data?.users) ? data.users[0] : null;
  if (!user) return null;
  const email = String(user.email || '').trim().toLowerCase();
  const verified = user.emailVerified === true;
  const isGoogle =
    Array.isArray(user.providerUserInfo) &&
    user.providerUserInfo.some((p) => p?.providerId === 'google.com');
  if (!verified || !isGoogle) {
    return null;
  }
  if (OWNER_EMAILS.has(email)) {
    return user;
  }
  if (!firebaseProjectId || !user.localId) {
    return null;
  }
  try {
    const adminUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseProjectId)}/databases/${encodeURIComponent(firebaseDatabaseId)}/documents/admins/${encodeURIComponent(user.localId)}`;
    const adminRes = await fetch(adminUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(4500),
    });
    if (!adminRes.ok) return null;
    const adminDoc = await adminRes.json();
    const fields = adminDoc?.fields || {};
    const active = fields.active?.booleanValue === true;
    const role = String(fields.role?.stringValue || '').toLowerCase();
    const docEmail = String(fields.email?.stringValue || '').trim().toLowerCase();
    if (active && role === 'admin' && docEmail === email) {
      return user;
    }
  } catch {
    return null;
  }
  return null;
}

app.use((req, res, next) => {
  if (blockedPaths.has(req.path) || req.path.startsWith('/.')) {
    return res.status(404).send('Not Found');
  }
  next();
});

app.get('/api/downloads/counts', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ counts: downloadCounts });
});

const ytInfoCache = new Map();
const YT_CACHE_TTL_MS = 10 * 60 * 1000;

app.get('/api/youtube/info', async (req, res) => {
  const rawId = String(req.query.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{11}$/.test(rawId)) {
    return res.status(400).json({ error: 'ID do YouTube inválido.' });
  }

  const cached = ytInfoCache.get(rawId);
  if (cached && Date.now() - cached.at < YT_CACHE_TTL_MS) {
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json(cached.data);
  }

  const watchUrl = `https://www.youtube.com/watch?v=${rawId}`;
  const result = {
    id: rawId,
    url: watchUrl,
    title: '',
    authorName: '',
    authorUrl: '',
    thumbnailUrl: `https://i.ytimg.com/vi/${rawId}/hqdefault.jpg`,
    description: '',
    viewCount: '',
    publishDate: '',
    lengthSeconds: 0,
  };

  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`;
    const oembedRes = await fetch(oembedUrl, {
      signal: AbortSignal.timeout(4500),
      headers: { 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8' },
    });
    if (oembedRes.ok) {
      const oembed = await oembedRes.json();
      result.title = String(oembed?.title || '').trim();
      result.authorName = String(oembed?.author_name || '').trim();
      result.authorUrl = String(oembed?.author_url || '').trim();
      if (oembed?.thumbnail_url) {
        result.thumbnailUrl = String(oembed.thumbnail_url);
      }
    }
  } catch {
    // continua com fallback caso oEmbed falhe
  }

  try {
    const pageRes = await fetch(watchUrl, {
      signal: AbortSignal.timeout(4500),
      headers: {
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        'User-Agent': 'Mozilla/5.0 (compatible; HiKalebPortfolio/1.0)',
      },
    });
    if (pageRes.ok) {
      const html = await pageRes.text();
      const marker = 'var ytInitialPlayerResponse = ';
      const idx = html.indexOf(marker);
      if (idx !== -1) {
        const rest = html.slice(idx + marker.length);
        const endIdx = rest.indexOf(';</script>');
        const jsonSlice = endIdx !== -1 ? rest.slice(0, endIdx) : '';
        if (jsonSlice) {
          try {
            const parsed = JSON.parse(jsonSlice);
            const details = parsed?.videoDetails || {};
            const micro = parsed?.microformat?.playerMicroformatRenderer || {};
            if (!result.title && details.title) result.title = String(details.title).trim();
            if (!result.authorName && details.author) result.authorName = String(details.author).trim();
            if (details.shortDescription) result.description = String(details.shortDescription).trim();
            if (details.viewCount) result.viewCount = String(details.viewCount).trim();
            if (details.lengthSeconds) result.lengthSeconds = Number(details.lengthSeconds) || 0;
            if (micro.publishDate) result.publishDate = String(micro.publishDate).trim();
            else if (micro.uploadDate) result.publishDate = String(micro.uploadDate).trim();
          } catch {
            // ignora erro de parse do JSON embutido
          }
        }
      }
    }
  } catch {
    // mantém os dados de oEmbed se a página HTML bloquear
  }

  ytInfoCache.set(rawId, { at: Date.now(), data: result });
  res.setHeader('Cache-Control', 'public, max-age=300');
  return res.json(result);
});

app.post('/api/downloads/:id/hit', async (req, res) => {
  const id = String(req.params.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) {
    return res.status(400).json({ error: 'ID inválido.' });
  }
  const current = Number(downloadCounts[id]) || 0;
  downloadCounts[id] = current + 1;
  try {
    await fsp.writeFile(COUNTS_FILE, JSON.stringify(downloadCounts, null, 2), 'utf8');
  } catch (err) {
    console.warn('Não foi possível persistir contagem de downloads:', err?.message || err);
  }
  return res.json({ id, count: downloadCounts[id] });
});

app.post(
  '/api/upload',
  express.raw({ type: '*/*', limit: '50mb' }),
  async (req, res) => {
    try {
      const authHeader = String(req.headers.authorization || '');
      const match = authHeader.match(/^Bearer\s+(.+)$/i);
      if (!match) {
        return res.status(401).json({ error: 'Token de autenticação ausente.' });
      }

      const adminUser = await verifyGoogleAdminToken(match[1].trim());
      if (!adminUser) {
        return res.status(403).json({ error: 'Acesso restrito ao administrador conectado com Google.' });
      }

      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ error: 'Arquivo vazio ou inválido.' });
      }

      const rawName = String(req.headers['x-filename'] || 'arquivo.bin');
      const baseName = path.basename(rawName);
      const ext = path.extname(baseName).toLowerCase();
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        return res.status(400).json({ error: `Extensão não permitida: ${ext || '(sem extensão)'}` });
      }

      const finalName = `${crypto.randomUUID()}${ext}`;
      const resolved = path.resolve(UPLOADS_DIR, finalName);
      if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
        return res.status(400).json({ error: 'Caminho de arquivo inválido.' });
      }

      await fsp.writeFile(resolved, req.body);
      return res.status(201).json({ url: `/uploads/${finalName}`, fileName: finalName });
    } catch (err) {
      console.error('Erro no upload:', err);
      return res.status(500).json({ error: 'Falha interna ao salvar o arquivo.' });
    }
  }
);

app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  })
);

app.use(
  '/assets',
  express.static(path.join(__dirname, 'public', 'assets'), {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    },
  })
);

app.use((req, res, next) => {
  const redir = LEGACY_REDIRECTS.get(req.path);
  if (redir) {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    return res.redirect(302, redir + qs);
  }
  next();
});

app.get(['/admin', '/admin.html'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(__dirname, 'admin.html'));
});

app.get(['/perfil', '/perfil.html'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(__dirname, 'perfil.html'));
});

app.use(
  express.static(__dirname, {
    index: false,
    setHeaders: (res, filePath) => {
      if (/\.(html|js|json)$/i.test(filePath)) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    },
  })
);

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return next();
  }
  if (
    req.path.startsWith('/api/') ||
    /\.(?:js|mjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|mp4|webm|mov|zip|rar|7z|ffx|aep|mogrt|pdf|json)$/i.test(req.path)
  ) {
    return res.status(404).send('Not Found');
  }
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
