import {
  collection,
  getDocs,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  db,
  escapeHtml,
} from './firebase.js';
import {
  CONTENT_DEFAULTS,
  PROJECT_CATEGORIES,
  DOWNLOAD_TYPES,
  cloneContentDefaults,
  normalizeProjectCategory,
  getProjectCategoryLabel,
  normalizeDownloadType,
  getDownloadTypeLabel,
  slugifyProject,
  normalizeRouteHref,
} from './content-defaults.js';
import {
  renderCommunityView,
  cleanupCommunityView,
} from './community.js';
import {
  subscribeDownloadVault,
  getCartItems,
  getHistoryEntries,
  isInCart,
  addToCart,
  removeFromCart,
  toggleCartItem,
  clearCart,
  recordDownload,
  removeHistoryEntry,
  clearHistory,
  triggerSingleFileDownload,
} from './downloads-cart.js';
import {
  mountTimelineShowcase,
  resolveVideoMedia,
} from './timeline-showcase.js';

const PREVIEW_DRAFT_KEY = 'hikalebPreviewDraft';
const BRAND_THEME_KEY = 'hikalebBrandTheme';
const CONTENT_VERSION_KEY = 'hikalebContentVersion';

/* ============ Helpers de Sanitização, URL, Discord e Formatação ============ */
function sanitizeHref(raw, fallback = '/') {
  const val = String(raw || '').trim();
  if (!val) return fallback;
  if (
    val.startsWith('#') ||
    val.startsWith('mailto:') ||
    val.startsWith('tel:') ||
    val.startsWith('https://') ||
    val.startsWith('http://')
  ) {
    return val;
  }
  if (/^[a-z0-9_.\-/]+(\?.*)?(#.*)?$/i.test(val) && !val.startsWith('//')) {
    return normalizeRouteHref(val, fallback);
  }
  return fallback;
}

function sanitizeMediaSrc(raw, fallback = '') {
  const val = String(raw || '').trim();
  if (!val) return fallback;
  if (val.startsWith('media/')) return '/' + val;
  if (
    val.startsWith('/uploads/') ||
    val.startsWith('/assets/') ||
    val.startsWith('/media/') ||
    val.startsWith('data:image/')
  ) {
    return val;
  }
  if (/^https?:\/\//i.test(val)) {
    return val;
  }
  return fallback;
}

function normalizeHexColor(hex, fallback = '#8B5CF6') {
  const m = String(hex || '').trim().match(/^#([0-9a-f]{6})$/i);
  return m ? `#${m[1].toUpperCase()}` : fallback;
}

function buildDefaultFaviconDataUri(colorHex = '#8B5CF6') {
  const hex = normalizeHexColor(colorHex, '#8B5CF6').replace('#', '%23');
  return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='16' fill='%2309090d'/%3E%3Cpath d='M16 14h9v14h14V14h9v36h-9V36H25v14h-9z' fill='${hex}'/%3E%3C/svg%3E`;
}

function mixHex(hex, targetRgb, weight) {
  const clean = normalizeHexColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const nr = Math.round(r * (1 - weight) + targetRgb[0] * weight);
  const ng = Math.round(g * (1 - weight) + targetRgb[1] * weight);
  const nb = Math.round(b * (1 - weight) + targetRgb[2] * weight);
  return {
    rgb: `${r},${g},${b}`,
    hex: `#${[nr, ng, nb].map((v) => v.toString(16).padStart(2, '0')).join('')}`,
  };
}

function readCachedBrandAccent() {
  try {
    const cached = JSON.parse(localStorage.getItem(BRAND_THEME_KEY) || 'null');
    return cached?.accent ? normalizeHexColor(cached.accent, '') : '';
  } catch {
    return '';
  }
}

function applyAccentTheme(colorHex, persist = true) {
  const base = normalizeHexColor(colorHex, '#8B5CF6');
  const root = document.documentElement;
  const clean = base.slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const hi = mixHex(base, [255, 255, 255], 0.25).hex;
  const soft = mixHex(base, [255, 255, 255], 0.45).hex;
  const tint = mixHex(base, [255, 255, 255], 0.68).hex;
  const deep = mixHex(base, [0, 0, 0], 0.24).hex;

  root.style.setProperty('--accent', base);
  root.style.setProperty('--accent-hi', hi);
  root.style.setProperty('--accent-deep', deep);
  root.style.setProperty('--accent-soft', soft);
  root.style.setProperty('--accent-tint', tint);
  root.style.setProperty('--accent-rgb', `${r},${g},${b}`);

  const isPreview = new URLSearchParams(location.search).get('preview') === '1';
  if (persist && !isPreview) {
    try {
      localStorage.setItem(
        BRAND_THEME_KEY,
        JSON.stringify({ accent: base, hi, deep, soft, tint, rgb: `${r},${g},${b}` })
      );
    } catch {
      // ignora erro de armazenamento local
    }
  }
}

function buildDiscordContactUrl(links) {
  const l = { ...CONTENT_DEFAULTS.links, ...(links || {}) };
  const rawUrl = String(l.discordUrl || '').trim();
  if (/^https?:\/\//i.test(rawUrl) && !/wa\.me|whatsapp\.com/i.test(rawUrl)) {
    return rawUrl;
  }
  return CONTENT_DEFAULTS.links.discordUrl;
}

function formatDatePtBr(iso) {
  const raw = String(iso || '').trim();
  if (!raw) return '—';
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function toSortTime(iso) {
  const d = new Date(iso || 0).getTime();
  return Number.isNaN(d) ? 0 : d;
}

function extractYouTubeId(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s, location.origin);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = u.pathname.split('/').filter(Boolean)[0] || '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      const v = u.searchParams.get('v') || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && /^(embed|shorts|live|v)$/i.test(parts[0]) && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return parts[1];
      }
    }
  } catch {
    return '';
  }
  return '';
}

const ytClientInfoCache = new Map();

function fetchYouTubeInfo(ytId) {
  const id = String(ytId || '').trim();
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) return Promise.resolve(null);
  if (ytClientInfoCache.has(id)) return ytClientInfoCache.get(id);

  const req = fetch(`/api/youtube/info?id=${encodeURIComponent(id)}`)
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null);
  ytClientInfoCache.set(id, req);
  return req;
}

function formatYtViewCount(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return '';
  try {
    return `${new Intl.NumberFormat('pt-BR', { notation: n >= 10000 ? 'compact' : 'standard', maximumFractionDigits: 1 }).format(n)} visualizações`;
  } catch {
    return `${n} visualizações`;
  }
}

function formatYtPublishDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
}

function hydrateYouTubeCardsInContainer(container) {
  if (!container) return;
  const targets = container.querySelectorAll('[data-yt-id]');
  targets.forEach((el) => {
    const ytId = el.dataset.ytId || '';
    if (!ytId) return;
    fetchYouTubeInfo(ytId).then((info) => {
      if (!info || !el.isConnected) return;
      const titleEl = el.querySelector('[data-yt-title]');
      if (titleEl && info.title) {
        const cur = titleEl.textContent.trim();
        if (!cur || /^Projeto\s+\d+$/i.test(cur)) {
          titleEl.textContent = info.title;
        }
      }
      const chanEl = el.querySelector('[data-yt-author]');
      if (chanEl && info.authorName) {
        chanEl.textContent = info.authorName;
      }
    });
  });
}

function getNormalizedProjects(projectsSection) {
  const d = CONTENT_DEFAULTS.projects;
  const rawItems = Array.isArray(projectsSection?.items) && projectsSection.items.length
    ? projectsSection.items
    : d.items;
  const usedSlugs = new Set();

  return rawItems.map((item, idx) => {
    const title = String(item?.title || `Projeto ${String(idx + 1).padStart(2, '0')}`).trim();
    const baseSlug = slugifyProject(item?.slug || title, item?.id || `projeto-${idx + 1}`);
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }
    usedSlugs.add(slug);

    const category = normalizeProjectCategory(item?.category);
    const rawVideoUrl = sanitizeMediaSrc(item?.videoUrl, '');
    const rawLink = sanitizeHref(item?.link, '/contato');
    const youtubeId = extractYouTubeId(rawVideoUrl) || extractYouTubeId(rawLink);
    const directVideoUrl = youtubeId && extractYouTubeId(rawVideoUrl) ? '' : rawVideoUrl;
    const rawThumb = sanitizeMediaSrc(item?.thumb, '');
    const thumb = rawThumb || (youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : '');

    return {
      id: String(item?.id || `proj-${idx + 1}`),
      slug,
      title,
      description: String(item?.description || 'Descrição do projeto').trim(),
      category,
      categoryLabel: getProjectCategoryLabel(category),
      tools: String(item?.tools || '').trim(),
      thumb,
      videoUrl: directVideoUrl,
      youtubeId,
      link: rawLink,
    };
  });
}

function inferDownloadProgram(item) {
  const hay = `${item?.program || ''} ${item?.badge || ''} ${item?.desc || ''}`.toLowerCase();
  if (item?.program && String(item.program).trim()) return String(item.program).trim();
  if (hay.includes('after effects') && hay.includes('premiere')) return 'After Effects · Premiere';
  if (hay.includes('davinci')) return 'DaVinci Resolve · Premiere';
  if (hay.includes('after effects') || /\bae\b/.test(hay)) return 'After Effects';
  if (hay.includes('premiere') || hay.includes('mogrt')) return 'Premiere Pro';
  if (hay.includes('photoshop')) return 'Photoshop';
  return 'Qualquer editor';
}

function getNormalizedDownloads(pluginsSection, serverCounts = {}) {
  const d = CONTENT_DEFAULTS.plugins;
  const rawItems = Array.isArray(pluginsSection?.items) && pluginsSection.items.length
    ? pluginsSection.items
    : d.items;

  return rawItems.map((item, idx) => {
    const id = String(item?.id || `dl-${idx + 1}`);
    const type = normalizeDownloadType(item?.type, item?.badge);
    const baseCount = Math.max(0, Number(item?.downloadsCount) || 0);
    const extraCount = Math.max(0, Number(serverCounts[id]) || 0);
    const version = String(item?.version || 'v1.0').trim();
    const size = String(item?.size || '—').trim();
    const date = String(item?.date || '2026-01-01').trim();
    const program = inferDownloadProgram(item);
    const fileUrl = sanitizeHref(item?.fileUrl, '/contato');
    const rawVersions = Array.isArray(item?.versions) ? item.versions : [];
    const versions = rawVersions
      .filter((v) => v && String(v.version || '').trim())
      .map((v) => ({
        version: String(v.version || '').trim(),
        date: String(v.date || '').trim(),
        size: String(v.size || '').trim(),
        notes: String(v.notes || '').trim(),
        fileUrl: sanitizeHref(v.fileUrl || item?.fileUrl, '/contato'),
      }));

    return {
      id,
      name: String(item?.name || `Recurso ${idx + 1}`).trim(),
      type,
      typeLabel: getDownloadTypeLabel(type),
      program,
      badge: String(item?.badge || getDownloadTypeLabel(type).toUpperCase()).trim(),
      version,
      size,
      date,
      downloadsCount: baseCount + extraCount,
      desc: String(item?.desc || '').trim(),
      fileUrl,
      versions,
    };
  });
}

const PLACEHOLDER_CARD_SVG =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5l5 2.5-5 2.5z"/></svg>';

function renderPlaceholderCardHtml({ tag = '', title = 'Projeto', desc = 'Descrição do projeto' } = {}) {
  return `<div class="hk-card-ph"><span class="hk-card-ph-ico" aria-hidden="true">${PLACEHOLDER_CARD_SVG}</span><div class="hk-card-ph-body">${tag ? `<span class="hk-card-ph-tag">${escapeHtml(tag)}</span>` : ''}<strong class="hk-card-ph-title">${escapeHtml(title)}</strong><small class="hk-card-ph-desc">${escapeHtml(desc || 'Descrição do projeto')}</small></div></div>`;
}

const SERVICE_ICONS = {
  film: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4"/></svg>',
  sparkles: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9z"/></svg>',
  palette: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 0 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.3-.3-.4-.4-.7-.4-1.2 0-.9.7-1.6 1.6-1.6H16a5 5 0 0 0 5-5c0-4-4-7.2-9-7.2z"/><circle cx="7.5" cy="10.5" r="1"/><circle cx="10.5" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/></svg>',
  wand: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 4l5 5L8 21l-5-5zM13 6l5 5"/></svg>',
  video: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="6" width="14" height="12" rx="2"/><path d="M16.5 10l5-3v10l-5-3z"/></svg>',
  layers: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5"/></svg>',
};

function formatHeadingSplit(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return escapeHtml(text || '');
  const first = escapeHtml(words.shift());
  return `${first} <span>${escapeHtml(words.join(' '))}</span>`;
}

/* ============ Estado Global do Conteúdo & Roteador SPA ============ */
let activeContent = cloneContentDefaults();
let serverDownloadCounts = {};
let cachedRemoteMap = null;
let cachedAt = 0;
let hasLoadedRemoteContent = false;
let hasDevStaffAccess = Boolean(window.HiKalebAuth?.hasStaffAccess?.());
let authResolvedOnce = false;

function hasDevSectionAccess() {
  return Boolean(hasDevStaffAccess || window.HiKalebAuth?.hasStaffAccess?.());
}

let currentProjectsFilter = 'all';
let currentProjectsTool = 'all';
let currentProjectsQuery = '';
let currentProjectsView = 'grid';
let currentProjectsPage = 1;
let currentDownloadsType = 'all';
let currentDownloadsSort = 'recent';
let dlVaultUnsub = null;
let activeTimelineCleanup = null;
let activeProjectsClockTimer = null;

/* ============ Som Ambiente Abafado da Sala (/projetos) ============ */
const OFFICE_TRACK_YT_ID = 'CVtvyJLccT4';

const ProjectsOfficeAudio = (() => {
  let ytApiPromise = null;
  let player = null;
  let playerReady = false;
  let mountEl = null;
  let mode = 'idle'; // 'idle' | 'office' | 'ducked'
  let scrollArmed = false;
  let userEnabled = true;
  let userVolume = 4; // bem baixinho por padrão (escala 0..15)
  let lastNonZeroVol = 4;
  let currentVol = 0;
  let rampTimer = null;
  let needleTimer = null;
  let osdTimer = null;
  let pendingPlay = false;
  let needlePending = false;
  let hasPlayedNeedleThisVisit = false;
  let scrollListenerBound = false;
  let gestureBound = false;
  let audioCtx = null;
  let noiseGain = null;
  let noiseNode = null;

  function loadYtApi() {
    if (window.YT?.Player) return Promise.resolve();
    if (ytApiPromise) return ytApiPromise;
    ytApiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve();
      };
      if (!document.querySelector('script[src*="youtube.com/iframe_api"]')) {
        const s = document.createElement('script');
        s.src = 'https://www.youtube.com/iframe_api';
        document.head.appendChild(s);
      }
    });
    return ytApiPromise;
  }

  function mapToYtVolume(vol) {
    if (!vol || vol <= 0) return 0;
    return Math.max(1, Math.min(12, Math.round(vol * 0.6)));
  }

  function ensureAudioCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) {
      audioCtx = new AC();
      const len = audioCtx.sampleRate * 2;
      const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.025 * white) / 1.025;
        const crackle = Math.random() < 0.00075 ? (Math.random() - 0.5) * 0.24 : 0;
        const hum = Math.sin((2 * Math.PI * 58 * i) / audioCtx.sampleRate) * 0.015;
        data[i] = last * 0.72 + crackle + hum;
      }
      noiseNode = audioCtx.createBufferSource();
      noiseNode.buffer = buf;
      noiseNode.loop = true;

      const lp = audioCtx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 290;

      noiseGain = audioCtx.createGain();
      noiseGain.gain.value = 0;
      noiseNode.connect(lp);
      lp.connect(noiseGain);
      noiseGain.connect(audioCtx.destination);
      noiseNode.start(0);
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playNeedleDropSfx() {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    try {
      const ctx = ensureAudioCtx();
      if (!ctx || ctx.state !== 'running') {
        needlePending = true;
        return false;
      }
      needlePending = false;
      const now = ctx.currentTime;

      // 1. Baque seco da agulha encostando no disco de vinil
      const thudOsc = ctx.createOscillator();
      const thudFilter = ctx.createBiquadFilter();
      const thudGain = ctx.createGain();
      thudOsc.type = 'triangle';
      thudOsc.frequency.setValueAtTime(84, now);
      thudOsc.frequency.exponentialRampToValueAtTime(34, now + 0.11);
      thudFilter.type = 'lowpass';
      thudFilter.frequency.value = 165;
      thudGain.gain.setValueAtTime(0.001, now);
      thudGain.gain.linearRampToValueAtTime(0.11, now + 0.014);
      thudGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
      thudOsc.connect(thudFilter);
      thudFilter.connect(thudGain);
      thudGain.connect(ctx.destination);
      thudOsc.start(now);
      thudOsc.stop(now + 0.16);

      // 2. Chiado inicial e estalos sutis da agulha no sulco antes da música entrar
      const dur = 0.95;
      const len = Math.floor(ctx.sampleRate * dur);
      const crackBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = crackBuf.getChannelData(0);
      for (let i = 0; i < len; i += 1) {
        const t = i / ctx.sampleRate;
        const env = t < 0.06 ? t / 0.06 : Math.max(0, 1 - (t - 0.06) / 0.88);
        const pop = Math.random() < 0.0032 ? (Math.random() - 0.5) * 0.65 : 0;
        ch[i] = ((Math.random() * 2 - 1) * 0.08 + pop) * env;
      }
      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = crackBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1350;
      bp.Q.value = 0.85;
      const crackGain = ctx.createGain();
      crackGain.gain.value = 0.075;
      crackSrc.connect(bp);
      bp.connect(crackGain);
      crackGain.connect(ctx.destination);
      crackSrc.start(now + 0.04);
      return true;
    } catch {
      needlePending = true;
      return false;
    }
  }

  function fadeVinylWarmth(targetFraction, timeConst = 0.25) {
    if (!audioCtx || !noiseGain) return;
    try {
      noiseGain.gain.setTargetAtTime(Math.max(0, targetFraction) * 0.013, audioCtx.currentTime, timeConst);
    } catch {}
  }

  function syncUi() {
    const bench = document.getElementById('pj-workbench-frame');
    const muteBtn = document.getElementById('pj-tv-vol-mute');
    const trackEl = document.getElementById('pj-pixel-track');
    const isPlayingState = userEnabled && userVolume > 0 && mode !== 'idle' && !scrollArmed;
    if (bench) {
      bench.classList.toggle('is-playing', isPlayingState);
      bench.classList.toggle('is-ducked', mode === 'ducked');
      bench.classList.toggle('is-muted', !userEnabled || userVolume === 0);
    }
    if (muteBtn) {
      const muted = !userEnabled || userVolume === 0;
      muteBtn.setAttribute('aria-pressed', String(muted));
      muteBtn.classList.toggle('is-muted', muted);
    }
    if (trackEl) {
      trackEl.classList.toggle('is-live', isPlayingState);
    }
  }

  function showTvVolumeOsd() {
    const osd = document.getElementById('pj-tv-vol-osd');
    if (!osd) return;
    if (osdTimer) {
      window.clearTimeout(osdTimer);
      osdTimer = null;
    }
    const muted = !userEnabled || userVolume === 0;
    const totalBars = 10;
    const filled = muted ? 0 : Math.max(1, Math.round((userVolume / 15) * totalBars));
    const barsText = '|'.repeat(filled) + '.'.repeat(totalBars - filled);
    osd.textContent = muted ? 'VOL MUDO' : `VOL ${barsText}`;
    osd.classList.add('is-visible');
    osdTimer = window.setTimeout(() => {
      osd.classList.remove('is-visible');
      osdTimer = null;
    }, 1850);
  }

  function rampVolume(targetVol, durationMs = 420, onDone) {
    if (rampTimer) {
      window.clearInterval(rampTimer);
      rampTimer = null;
    }
    const clamped = Math.max(0, Math.min(15, Number(targetVol) || 0));
    const ytTarget = clamped === 0 ? 0 : mapToYtVolume(clamped);
    fadeVinylWarmth(clamped > 0 ? Math.min(1.3, clamped / 5) : 0, durationMs > 700 ? 0.42 : 0.2);

    if (!player || !playerReady) {
      currentVol = ytTarget;
      if (onDone) onDone();
      return;
    }
    const startVol = currentVol;
    const steps = Math.max(6, Math.round(durationMs / 45));
    let step = 0;
    rampTimer = window.setInterval(() => {
      step += 1;
      const ratio = step / steps;
      const nextVol = Math.round(startVol + (ytTarget - startVol) * ratio);
      currentVol = nextVol;
      try {
        player.setVolume(nextVol);
      } catch {}
      if (step >= steps) {
        window.clearInterval(rampTimer);
        rampTimer = null;
        if (onDone) onDone();
      }
    }, 45);
  }

  function beginPlaybackWithNeedle() {
    if (!userEnabled || userVolume <= 0 || mode === 'idle') return;
    scrollArmed = false;
    const targetLogical = mode === 'ducked' ? 1 : userVolume;

    ensureAudioCtx();
    let delayMs = 0;
    if (!hasPlayedNeedleThisVisit) {
      hasPlayedNeedleThisVisit = true;
      const played = playNeedleDropSfx();
      if (played) delayMs = 680;
    }
    fadeVinylWarmth(Math.min(1.3, targetLogical / 5), 0.35);

    if (needleTimer) {
      window.clearTimeout(needleTimer);
      needleTimer = null;
    }

    const startYt = () => {
      if (!userEnabled || userVolume <= 0 || mode === 'idle') return;
      if (!player || !playerReady) {
        pendingPlay = true;
        return;
      }
      try {
        player.unMute();
        player.setVolume(0);
        currentVol = 0;
        player.playVideo();
        rampVolume(mode === 'ducked' ? 1 : userVolume, 760);
        pendingPlay = false;
      } catch {
        pendingPlay = true;
      }
    };

    if (delayMs > 0) {
      needleTimer = window.setTimeout(startYt, delayMs);
    } else {
      startYt();
    }
    syncUi();
  }

  function unbindScrollStart() {
    if (!scrollListenerBound) return;
    scrollListenerBound = false;
    window.removeEventListener('scroll', onFirstScrollTrigger);
    window.removeEventListener('wheel', onWheelOrTouchTrigger);
    window.removeEventListener('touchmove', onWheelOrTouchTrigger);
  }

  function onFirstScrollTrigger() {
    if (!scrollArmed || mode !== 'office') return;
    if (window.scrollY > 18) {
      unbindScrollStart();
      beginPlaybackWithNeedle();
    }
  }

  function onWheelOrTouchTrigger(ev) {
    if (!scrollArmed || mode !== 'office') return;
    if (ev.type === 'wheel' && ev.deltaY <= 0 && window.scrollY <= 8) return;
    unbindScrollStart();
    beginPlaybackWithNeedle();
  }

  function armScrollStart() {
    if (scrollListenerBound) return;
    scrollListenerBound = true;
    window.addEventListener('scroll', onFirstScrollTrigger, { passive: true });
    window.addEventListener('wheel', onWheelOrTouchTrigger, { passive: true });
    window.addEventListener('touchmove', onWheelOrTouchTrigger, { passive: true });
  }

  function bindFirstGesture() {
    if (gestureBound) return;
    gestureBound = true;
    const unlock = () => {
      gestureBound = false;
      document.removeEventListener('pointerdown', unlock, true);
      document.removeEventListener('keydown', unlock, true);
      if (mode === 'office' && !scrollArmed && userEnabled && userVolume > 0) {
        if (needlePending) playNeedleDropSfx();
        if (pendingPlay) beginPlaybackWithNeedle();
      }
    };
    document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    document.addEventListener('keydown', unlock, { capture: true, passive: true });
  }

  async function ensurePlayer() {
    if (player) return;
    if (!mountEl) {
      mountEl = document.createElement('div');
      mountEl.id = 'hk-office-audio-mount';
      mountEl.setAttribute('aria-hidden', 'true');
      mountEl.style.cssText = 'position:fixed;left:-9999px;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;';
      const target = document.createElement('div');
      target.id = 'hk-office-yt-node';
      mountEl.appendChild(target);
      document.body.appendChild(mountEl);
    }
    await loadYtApi();
    if (player || !window.YT?.Player) return;
    player = new window.YT.Player('hk-office-yt-node', {
      videoId: OFFICE_TRACK_YT_ID,
      width: '120',
      height: '80',
      playerVars: {
        autoplay: 0,
        controls: 0,
        disablekb: 1,
        fs: 0,
        loop: 1,
        playlist: OFFICE_TRACK_YT_ID,
        modestbranding: 1,
        rel: 0,
        playsinline: 1,
      },
      events: {
        onReady: () => {
          playerReady = true;
          try {
            player.setVolume(0);
          } catch {}
          if ((pendingPlay || (mode !== 'idle' && !scrollArmed)) && userEnabled && userVolume > 0) {
            beginPlaybackWithNeedle();
          }
          syncUi();
        },
        onStateChange: (ev) => {
          if (ev.data === window.YT?.PlayerState?.ENDED && mode !== 'idle' && !scrollArmed && userEnabled && userVolume > 0) {
            try {
              player.seekTo(0, true);
              player.playVideo();
            } catch {}
          }
        },
      },
    });
  }

  return {
    enterOffice() {
      const wasIdle = mode === 'idle';
      mode = 'office';
      if (wasIdle) hasPlayedNeedleThisVisit = false;
      ensurePlayer().catch(() => {});
      bindFirstGesture();

      if (window.scrollY > 18 && userEnabled && userVolume > 0) {
        scrollArmed = false;
        beginPlaybackWithNeedle();
      } else {
        scrollArmed = true;
        armScrollStart();
      }
      syncUi();
    },
    duckForVideo() {
      if (mode === 'idle') return;
      mode = 'ducked';
      unbindScrollStart();
      if (userEnabled && userVolume > 0 && !scrollArmed) {
        rampVolume(1, 520);
      }
      syncUi();
    },
    leaveOffice() {
      if (mode === 'idle') return;
      mode = 'idle';
      scrollArmed = false;
      pendingPlay = false;
      needlePending = false;
      unbindScrollStart();
      if (needleTimer) {
        window.clearTimeout(needleTimer);
        needleTimer = null;
      }
      rampVolume(0, 1300, () => {
        if (mode === 'idle' && player && playerReady) {
          try {
            player.pauseVideo();
          } catch {}
        }
      });
      syncUi();
    },
    stepVolume(delta) {
      const baseVol = !userEnabled || userVolume === 0 ? (delta > 0 ? 0 : lastNonZeroVol) : userVolume;
      const next = Math.max(0, Math.min(15, baseVol + delta));
      userVolume = next;
      if (next > 0) {
        lastNonZeroVol = next;
        userEnabled = true;
        if (mode === 'idle') mode = 'office';
        unbindScrollStart();
        if (scrollArmed || !hasPlayedNeedleThisVisit) {
          beginPlaybackWithNeedle();
        } else {
          rampVolume(mode === 'ducked' ? 1 : userVolume, 240);
        }
      } else {
        userEnabled = false;
        rampVolume(0, 320, () => {
          if (!userEnabled && player && playerReady) {
            try {
              player.pauseVideo();
            } catch {}
          }
        });
      }
      syncUi();
      showTvVolumeOsd();
    },
    toggleMute() {
      if (userEnabled && userVolume > 0) {
        lastNonZeroVol = userVolume;
        userEnabled = false;
        rampVolume(0, 380, () => {
          if (!userEnabled && player && playerReady) {
            try {
              player.pauseVideo();
            } catch {}
          }
        });
      } else {
        userEnabled = true;
        if (userVolume === 0) userVolume = lastNonZeroVol || 4;
        if (mode === 'idle') mode = 'office';
        unbindScrollStart();
        beginPlaybackWithNeedle();
      }
      syncUi();
      showTvVolumeOsd();
    },
    getState() {
      return { userEnabled, userVolume, mode, scrollArmed };
    },
    syncUi,
  };
})();

function syncHeaderCartBadge(cartCount) {
  const badge = document.getElementById('af-drop-dl-badge');
  if (!badge) return;
  const n = Math.max(0, Number(cartCount) || 0);
  badge.textContent = String(n);
  badge.hidden = n <= 0;
}

subscribeDownloadVault(({ cart }) => {
  syncHeaderCartBadge(cart.length);
});

function parseRoute(pathname = location.pathname) {
  const clean = String(pathname || '/').replace(/\/+$/, '') || '/';
  const lower = clean.toLowerCase();

  if (lower === '/' || lower === '/index.html') {
    return { name: 'home', activeNav: '/' };
  }
  if (lower === '/projetos' || lower === '/projetos.html') {
    return { name: 'projetos', activeNav: '/projetos' };
  }
  const watchMatch = clean.match(/^\/assistir\/([^/]+)$/i);
  if (watchMatch) {
    let originNav = '/';
    try {
      const ret = sessionStorage.getItem('hkWatchReturnTo') || '/';
      if (ret.startsWith('/projetos')) originNav = '/projetos';
      else if (ret.startsWith('/comunidade')) originNav = '/comunidade';
      else if (ret.startsWith('/downloads')) originNav = '/downloads';
      else if (ret.startsWith('/servicos')) originNav = '/servicos';
      else originNav = '/';
    } catch {}
    return { name: 'projeto-detail', slug: decodeURIComponent(watchMatch[1]), activeNav: originNav };
  }
  const projMatch = clean.match(/^\/projetos\/([^/]+)$/i);
  if (projMatch) {
    let originNav = '/projetos';
    try {
      const ret = sessionStorage.getItem('hkWatchReturnTo') || '';
      if (ret === '/') originNav = '/';
    } catch {}
    return { name: 'projeto-detail', slug: decodeURIComponent(projMatch[1]), activeNav: originNav };
  }
  if (lower === '/servicos' || lower === '/servicos.html') {
    return { name: 'servicos', activeNav: '/servicos' };
  }
  if (lower === '/downloads' || lower === '/downloads.html') {
    return { name: 'downloads', activeNav: '/downloads' };
  }
  if (lower === '/comunidade' || lower === '/comunidade.html') {
    return { name: 'comunidade', activeNav: '/comunidade' };
  }
  if (lower === '/contato' || lower === '/contato.html') {
    return { name: 'contato', activeNav: '/contato' };
  }
  return { name: 'not-found', activeNav: '' };
}

function updateDocumentMeta({ title, description }) {
  if (title) {
    document.title = title;
    const ogTitleEl = document.querySelector('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.setAttribute('content', title);
  }
  if (description) {
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', description);
    const ogDescEl = document.querySelector('meta[property="og:description"]');
    if (ogDescEl) ogDescEl.setAttribute('content', description);
  }
}

/* ============ Hidratação de Marca, Navegação, Rodapé e Modal ============ */
function hydrateBrandAndFooter(brand, links) {
  const d = CONTENT_DEFAULTS.brand;
  const b = { ...d, ...(brand || {}) };
  const l = { ...CONTENT_DEFAULTS.links, ...(links || {}) };
  const isPreview = new URLSearchParams(location.search).get('preview') === '1';
  const cachedAccent = readCachedBrandAccent();
  const accentHex = (hasLoadedRemoteContent || isPreview)
    ? normalizeHexColor(b.accentColor || d.accentColor, '#8B5CF6')
    : (cachedAccent || normalizeHexColor(b.accentColor || d.accentColor, '#8B5CF6'));

  if (hasLoadedRemoteContent || isPreview || cachedAccent) {
    applyAccentTheme(accentHex, hasLoadedRemoteContent && !isPreview);
  }

  const siteName = (b.siteName || d.siteName).trim() || 'hi_kaleb';
  const logoSrc = sanitizeMediaSrc(b.logoUrl, '');
  const noMark = b.customNoMark === true;
  const markSrc = sanitizeMediaSrc(
    noMark ? b.logoMarkUrl : (b.logoMarkUrl || d.logoMarkUrl),
    noMark ? '' : d.logoMarkUrl
  );
  const noFav = b.customNoFavicon === true;
  const favSrc = sanitizeMediaSrc(
    noFav ? b.faviconUrl : (b.faviconUrl || markSrc || d.faviconUrl),
    ''
  );

  document.querySelectorAll('.site-header .brand').forEach((brandEl) => {
    brandEl.setAttribute('href', '/');
    const img = brandEl.querySelector('.brand-img, img');
    const txt = brandEl.querySelector('.brand-text');
    if (logoSrc) {
      if (img) {
        img.src = logoSrc;
        img.alt = siteName;
        img.hidden = false;
      }
      if (txt) txt.hidden = true;
    } else if (markSrc) {
      if (img) {
        img.src = markSrc;
        img.alt = '';
        img.hidden = false;
      }
      if (txt) {
        txt.textContent = siteName;
        txt.hidden = false;
      }
    } else {
      if (img) {
        img.hidden = true;
        img.removeAttribute('src');
      }
      if (txt) {
        txt.textContent = siteName;
        txt.hidden = false;
      }
    }
  });

  document.querySelectorAll('.site-footer .flogo-wrap').forEach((wrapEl) => {
    const img = wrapEl.querySelector('.flogo');
    const txt = wrapEl.querySelector('.flogo-text');
    if (markSrc) {
      if (img) {
        img.src = markSrc;
        img.alt = siteName;
        img.hidden = false;
      }
      if (txt) {
        txt.textContent = siteName;
        txt.hidden = false;
      }
    } else {
      if (img) {
        img.hidden = true;
        img.removeAttribute('src');
      }
      if (txt) {
        txt.textContent = siteName;
        txt.hidden = false;
      }
    }
  });

  const favLink = document.querySelector('link[rel="icon"]');
  if (favLink) {
    const finalFav = favSrc || buildDefaultFaviconDataUri(accentHex);
    favLink.setAttribute(
      'type',
      finalFav.startsWith('data:image/svg+xml') || finalFav.endsWith('.svg')
        ? 'image/svg+xml'
        : finalFav.endsWith('.ico')
          ? 'image/x-icon'
          : 'image/png'
    );
    favLink.setAttribute('href', finalFav);
  }

  const ogImg = sanitizeMediaSrc(b.ogImage, '');
  const ogImgEl = document.querySelector('meta[property="og:image"]');
  if (ogImgEl) {
    if (ogImg) ogImgEl.setAttribute('content', ogImg);
    else ogImgEl.removeAttribute('content');
  }

  const footer = document.querySelector('.site-footer');
  if (footer) {
    const fSmall = footer.querySelector('.f-small');
    if (fSmall) fSmall.textContent = b.footerCopyright || d.footerCopyright;

    const plainPs = [...footer.children].filter((el) => el.tagName === 'P' && !el.className);
    if (plainPs[0]) plainPs[0].textContent = b.ownerHeadline || d.ownerHeadline;
    if (plainPs[1]) plainPs[1].textContent = b.footerTagline || d.footerTagline;

    const fInfo = footer.querySelector('.f-info');
    if (fInfo) {
      const discordHandle = escapeHtml(String(l.discordHandle || CONTENT_DEFAULTS.links.discordHandle).trim());
      const discordHref = escapeHtml(buildDiscordContactUrl(l));
      const mail = escapeHtml(String(l.email || CONTENT_DEFAULTS.links.email).trim());
      fInfo.innerHTML = `Informações para contato:<br>Discord: <a href="${discordHref}" target="_blank" rel="noopener">${discordHandle}</a><br><a href="mailto:${mail}">${mail}</a>`;
    }

    const legalEl = footer.querySelector('.f-legal');
    const legalItems =
      Array.isArray(b.footerLegalLinks) && b.footerLegalLinks.length
        ? b.footerLegalLinks
        : d.footerLegalLinks;
    if (legalEl) {
      legalEl.innerHTML = legalItems
        .filter((item) => String(item?.label || '').trim())
        .map((item) => {
          const href = sanitizeHref(item.href, '/contato');
          return `<a href="${escapeHtml(href)}">${escapeHtml(item.label)}</a>`;
        })
        .join('');
    }
  }
}

function hydrateNavigation(navigation, activeNavPath, immediateGlider = true) {
  const d = CONTENT_DEFAULTS.navigation;
  const navData = { ...d, ...(navigation || {}) };
  const nav = document.getElementById('nav');

  if (nav) {
    const rawItems = Array.isArray(navData.items) && navData.items.length ? [...navData.items] : [...d.items];
    const visibleItems = rawItems.filter((item) => {
      if (!item || item.visible === false || !String(item.label || '').trim()) return false;
      const id = String(item.id || '').toLowerCase();
      const href = sanitizeHref(item.href, '/').split('#')[0].split('?')[0].replace(/\/+$/, '').toLowerCase();
      if (id === 'comunidade' || href === '/comunidade') return false;
      return true;
    });
    const normalizedLinks = visibleItems.map((item) => {
      const href = sanitizeHref(item.href, '/');
      const cleanHref = href.split('#')[0].split('?')[0].replace(/\/+$/, '') || '/';
      return {
        href,
        cleanHref,
        label: String(item.label || '').trim(),
      };
    });
    const navSig = normalizedLinks.map((it) => `${it.href}|${it.label}`).join(';;');

    if (nav.dataset.hkNavSig === navSig && nav.querySelector('.nav-pill-glider')) {
      const existingLinks = [...nav.querySelectorAll('a')];
      existingLinks.forEach((a, idx) => {
        const info = normalizedLinks[idx];
        if (!info) return;
        const isCurrent = Boolean(activeNavPath) && info.cleanHref.toLowerCase() === activeNavPath.toLowerCase();
        a.classList.toggle('is-active', isCurrent);
        if (isCurrent) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
    } else {
      const gliderHtml = '<span class="nav-pill-glider" aria-hidden="true"></span>';
      const linksHtml = normalizedLinks
        .map((info) => {
          const isCurrent = Boolean(activeNavPath) && info.cleanHref.toLowerCase() === activeNavPath.toLowerCase();
          return `<a href="${escapeHtml(info.href)}"${isCurrent ? ' class="is-active" aria-current="page"' : ''}>${escapeHtml(info.label)}</a>`;
        })
        .join('');
      nav.innerHTML = gliderHtml + linksHtml;
      nav.dataset.hkNavSig = navSig;
    }

    if (typeof window.HiKalebSyncNav === 'function') {
      window.HiKalebSyncNav(immediateGlider);
    }
  }

  const headerCta = document.querySelector('.header-actions .btn-header-cta');
  if (headerCta) {
    const rawLabel = String(navData.ctaLabel || '').trim();
    const rawHref = String(navData.ctaHref || '').trim();
    const isLegacyOrcamento =
      rawLabel.toLowerCase() === 'orçamento' && (!rawHref || rawHref === '/contato');
    const resolvedLabel = isLegacyOrcamento ? d.ctaLabel : (rawLabel || d.ctaLabel);
    const resolvedHref = isLegacyOrcamento ? d.ctaHref : sanitizeHref(rawHref || d.ctaHref, d.ctaHref);
    headerCta.textContent = resolvedLabel;
    headerCta.setAttribute('href', resolvedHref);
  }

  const searchInput = document.getElementById('search-inline-input');
  if (searchInput && (navData.searchPlaceholder || d.searchPlaceholder)) {
    searchInput.placeholder = navData.searchPlaceholder || d.searchPlaceholder;
  }
}

function hydratePluginsModal(plugins) {
  const d = CONTENT_DEFAULTS.plugins;
  const p = { ...d, ...(plugins || {}) };
  const items = getNormalizedDownloads(p, serverDownloadCounts);

  const modalTitle = document.getElementById('plugins-modal-title');
  if (modalTitle) modalTitle.textContent = p.modalTitle || d.modalTitle;

  const modalSub = document.querySelector('#plugins-modal .af-modal-sub');
  if (modalSub) modalSub.textContent = p.modalSubtitle || d.modalSubtitle;

  const modalPrimary = document.querySelector('#plugins-modal .af-modal-foot .btn-white');
  if (modalPrimary) {
    modalPrimary.textContent = p.modalPrimaryCta || d.modalPrimaryCta;
    modalPrimary.setAttribute('href', sanitizeHref(p.modalPrimaryHref, '/downloads'));
  }

  const listEl = document.querySelector('#plugins-modal .af-plugin-list');
  if (listEl) {
    listEl.innerHTML = items
      .map(
        (item) =>
          `<li><strong>${escapeHtml(item.name)}</strong> <small style="color:var(--accent-soft)">(${escapeHtml(item.version)})</small> — ${escapeHtml(item.desc)}</li>`
      )
      .join('');
  }
}

function updateSearchCatalog(content) {
  if (typeof window.HiKalebSetCatalog !== 'function') return;
  const catalog = [];
  getNormalizedProjects(content.projects).forEach((proj) => {
    catalog.push({
      label: proj.title,
      cat: proj.categoryLabel,
      tools: proj.tools,
      thumb: proj.thumb,
      href: `/projetos/${encodeURIComponent(proj.slug)}`,
    });
  });
  (content.services?.items || CONTENT_DEFAULTS.services.items).forEach((srv) => {
    catalog.push({
      label: srv.title,
      cat: 'Serviços',
      tools: '',
      thumb: '',
      href: '/servicos',
    });
  });
  if (hasDevSectionAccess()) {
    getNormalizedDownloads(content.plugins, serverDownloadCounts).forEach((dl) => {
      catalog.push({
        label: `${dl.name} (${dl.version})`,
        cat: `Downloads · ${dl.typeLabel}`,
        tools: dl.badge,
        thumb: '',
        href: '/downloads',
      });
    });
    catalog.push(
      { label: content.links?.channelTitle || 'Comunidade & Bastidores', cat: 'Comunidade', thumb: '', href: '/comunidade' }
    );
  } else {
    catalog.push(
      { label: 'Downloads & Recursos', cat: 'Em desenvolvimento', thumb: '', href: '/downloads' }
    );
    if (window.HiKalebAuth?.getState?.().user) {
      catalog.push(
        { label: 'Comunidade', cat: 'Em desenvolvimento', thumb: '', href: '/comunidade' }
      );
    }
  }
  catalog.push(
    { label: `Discord · ${content.links?.discordHandle || CONTENT_DEFAULTS.links.discordHandle}`, cat: 'Contato', thumb: '', href: '/contato' },
    { label: `Instagram · ${content.links?.instagramHandle || CONTENT_DEFAULTS.links.instagramHandle}`, cat: 'Contato', thumb: '', href: '/contato' },
    { label: 'LinkedIn & GitHub', cat: 'Contato', thumb: '', href: '/contato' }
  );
  window.HiKalebSetCatalog(catalog);
}

/* ============ VIEW 1: INÍCIO (ENXUTO) ============ */
function renderHomeView(root, content) {
  const h = { ...CONTENT_DEFAULTS.hero, ...(content.hero || {}) };
  const slides = Array.isArray(h.slides) && h.slides.length ? h.slides : CONTENT_DEFAULTS.hero.slides;
  const s = { ...CONTENT_DEFAULTS.series, ...(content.series || {}) };
  const allProjects = getNormalizedProjects(content.projects);
  const topProjects = allProjects.slice(0, 6);

  const slidesHtml = slides
    .map((slide, idx) => {
      const pLabel = slide.ctaPrimaryLabel || h.ctaPrimaryLabel || CONTENT_DEFAULTS.hero.ctaPrimaryLabel;
      const pHref = sanitizeHref(slide.ctaPrimaryHref || h.ctaPrimaryHref, '/projetos');
      const sLabel = slide.ctaSecondaryLabel || h.ctaSecondaryLabel || CONTENT_DEFAULTS.hero.ctaSecondaryLabel;
      const sHref = sanitizeHref(slide.ctaSecondaryHref || h.ctaSecondaryHref, '/contato');
      const videoSrc = sanitizeMediaSrc(slide.videoSrc, '');
      const imageSrc = sanitizeMediaSrc(slide.imageSrc, '');
      const bgClass = idx === 0 && !imageSrc ? 'hero-bg hero-bg-prompt' : 'hero-bg';
      let bgInner = '';
      if (imageSrc) bgInner += `<img src="${escapeHtml(imageSrc)}" alt="" width="1644" height="840">`;
      if (videoSrc) {
        bgInner += `<video src="${escapeHtml(videoSrc)}"${imageSrc ? ` poster="${escapeHtml(imageSrc)}"` : ''}${idx === 0 ? ' autoplay' : ''} muted loop playsinline preload="auto"></video>`;
      }
      const metaList = Array.isArray(slide.meta) ? slide.meta.filter((m) => String(m || '').trim()) : [];
      const metaHtml = metaList.length
        ? `<p class="hero-meta">${metaList.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}</p>`
        : '';
      const destHtml = String(slide.destaqueLabel || '').trim()
        ? `<p class="destaque"><span>${escapeHtml(slide.destaqueLabel)}</span></p>`
        : '';
      const titleTag = idx === 0 ? 'h1' : 'h2';
      const kickerHtml = slide.kicker
        ? `<p class="premium-kicker"><svg class="kicker-a" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4.5 13.5H11L9.5 22l9-12H12z"/></svg><span>${escapeHtml(slide.kicker)}</span></p>`
        : '';

      return `
        <div class="hero-slide${idx === 0 ? ' is-active' : ''}"
             data-slide="${idx}"
             ${idx !== 0 ? 'aria-hidden="true"' : ''}
             data-cta-primary-label="${escapeHtml(pLabel)}"
             data-cta-primary-href="${escapeHtml(pHref)}"
             data-cta-secondary-label="${escapeHtml(sLabel)}"
             data-cta-secondary-href="${escapeHtml(sHref)}">
          <div class="${bgClass}" aria-hidden="true">${bgInner}</div>
          <div class="hero-content">
            ${kickerHtml}
            <${titleTag} class="hero-display-title">${escapeHtml(slide.title || CONTENT_DEFAULTS.hero.slides[0].title)}</${titleTag}>
            ${metaHtml}
            ${destHtml}
            <p class="desc">${escapeHtml(slide.desc || '')}</p>
          </div>
        </div>
      `;
    })
    .join('');

  const tabsHtml = slides
    .map((slide, idx) => {
      const label = escapeHtml(slide.tabLabel || slide.title || `Slide ${idx + 1}`);
      const active = idx === 0;
      return `<button type="button" class="hero-tab${active ? ' is-active' : ''}" role="tab" aria-selected="${active}" data-target="${idx}"><span>${label}</span><i class="tab-bar"></i></button>`;
    })
    .join('');

  const validStats = Array.isArray(s.stats)
    ? s.stats.filter((st) => String(st?.value || '').trim() || String(st?.label || '').trim()).slice(0, 8)
    : [];

  const statsHtml = validStats.length
    ? `
      <section class="bar-wrap" id="home-stats-wrap" aria-label="Estatísticas e resultados">
        <div class="bar">
          <div class="bar-stats-grid">
            ${validStats
              .map(
                (st) => `
                  <div class="bar-stat-item">
                    <strong>${escapeHtml(String(st.value || '').trim())}</strong>
                    <span>${escapeHtml(String(st.label || '').trim())}</span>
                  </div>
                `
              )
              .join('')}
          </div>
        </div>
      </section>
    `
    : '';

  const categoryIconMap = {
    motion: SERVICE_ICONS.sparkles,
    documentario: SERVICE_ICONS.video,
    video: SERVICE_ICONS.film,
    design: SERVICE_ICONS.palette,
    programacao: SERVICE_ICONS.layers,
  };

  const siteName = (content.brand?.siteName || CONTENT_DEFAULTS.brand.siteName).trim() || 'hi_kaleb';
  const markSrc = sanitizeMediaSrc(content.brand?.logoMarkUrl, '');
  const creatorAvatarHtml = markSrc
    ? `<img src="${escapeHtml(markSrc)}" width="36" height="36" alt="${escapeHtml(siteName)}">`
    : `<span>${escapeHtml(siteName.slice(0, 1).toUpperCase())}</span>`;

  const buildYoutubeCardsHtml = (catFilter = 'all') => {
    const filtered = allProjects
      .filter((proj) => catFilter === 'all' || proj.category === catFilter)
      .slice(0, 6);

    if (!filtered.length) {
      return `
        <div class="hk-yt-empty">
          <strong>Nenhum projeto nessa categoria ainda</strong>
          <p>Escolha outra aba acima ou explore o catálogo completo de projetos.</p>
        </div>
      `;
    }

    return filtered
      .map((proj, idx) => {
        const toolsLine = String(proj.tools || '').trim();
        const metaText = `${proj.categoryLabel}${toolsLine ? ` · ${toolsLine}` : ''}`;
        const catIcon = categoryIconMap[proj.category] || PLACEHOLDER_CARD_SVG;
        const hasVideoSource = Boolean(proj.videoUrl || proj.youtubeId);
        const badgeLabel = hasVideoSource ? (proj.youtubeId ? 'YouTube · HD' : 'Vídeo · HD') : proj.categoryLabel;

        let thumbInner = '';
        if (proj.thumb) {
          thumbInner = `<img src="${escapeHtml(proj.thumb)}" width="480" height="270" alt="${escapeHtml(proj.title)}" loading="lazy" decoding="async">`;
          if (proj.videoUrl) {
            thumbInner += `<video class="hk-yt-hover-vid" src="${escapeHtml(proj.videoUrl)}" muted loop playsinline preload="none" aria-hidden="true"></video>`;
          }
        } else if (proj.videoUrl) {
          thumbInner = `<video class="hk-yt-hover-vid is-primary" src="${escapeHtml(proj.videoUrl)}" muted loop playsinline preload="metadata" aria-hidden="true"></video>`;
        } else {
          thumbInner = `
            <div class="pj-v-art hk-yt-art">
              <div class="pj-v-art-top">
                <span class="pj-v-art-ico" aria-hidden="true">${catIcon}</span>
                <span class="pj-v-art-cat">${escapeHtml(proj.categoryLabel)}</span>
              </div>
              <strong class="pj-v-art-title">${escapeHtml(proj.title)}</strong>
              ${toolsLine ? `<span class="pj-v-art-sub">${escapeHtml(toolsLine)}</span>` : ''}
            </div>
          `;
        }

        return `
          <article class="hk-yt-card is-animating" style="--pj-i:${Math.min(idx, 6)}"${proj.youtubeId ? ` data-yt-id="${escapeHtml(proj.youtubeId)}"` : ''}>
            <a href="/assistir/${encodeURIComponent(proj.slug)}" class="hk-yt-link" data-project-open aria-label="${escapeHtml(proj.title)}">
              <div class="hk-yt-thumb">
                ${thumbInner}
                <span class="hk-yt-stamp" aria-hidden="true">${escapeHtml(badgeLabel)}</span>
                <span class="hk-yt-play-hint" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></span>
                <span class="hk-yt-progress" aria-hidden="true"></span>
              </div>
              <div class="hk-yt-details">
                <span class="hk-yt-avatar" aria-hidden="true">${creatorAvatarHtml}</span>
                <div class="hk-yt-meta">
                  <h3 data-yt-title>${escapeHtml(proj.title)}</h3>
                  <span class="hk-yt-channel">
                    <span data-yt-author>${escapeHtml(siteName)}</span>
                    <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><path d="M6.8 10.3l2.1 2.1 4.4-4.6"/></svg>
                  </span>
                  <span class="hk-yt-subline">${escapeHtml(metaText)}</span>
                </div>
              </div>
            </a>
          </article>
        `;
      })
      .join('');
  };

  const countFilteredProjects = (catFilter = 'all') =>
    allProjects.filter((proj) => catFilter === 'all' || proj.category === catFilter).slice(0, 6).length;

  const rawHighlightsCta = String(s.highlightsCta || '').trim();
  const highlightsMoreLabel =
    !rawHighlightsCta || /^ver todos os projetos/i.test(rawHighlightsCta)
      ? 'Ver mais'
      : rawHighlightsCta;

  const ytChipsHtml = [
    `<button type="button" class="hk-yt-chip is-active" data-yt-cat="all" aria-pressed="true">Tudo</button>`,
    ...PROJECT_CATEGORIES.map(
      (cat) => `<button type="button" class="hk-yt-chip" data-yt-cat="${escapeHtml(cat.slug)}" aria-pressed="false">${escapeHtml(cat.label)}</button>`
    ),
  ].join('');

  const pHref0 = sanitizeHref(slides[0]?.ctaPrimaryHref || h.ctaPrimaryHref, '/projetos');
  const pLabel0 = slides[0]?.ctaPrimaryLabel || h.ctaPrimaryLabel || 'Ver projetos';
  const sHref0 = sanitizeHref(slides[0]?.ctaSecondaryHref || h.ctaSecondaryHref, '/contato');
  const sLabel0 = slides[0]?.ctaSecondaryLabel || h.ctaSecondaryLabel || 'Falar comigo';

  root.innerHTML = `
    <section class="hero" aria-label="Destaques hi_kaleb">
      <div class="hero-stage">
        ${slidesHtml}
        <div class="btns hero-static-btns">
          <a class="btn btn-white" href="${escapeHtml(pHref0)}">
            <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1l10 6-10 6z"/></svg>
            ${escapeHtml(pLabel0)}
          </a>
          <a class="btn btn-glass" href="${escapeHtml(sHref0)}">${escapeHtml(sLabel0)}</a>
        </div>

        <div class="hero-aside">
          <div class="hero-tabs" role="tablist" aria-label="Destaques do portfólio">
            ${tabsHtml}
          </div>
        </div>
      </div>
    </section>

    ${statsHtml}

    <section class="hk-premiere-section" id="hk-premiere-section" aria-label="Vídeos em destaque">
      <div class="hk-premiere-bg" aria-hidden="true">
        <div class="hk-edit-bg-grid"></div>
        <svg class="hk-edit-bg-graphics" viewBox="0 0 1440 720" preserveAspectRatio="xMidYMid slice">
          <defs>
            <filter id="hk-mb-soft" x="-25%" y="-25%" width="150%" height="150%">
              <feGaussianBlur stdDeviation="3.4 0.7"/>
            </filter>
            <filter id="hk-mb-fast" x="-30%" y="-25%" width="160%" height="150%">
              <feGaussianBlur stdDeviation="5.2 0.9"/>
            </filter>
          </defs>

          <!-- Bounding Box Transform + Cursor (Superior Esquerda) -->
          <g filter="url(#hk-mb-soft)" transform="translate(22 92) rotate(-7 132 90)">
            <rect x="20" y="24" width="208" height="118" fill="#1e1e24" fill-opacity="0.42" stroke="#d4d4d8" stroke-opacity="0.46" stroke-width="1.4"/>
            <rect x="16" y="20" width="8" height="8" fill="#e4e4e7" fill-opacity="0.65"/>
            <rect x="224" y="20" width="8" height="8" fill="#e4e4e7" fill-opacity="0.65"/>
            <rect x="16" y="138" width="8" height="8" fill="#e4e4e7" fill-opacity="0.65"/>
            <rect x="224" y="138" width="8" height="8" fill="#e4e4e7" fill-opacity="0.65"/>
            <path d="M228 140l17 26-8 1.5 4.5 9.5-4.5 2.1-4.5-9.5-5.6 5.4z" fill="#e4e4e7" fill-opacity="0.68"/>
          </g>

          <!-- Curva Bezier + Keyframe único (Inferior Esquerda) -->
          <g filter="url(#hk-mb-fast)" transform="translate(28 456) rotate(4 140 80)">
            <path d="M20 118C74 28 158 142 228 38" fill="none" stroke="#d4d4d8" stroke-opacity="0.46" stroke-width="1.8"/>
            <line x1="20" y1="118" x2="88" y2="26" stroke="#a1a1aa" stroke-opacity="0.4" stroke-width="1.2" stroke-dasharray="4 4"/>
            <circle cx="88" cy="26" r="4" fill="#0f0f12" stroke="#d4d4d8" stroke-opacity="0.6" stroke-width="1.6"/>
            <polygon points="124,78 132,86 124,94 116,86" fill="#e4e4e7" fill-opacity="0.58"/>
          </g>

          <!-- Tool Dock + Flyout + Lasso Loop (Direita) -->
          <g filter="url(#hk-mb-soft)" transform="translate(1134 112) rotate(6 155 180)">
            <rect x="26" y="16" width="52" height="236" rx="10" fill="#1b1b21" fill-opacity="0.72" stroke="#71717a" stroke-opacity="0.42" stroke-width="1.3"/>
            <rect x="33" y="46" width="38" height="34" rx="5" fill="none" stroke="#a1a1aa" stroke-opacity="0.32" stroke-width="1"/>
            <ellipse cx="52" cy="63" rx="10" ry="7.5" fill="none" stroke="#d4d4d8" stroke-opacity="0.6" stroke-width="1.4"/>
            <rect x="42" y="94" width="15" height="15" fill="none" stroke="#d4d4d8" stroke-opacity="0.55" stroke-width="1.4" stroke-dasharray="2.5 2"/>
            <path d="M43 134h14v14H43z" fill="none" stroke="#d4d4d8" stroke-opacity="0.5" stroke-width="1.4"/>
            <path d="M44 176l11-11 4 4-11 11-5 1z" fill="none" stroke="#d4d4d8" stroke-opacity="0.5" stroke-width="1.4"/>

            <rect x="74" y="46" width="184" height="90" rx="9" fill="#1e1e24" fill-opacity="0.76" stroke="#71717a" stroke-opacity="0.45" stroke-width="1.3"/>
            <line x1="74" y1="76" x2="258" y2="76" stroke="#ffffff" stroke-opacity="0.08" stroke-width="1"/>
            <line x1="74" y1="106" x2="258" y2="106" stroke="#ffffff" stroke-opacity="0.08" stroke-width="1"/>
            <ellipse cx="104" cy="61" rx="8.5" ry="6" fill="none" stroke="#d4d4d8" stroke-opacity="0.6" stroke-width="1.3"/>
            <line x1="122" y1="62" x2="200" y2="62" stroke="#d4d4d8" stroke-opacity="0.4" stroke-width="2" stroke-linecap="round"/>
            <line x1="122" y1="92" x2="210" y2="92" stroke="#d4d4d8" stroke-opacity="0.34" stroke-width="2" stroke-linecap="round"/>
            <line x1="122" y1="121" x2="214" y2="121" stroke="#d4d4d8" stroke-opacity="0.34" stroke-width="2" stroke-linecap="round"/>

            <ellipse cx="176" cy="228" rx="76" ry="44" transform="rotate(-12 176 228)" fill="none" stroke="#d4d4d8" stroke-opacity="0.44" stroke-width="1.8" stroke-dasharray="8 8"/>
            <path d="M206 258l17 22-8 1.6-2.5 8z" fill="#d4d4d8" fill-opacity="0.62"/>
          </g>
        </svg>
        <div class="hk-premiere-fade"></div>
      </div>
      <div class="hk-home-in">
        <div class="row-head hk-home-rowhead">
          <div>
            <p class="ct-kicker">MONITOR DE EDIÇÃO · SHOWREEL</p>
            <h2>Destaques na Timeline</h2>
          </div>
        </div>

        <div class="hk-premiere-slot hk-fc-host" id="hk-premiere-slot" data-premiere-slot="true"></div>
      </div>
    </section>

    <section class="hk-home-highlights hk-yt-section" aria-label="Destaques do Portfólio">
      <div class="hk-home-in">
        <div class="hk-yt-head">
          <div class="hk-yt-head-copy">
            <h2>${escapeHtml(s.highlightsTitle || 'Destaques do Portfólio')}</h2>
            <p class="hk-yt-count" id="hk-yt-count">${countFilteredProjects('all')} em destaque · Portfólio selecionado</p>
          </div>
          <div class="hk-yt-chips" id="hk-yt-chips" role="group" aria-label="Filtrar destaques por categoria">
            ${ytChipsHtml}
          </div>
        </div>

        <div class="hk-yt-grid" id="hk-yt-grid">
          ${buildYoutubeCardsHtml('all')}
        </div>

        <div class="hk-yt-footer">
          <span class="hk-yt-footer-line is-left" aria-hidden="true"></span>
          <a class="hk-yt-more" href="/projetos">
            <span>${escapeHtml(highlightsMoreLabel)}</span>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5l4.5 4.5L6 12.5"/></svg>
          </a>
          <span class="hk-yt-footer-line is-right" aria-hidden="true"></span>
        </div>
      </div>
    </section>
  `;

  if (typeof window.HiKalebInitHero === 'function') {
    window.HiKalebInitHero();
  }

  if (typeof activeTimelineCleanup === 'function') {
    activeTimelineCleanup();
    activeTimelineCleanup = null;
  }

  const nleSlot = document.getElementById('hk-premiere-slot');
  if (nleSlot) {
    const timelineCfg = { ...CONTENT_DEFAULTS.timeline, ...(content.timeline || {}) };
    activeTimelineCleanup = mountTimelineShowcase(nleSlot, {
      timelineConfig: timelineCfg,
      projectsFallback: allProjects,
      onWatchProject: (video) => {
        const slugKey = String(video?.slug || video?.id || '').trim();
        const destUrl = slugKey ? `/assistir/${encodeURIComponent(slugKey)}` : '/projetos';
        if (typeof window.HiKalebOpenProject === 'function') {
          window.HiKalebOpenProject(destUrl);
        } else {
          navigate(destUrl, { push: true, fromProjectOpen: true });
        }
      },
    });
  }

  // Filtro estilo YouTube e hover preview nos destaques
  const ytChips = document.getElementById('hk-yt-chips');
  const ytGrid = document.getElementById('hk-yt-grid');
  const ytCountEl = document.getElementById('hk-yt-count');

  const bindYtHoverVideos = () => {
    ytGrid?.querySelectorAll('.hk-yt-link').forEach((cardLink) => {
      const hoverVid = cardLink.querySelector('video.hk-yt-hover-vid');
      if (!hoverVid) return;
      cardLink.addEventListener('mouseenter', () => {
        hoverVid.classList.add('is-playing');
        hoverVid.play().catch(() => {});
      });
      cardLink.addEventListener('mouseleave', () => {
        hoverVid.classList.remove('is-playing');
        hoverVid.pause();
      });
    });
    hydrateYouTubeCardsInContainer(ytGrid);
  };
  bindYtHoverVideos();

  ytChips?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-yt-cat]');
    if (!btn || !ytGrid) return;
    const cat = btn.dataset.ytCat || 'all';
    ytChips.querySelectorAll('button[data-yt-cat]').forEach((b) => {
      const act = b === btn;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    const shownCount = countFilteredProjects(cat);
    if (ytCountEl) {
      const catText = cat === 'all' ? 'Portfólio selecionado' : btn.textContent.trim();
      ytCountEl.textContent = `${shownCount} em destaque · ${catText}`;
    }
    ytGrid.innerHTML = buildYoutubeCardsHtml(cat);
    bindYtHoverVideos();
  });
}

/* ============ VIEW 2: PROJETOS (ESTILO GALERIA PASTAS + PROGRAMAS 16:9) ============ */
const PROGRAM_BADGE_MAP = {
  'after-effects': { slug: 'after-effects', label: 'After Effects', code: 'Ae', bg: '#00005B', fg: '#9999FF', border: 'rgba(153,153,255,.34)' },
  'premiere': { slug: 'premiere', label: 'Premiere Pro', code: 'Pr', bg: '#00005B', fg: '#EA77FF', border: 'rgba(234,119,255,.34)' },
  'davinci': { slug: 'davinci', label: 'DaVinci Resolve', code: 'DR', bg: '#101d2e', fg: '#38BDF8', border: 'rgba(56,189,248,.34)' },
  'photoshop': { slug: 'photoshop', label: 'Photoshop', code: 'Ps', bg: '#001E36', fg: '#31A8FF', border: 'rgba(49,168,255,.34)' },
  'illustrator': { slug: 'illustrator', label: 'Illustrator', code: 'Ai', bg: '#2B0900', fg: '#FF9A00', border: 'rgba(255,154,0,.34)' },
  'figma': { slug: 'figma', label: 'Figma', code: 'Fg', bg: '#1f1635', fg: '#C084FC', border: 'rgba(192,132,252,.34)' },
  'cinema-4d': { slug: 'cinema-4d', label: 'Cinema 4D', code: 'C4', bg: '#0b193c', fg: '#60A5FA', border: 'rgba(96,165,250,.34)' },
  'audition': { slug: 'audition', label: 'Audition', code: 'Au', bg: '#002626', fg: '#2DD4BF', border: 'rgba(45,212,191,.34)' },
  'codigo': { slug: 'codigo', label: 'Código / Web', code: '</>', bg: '#132217', fg: '#4ADE80', border: 'rgba(74,222,128,.34)' },
};

function mapToolToProgramMeta(rawTool) {
  const key = String(rawTool || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (!key) return null;
  if (key.includes('after effects') || key === 'ae') return PROGRAM_BADGE_MAP['after-effects'];
  if (key.includes('premiere') || key === 'pr') return PROGRAM_BADGE_MAP.premiere;
  if (key.includes('davinci') || key.includes('resolve')) return PROGRAM_BADGE_MAP.davinci;
  if (key.includes('photoshop') || key === 'ps') return PROGRAM_BADGE_MAP.photoshop;
  if (key.includes('illustrator') || key === 'ai') return PROGRAM_BADGE_MAP.illustrator;
  if (key.includes('figma')) return PROGRAM_BADGE_MAP.figma;
  if (key.includes('cinema 4d') || key === 'c4d') return PROGRAM_BADGE_MAP['cinema-4d'];
  if (key.includes('audition')) return PROGRAM_BADGE_MAP.audition;
  if (
    key.includes('javascript') ||
    key.includes('typescript') ||
    key.includes('html') ||
    key.includes('css') ||
    key.includes('firebase') ||
    key.includes('node') ||
    key.includes('extendscript') ||
    key.includes('codigo') ||
    key.includes('react')
  ) {
    return PROGRAM_BADGE_MAP.codigo;
  }
  const slug = slugifyProject(rawTool, 'tool');
  return {
    slug,
    label: String(rawTool).trim(),
    code: String(rawTool).trim().slice(0, 2).toUpperCase(),
    bg: 'rgba(var(--accent-rgb), .2)',
    fg: '#e9d5ff',
    border: 'rgba(var(--accent-rgb), .4)',
  };
}

function getProjectProgramSlugs(proj) {
  const parts = String(proj?.tools || '')
    .split(/[·,/|]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const seen = new Map();
  parts.forEach((raw) => {
    const meta = mapToolToProgramMeta(raw);
    if (meta && !seen.has(meta.slug)) {
      seen.set(meta.slug, meta);
    }
  });
  return [...seen.values()];
}

function renderProjectsView(root, content) {
  const d = CONTENT_DEFAULTS.projects;
  const p = { ...d, ...(content.projects || {}) };
  const items = getNormalizedProjects(p).map((proj) => ({
    ...proj,
    programs: getProjectProgramSlugs(proj),
  }));

  const params = new URLSearchParams(location.search);
  const rawCatParam = params.get('categoria') || '';
  const validSlugs = new Set(PROJECT_CATEGORIES.map((c) => c.slug));
  if (rawCatParam) {
    const normParam = normalizeProjectCategory(rawCatParam);
    currentProjectsFilter = validSlugs.has(normParam) ? normParam : 'all';
  } else {
    currentProjectsFilter = 'all';
  }
  currentProjectsQuery = params.get('q') || '';
  currentProjectsTool = params.get('ferramenta') || 'all';
  currentProjectsView = params.get('view') === 'list' ? 'list' : 'grid';
  currentProjectsPage = Math.max(1, parseInt(params.get('pagina') || '1', 10) || 1);

  const counts = { all: items.length };
  PROJECT_CATEGORIES.forEach((c) => {
    counts[c.slug] = items.filter((it) => it.category === c.slug).length;
  });

  // Coleta programas ordenados por recorrência
  const programCounts = new Map();
  items.forEach((it) => {
    it.programs.forEach((prog) => {
      const prev = programCounts.get(prog.slug);
      if (prev) prev.count += 1;
      else programCounts.set(prog.slug, { ...prog, count: 1 });
    });
  });
  const programsList = [...programCounts.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  if (currentProjectsTool !== 'all' && !programCounts.has(currentProjectsTool)) {
    currentProjectsTool = 'all';
  }

  const allGridIcon = '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1.4"/><rect x="11" y="3" width="6" height="6" rx="1.4"/><rect x="3" y="11" width="6" height="6" rx="1.4"/><rect x="11" y="11" width="6" height="6" rx="1.4"/></svg>';
  const folderIcon = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M2.5 5.5A1.5 1.5 0 0 1 4 4h4l1.8 2H16a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5v-9z"/></svg>';

  const foldersHtml = [
    `<button type="button" class="pj-side-item${currentProjectsFilter === 'all' ? ' is-active' : ''}" data-filter="all" aria-pressed="${currentProjectsFilter === 'all'}">
      <span class="pj-side-left">${allGridIcon}<span>Todos os projetos</span></span>
      <span class="pj-side-count">${counts.all}</span>
    </button>`,
    ...PROJECT_CATEGORIES.map((cat) => {
      const isAct = currentProjectsFilter === cat.slug;
      return `<button type="button" class="pj-side-item${isAct ? ' is-active' : ''}" data-filter="${escapeHtml(cat.slug)}" aria-pressed="${isAct}">
        <span class="pj-side-left">${folderIcon}<span>${escapeHtml(cat.label)}</span></span>
        <span class="pj-side-count">${counts[cat.slug] || 0}</span>
      </button>`;
    }),
  ].join('');

  const programsHtml = programsList
    .map((prog) => {
      const isAct = currentProjectsTool === prog.slug;
      return `
        <button type="button" class="pj-side-item is-program${isAct ? ' is-active' : ''}" data-tool="${escapeHtml(prog.slug)}" aria-pressed="${isAct}">
          <span class="pj-side-left">
            <span class="pj-app-badge" style="background:${prog.bg};color:${prog.fg};border-color:${prog.border}">${escapeHtml(prog.code)}</span>
            <span>${escapeHtml(prog.label)}</span>
          </span>
          <span class="pj-side-count">${prog.count}</span>
        </button>
      `;
    })
    .join('');

  const audioState = ProjectsOfficeAudio.getState();
  const projectsLetterDefs = [
    { ch: 'P', cls: 'c-1' },
    { ch: 'R', cls: 'c-2' },
    { ch: 'O', cls: 'c-3' },
    { ch: 'J', cls: 'c-4' },
    { ch: 'E', cls: 'c-5' },
    { ch: 'T', cls: 'c-6' },
    { ch: 'O', cls: 'c-7' },
    { ch: 'S', cls: 'c-8' },
  ];
  const crtTitleMarkup = projectsLetterDefs
    .map((l) => `<span class="pj-cut-char ${l.cls}">${l.ch}</span>`)
    .join('');

  root.innerHTML = `
    <div class="ct-page pj-browser-page pj-retro-page">
      <section class="pj-office-hero" id="pj-office-hero" aria-label="Bancada de edição — Projetos hi_kaleb">
        <div class="pj-basement-light" aria-hidden="true"></div>
        <div class="pj-workbench-wrap">
          <div class="pj-workbench-frame" id="pj-workbench-frame">
            <img class="pj-workbench-photo" src="/src/assets/images/office_crt_turntable_bench_1797513583060.jpg" alt="Bancada de edição antiga com televisão de tubo e toca-disco em vinil" decoding="async">
            <div class="pj-vintage-grade" aria-hidden="true"></div>
            <div class="pj-film-grain" aria-hidden="true"></div>

            <!-- Brilho giratório no vinil & luz âmbar do toca-disco -->
            <div class="pj-tt-platter" aria-hidden="true"><span></span></div>
            <div class="pj-tt-strobe" aria-hidden="true"></div>

            <!-- Tubo de imagem da TV Sony PVM -->
            <div class="pj-pvm-screen" id="pj-pvm-screen" data-ch="0">
              <div class="pj-pvm-bars" aria-hidden="true"></div>
              <div class="pj-pvm-scanlines" aria-hidden="true"></div>
              <div class="pj-pvm-noise" aria-hidden="true"></div>

              <div class="pj-pvm-osd" id="pj-tv-vol-osd" aria-live="polite"></div>

              <div class="pj-pvm-center">
                <div class="pj-cutout-title" aria-label="Projetos">${crtTitleMarkup}</div>
                <h1 class="sr-only" id="pj-hero-title">${formatHeadingSplit(p.heroTitle || d.heroTitle)}</h1>
                <p class="pj-pvm-sub" id="pj-hero-sub">${escapeHtml(p.heroSubtitle || d.heroSubtitle)}</p>
              </div>

              <div class="pj-pixel-track${audioState.userEnabled && !audioState.scrollArmed ? ' is-live' : ''}" id="pj-pixel-track">
                Ain't No Love In The Heart Of The City
              </div>
            </div>

            <!-- Controles de volume acoplados exclusivamente na TV -->
            <div class="pj-tv-bezel-controls" role="group" aria-label="Volume da música na TV">
              <button type="button" class="pj-tv-knob" id="pj-tv-ch-btn" title="Alternar sinal da TV" aria-label="Alternar sinal da TV">CH</button>
              <button type="button" class="pj-tv-knob" id="pj-tv-vol-down" title="Diminuir música na TV" aria-label="Diminuir volume da música na TV">VOL -</button>
              <button type="button" class="pj-tv-knob is-mute${!audioState.userEnabled ? ' is-muted' : ''}" id="pj-tv-vol-mute" title="Mudo / Tocar na TV" aria-label="Silenciar ou ativar música na TV" aria-pressed="${!audioState.userEnabled}">MUDO</button>
              <button type="button" class="pj-tv-knob" id="pj-tv-vol-up" title="Aumentar música na TV" aria-label="Aumentar volume da música na TV">VOL +</button>
            </div>
          </div>
        </div>
        <div class="pj-workbench-fade" aria-hidden="true"></div>
      </section>

      <section class="ct-shell pj-browser-shell">
        <div class="pj-browser-layout">
          <aside class="pj-sidebar" id="pj-sidebar" aria-label="Pastas e programas">
            <button type="button" class="pj-side-mobile-toggle" id="pj-side-toggle" aria-expanded="false">
              <span>Pastas &amp; Programas</span>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 7.5L10 12l4.5-4.5"/></svg>
            </button>
            <div class="pj-side-inner" id="pj-side-inner">
              <div class="pj-side-group">
                <p class="pj-side-heading">PASTAS</p>
                <div class="pj-side-list" id="pj-filters" role="group" aria-label="Filtrar projetos por pasta">
                  ${foldersHtml}
                </div>
              </div>
              ${
                programsList.length
                  ? `
                    <div class="pj-side-group">
                      <p class="pj-side-heading">PROGRAMAS</p>
                      <div class="pj-side-list" id="pj-program-filters" role="group" aria-label="Filtrar projetos por programa">
                        ${programsHtml}
                      </div>
                    </div>
                  `
                  : ''
              }
            </div>
          </aside>

          <div class="pj-main">
            <nav class="pj-breadcrumb" id="pj-breadcrumb" aria-label="Localização atual"></nav>

            <div class="pj-main-head">
              <div class="pj-head-title-wrap">
                <h2 id="pj-active-heading">Todos os projetos</h2>
                <span class="pj-head-count" id="pj-active-count">0 vídeos</span>
              </div>

              <div class="pj-head-controls">
                <div class="pj-search-box pj-browser-search">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
                  <input type="search" id="pj-search-input" value="${escapeHtml(currentProjectsQuery)}" placeholder="Buscar vídeo ou ferramenta..." aria-label="Buscar projetos por título e ferramenta" autocomplete="off">
                </div>

                <div class="pj-view-switch" role="group" aria-label="Modo de visualização">
                  <button type="button" class="pj-view-btn${currentProjectsView === 'grid' ? ' is-active' : ''}" data-view="grid" aria-label="Visualização em grade" aria-pressed="${currentProjectsView === 'grid'}">
                    <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1.2"/><rect x="11" y="3" width="6" height="6" rx="1.2"/><rect x="3" y="11" width="6" height="6" rx="1.2"/><rect x="11" y="11" width="6" height="6" rx="1.2"/></svg>
                  </button>
                  <button type="button" class="pj-view-btn${currentProjectsView === 'list' ? ' is-active' : ''}" data-view="list" aria-label="Visualização em lista" aria-pressed="${currentProjectsView === 'list'}">
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5.5h12M4 10h12M4 14.5h12"/></svg>
                  </button>
                </div>

                <div class="pj-pager" id="pj-pager" aria-label="Paginação">
                  <span class="pj-pager-info" id="pj-pager-info">1 / 1</span>
                  <button type="button" class="pj-pager-btn" id="pj-page-prev" aria-label="Página anterior">
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12.5 5L7.5 10l5 5"/></svg>
                  </button>
                  <button type="button" class="pj-pager-btn" id="pj-page-next" aria-label="Próxima página">
                    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7.5 5l5 5-5 5"/></svg>
                  </button>
                </div>
              </div>
            </div>

            <div class="pj-browser-grid" id="pj-grid"></div>

            <div class="hk-empty-state" id="pj-empty" hidden>
              <span class="hk-empty-ico" aria-hidden="true">${PLACEHOLDER_CARD_SVG}</span>
              <h2 id="pj-empty-title">Nenhum projeto nessa categoria ainda</h2>
              <p id="pj-empty-desc">Tente escolher outra pasta, programa ou limpar o campo de busca.</p>
              <button type="button" class="btn btn-glass btn-sm" id="pj-reset-filters">Ver todos os projetos</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  `;

  const gridEl = document.getElementById('pj-grid');
  const emptyEl = document.getElementById('pj-empty');
  const emptyTitleEl = document.getElementById('pj-empty-title');
  const filterBar = document.getElementById('pj-filters');
  const progBar = document.getElementById('pj-program-filters');
  const searchInput = document.getElementById('pj-search-input');
  const resetBtn = document.getElementById('pj-reset-filters');
  const breadcrumbEl = document.getElementById('pj-breadcrumb');
  const headingEl = document.getElementById('pj-active-heading');
  const countEl = document.getElementById('pj-active-count');
  const pagerEl = document.getElementById('pj-pager');
  const pagerInfoEl = document.getElementById('pj-pager-info');
  const prevBtn = document.getElementById('pj-page-prev');
  const nextBtn = document.getElementById('pj-page-next');
  const viewSwitchEl = document.querySelector('.pj-view-switch');
  const sidebarEl = document.getElementById('pj-sidebar');
  const sideToggleBtn = document.getElementById('pj-side-toggle');

  sideToggleBtn?.addEventListener('click', () => {
    const isOpen = sidebarEl?.classList.toggle('is-open');
    sideToggleBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
  });

  const syncProjectsUrl = () => {
    const url = new URL(location.href);
    if (currentProjectsFilter && currentProjectsFilter !== 'all') {
      url.searchParams.set('categoria', currentProjectsFilter);
    } else {
      url.searchParams.delete('categoria');
    }
    if (currentProjectsTool && currentProjectsTool !== 'all') {
      url.searchParams.set('ferramenta', currentProjectsTool);
    } else {
      url.searchParams.delete('ferramenta');
    }
    const qTrim = currentProjectsQuery.trim();
    if (qTrim) url.searchParams.set('q', qTrim);
    else url.searchParams.delete('q');
    if (currentProjectsView === 'list') url.searchParams.set('view', 'list');
    else url.searchParams.delete('view');
    if (currentProjectsPage > 1) url.searchParams.set('pagina', String(currentProjectsPage));
    else url.searchParams.delete('pagina');
    history.replaceState({ hkSpa: true }, '', url.pathname + url.search + url.hash);
  };

  const renderFilteredGrid = () => {
    const qNorm = currentProjectsQuery
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    const filtered = items.filter((item) => {
      const catOk = currentProjectsFilter === 'all' || item.category === currentProjectsFilter;
      if (!catOk) return false;
      const toolOk =
        currentProjectsTool === 'all' ||
        item.programs.some((prog) => prog.slug === currentProjectsTool);
      if (!toolOk) return false;
      if (!qNorm) return true;
      const hay = `${item.title} ${item.tools} ${item.categoryLabel} ${item.description}`
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      return hay.includes(qNorm);
    });

    const activeCatObj = PROJECT_CATEGORIES.find((c) => c.slug === currentProjectsFilter);
    const activeCatLabel = activeCatObj ? activeCatObj.label : 'Todos os projetos';
    const activeToolObj = programCounts.get(currentProjectsTool);

    if (headingEl) {
      headingEl.textContent = activeToolObj && currentProjectsFilter === 'all' ? activeToolObj.label : activeCatLabel;
    }
    if (countEl) {
      countEl.textContent = `${filtered.length} ${filtered.length === 1 ? 'projeto' : 'projetos'}`;
    }
    if (breadcrumbEl) {
      const crumbs = [
        `<button type="button" class="pj-crumb-btn" data-crumb-reset>Projetos</button>`,
        `<span aria-hidden="true">›</span>`,
        `<span>Pastas</span>`,
        `<span aria-hidden="true">›</span>`,
        `<strong>${escapeHtml(activeCatLabel)}</strong>`,
      ];
      if (activeToolObj) {
        crumbs.push(`<span aria-hidden="true">›</span>`, `<strong>${escapeHtml(activeToolObj.label)}</strong>`);
      }
      breadcrumbEl.innerHTML = crumbs.join('');
    }

    const perPage = currentProjectsView === 'list' ? 8 : 9;
    const totalPages = Math.max(1, Math.ceil(filtered.length / perPage));
    if (currentProjectsPage > totalPages) currentProjectsPage = totalPages;

    if (pagerInfoEl) pagerInfoEl.textContent = `${currentProjectsPage} / ${totalPages}`;
    if (prevBtn) prevBtn.disabled = currentProjectsPage <= 1;
    if (nextBtn) nextBtn.disabled = currentProjectsPage >= totalPages;
    if (pagerEl) pagerEl.classList.toggle('is-single', totalPages <= 1);

    if (!filtered.length) {
      gridEl.innerHTML = '';
      gridEl.hidden = true;
      emptyEl.hidden = false;
      if (emptyTitleEl) {
        emptyTitleEl.textContent = qNorm
          ? 'Nenhum projeto encontrado para sua busca'
          : 'Nenhum projeto nessa categoria ainda';
      }
      return;
    }

    emptyEl.hidden = true;
    gridEl.hidden = false;
    gridEl.className = currentProjectsView === 'list' ? 'pj-browser-list' : 'pj-browser-grid';

    const startIdx = (currentProjectsPage - 1) * perPage;
    const pageItems = filtered.slice(startIdx, startIdx + perPage);

    gridEl.innerHTML = pageItems
      .map((item, idx) => {
        const metaLine = `${item.categoryLabel}${item.tools ? ` · ${item.tools}` : ''}`;
        let frameHtml = '';
        if (item.thumb) {
          frameHtml = `<img src="${escapeHtml(item.thumb)}" width="480" height="270" alt="${escapeHtml(item.title)}" loading="lazy" decoding="async">`;
          if (item.videoUrl || item.youtubeId) {
            frameHtml += `<span class="pj-v-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></span>`;
          }
        } else if (item.videoUrl) {
          frameHtml = `
            <video class="pj-v-video" src="${escapeHtml(item.videoUrl)}" muted loop playsinline preload="metadata" aria-hidden="true"></video>
            <span class="pj-v-play" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg></span>
          `;
        } else {
          const catIcon = SERVICE_ICONS[
            item.category === 'motion'
              ? 'sparkles'
              : item.category === 'documentario'
                ? 'video'
                : item.category === 'design'
                  ? 'palette'
                  : item.category === 'programacao'
                    ? 'layers'
                    : 'film'
          ] || PLACEHOLDER_CARD_SVG;
          frameHtml = `
            <div class="pj-v-art">
              <div class="pj-v-art-top">
                <span class="pj-v-art-ico" aria-hidden="true">${catIcon}</span>
                <span class="pj-v-art-cat">${escapeHtml(item.categoryLabel)}</span>
              </div>
              <strong class="pj-v-art-title">${escapeHtml(item.title)}</strong>
              ${item.tools ? `<span class="pj-v-art-sub">${escapeHtml(item.tools)}</span>` : ''}
            </div>
          `;
        }

        if (currentProjectsView === 'list') {
          return `
            <article class="pj-l-card is-animating" style="--pj-i:${Math.min(idx, 10)}"${item.youtubeId ? ` data-yt-id="${escapeHtml(item.youtubeId)}"` : ''}>
              <a href="/assistir/${encodeURIComponent(item.slug)}" data-project-open aria-label="${escapeHtml(item.title)}">
                <div class="pj-v-frame pj-l-thumb">${frameHtml}</div>
                <div class="pj-l-body">
                  <h3 data-yt-title>${escapeHtml(item.title)}</h3>
                  <p class="pj-v-meta">${escapeHtml(metaLine)}</p>
                  <p class="pj-l-desc">${escapeHtml(item.description)}</p>
                </div>
                <span class="pj-l-arrow" aria-hidden="true">Abrir vídeo ›</span>
              </a>
            </article>
          `;
        }

        return `
          <article class="pj-v-card is-animating" style="--pj-i:${Math.min(idx, 10)}" data-cat="${escapeHtml(item.category)}"${item.youtubeId ? ` data-yt-id="${escapeHtml(item.youtubeId)}"` : ''}>
            <a href="/assistir/${encodeURIComponent(item.slug)}" data-project-open aria-label="${escapeHtml(item.title)}">
              <div class="pj-v-frame">${frameHtml}</div>
              <div class="pj-v-info">
                <h3 data-yt-title>${escapeHtml(item.title)}</h3>
                <p class="pj-v-meta">${escapeHtml(metaLine)}</p>
              </div>
            </a>
          </article>
        `;
      })
      .join('');

    // Preview discreto de vídeo ao passar o mouse + hidratação YouTube
    gridEl.querySelectorAll('.pj-v-card a, .pj-l-card a').forEach((cardLink) => {
      const vid = cardLink.querySelector('video.pj-v-video');
      if (!vid) return;
      cardLink.addEventListener('mouseenter', () => {
        vid.play().catch(() => {});
      });
      cardLink.addEventListener('mouseleave', () => {
        vid.pause();
      });
    });
    hydrateYouTubeCardsInContainer(gridEl);
  };

  filterBar?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-filter]');
    if (!btn) return;
    currentProjectsFilter = btn.dataset.filter || 'all';
    currentProjectsPage = 1;
    filterBar.querySelectorAll('button[data-filter]').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    syncProjectsUrl();
    renderFilteredGrid();
  });

  progBar?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-tool]');
    if (!btn) return;
    const chosen = btn.dataset.tool || 'all';
    currentProjectsTool = currentProjectsTool === chosen ? 'all' : chosen;
    currentProjectsPage = 1;
    progBar.querySelectorAll('button[data-tool]').forEach((b) => {
      const active = b.dataset.tool === currentProjectsTool;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    syncProjectsUrl();
    renderFilteredGrid();
  });

  viewSwitchEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-view]');
    if (!btn) return;
    currentProjectsView = btn.dataset.view === 'list' ? 'list' : 'grid';
    currentProjectsPage = 1;
    viewSwitchEl.querySelectorAll('button[data-view]').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    syncProjectsUrl();
    renderFilteredGrid();
  });

  prevBtn?.addEventListener('click', () => {
    if (currentProjectsPage <= 1) return;
    currentProjectsPage -= 1;
    syncProjectsUrl();
    renderFilteredGrid();
  });

  nextBtn?.addEventListener('click', () => {
    currentProjectsPage += 1;
    syncProjectsUrl();
    renderFilteredGrid();
  });

  searchInput?.addEventListener('input', () => {
    currentProjectsQuery = searchInput.value;
    currentProjectsPage = 1;
    syncProjectsUrl();
    renderFilteredGrid();
  });

  const resetAllFilters = () => {
    currentProjectsFilter = 'all';
    currentProjectsTool = 'all';
    currentProjectsQuery = '';
    currentProjectsPage = 1;
    if (searchInput) searchInput.value = '';
    filterBar?.querySelectorAll('button[data-filter]').forEach((b) => {
      const active = b.dataset.filter === 'all';
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    progBar?.querySelectorAll('button[data-tool]').forEach((b) => {
      b.classList.remove('is-active');
      b.setAttribute('aria-pressed', 'false');
    });
    syncProjectsUrl();
    renderFilteredGrid();
  };

  resetBtn?.addEventListener('click', resetAllFilters);
  breadcrumbEl?.addEventListener('click', (e) => {
    if (e.target.closest('[data-crumb-reset]')) {
      resetAllFilters();
    }
  });

  const pvmScreenEl = document.getElementById('pj-pvm-screen');
  const tvChBtn = document.getElementById('pj-tv-ch-btn');
  const tvVolDownBtn = document.getElementById('pj-tv-vol-down');
  const tvVolMuteBtn = document.getElementById('pj-tv-vol-mute');
  const tvVolUpBtn = document.getElementById('pj-tv-vol-up');

  if (activeProjectsClockTimer) {
    window.clearInterval(activeProjectsClockTimer);
    activeProjectsClockTimer = null;
  }

  let channelMode = 0;
  tvChBtn?.addEventListener('click', () => {
    channelMode = (channelMode + 1) % 3;
    if (pvmScreenEl) {
      pvmScreenEl.dataset.ch = String(channelMode);
      pvmScreenEl.classList.remove('is-zapping');
      void pvmScreenEl.offsetWidth;
      pvmScreenEl.classList.add('is-zapping');
    }
  });

  tvVolDownBtn?.addEventListener('click', () => {
    ProjectsOfficeAudio.stepVolume(-2);
  });
  tvVolUpBtn?.addEventListener('click', () => {
    ProjectsOfficeAudio.stepVolume(2);
  });
  tvVolMuteBtn?.addEventListener('click', () => {
    ProjectsOfficeAudio.toggleMute();
  });

  ProjectsOfficeAudio.enterOffice();
  renderFilteredGrid();
}

/* ============ VIEW 3: PÁGINA DE REPRODUÇÃO (/assistir/:slug) — ESTILO YOUTUBE WATCH ============ */
function readWatchVotesMap() {
  try {
    return JSON.parse(localStorage.getItem('hikalebVideoVotes') || '{}') || {};
  } catch {
    return {};
  }
}

function writeWatchVotesMap(map) {
  try {
    localStorage.setItem('hikalebVideoVotes', JSON.stringify(map));
  } catch {}
}

function readSavedVideosMap() {
  try {
    return JSON.parse(localStorage.getItem('hikalebSavedVideos') || '{}') || {};
  } catch {
    return {};
  }
}

function writeSavedVideosMap(map) {
  try {
    localStorage.setItem('hikalebSavedVideos', JSON.stringify(map));
  } catch {}
}

function renderProjectDetailView(root, content, slug) {
  const items = getNormalizedProjects(content.projects);
  const slugLower = String(slug || '').toLowerCase();
  let project = items.find((it) => it.slug.toLowerCase() === slugLower || it.id.toLowerCase() === slugLower);

  if (!project) {
    const tlRaw = Array.isArray(content.timeline?.items) ? content.timeline.items : CONTENT_DEFAULTS.timeline.items;
    const tlMatch = tlRaw.find((v) => {
      const vSlug = slugifyProject(v?.slug || v?.title || '', v?.id || '');
      return vSlug.toLowerCase() === slugLower || String(v?.id || '').toLowerCase() === slugLower;
    });
    if (tlMatch) {
      const media = resolveVideoMedia(tlMatch.videoUrl || '', tlMatch.sourceType);
      const cat = normalizeProjectCategory(tlMatch.category);
      project = {
        id: String(tlMatch.id || slugLower),
        slug: slugifyProject(tlMatch.slug || tlMatch.title || '', slugLower),
        title: String(tlMatch.title || 'Projeto Timeline').trim(),
        description: String(tlMatch.description || 'Projeto exibido na Timeline do portfólio.').trim(),
        category: cat,
        categoryLabel: getProjectCategoryLabel(cat),
        tools: String(tlMatch.tools || 'Premiere Pro · After Effects').trim(),
        thumb: sanitizeMediaSrc(tlMatch.posterUrl || (media.youtubeId ? `https://i.ytimg.com/vi/${media.youtubeId}/hqdefault.jpg` : ''), ''),
        videoUrl: media.youtubeId ? '' : sanitizeMediaSrc(media.normalizedUrl, ''),
        youtubeId: media.youtubeId || '',
        link: '/contato',
      };
    }
  }

  if (!project) {
    renderNotFoundView(root, {
      title: 'Vídeo não encontrado',
      desc: 'O vídeo que você tentou abrir não existe ou foi removido do portfólio.',
      ctaHref: '/',
      ctaLabel: 'Voltar para o site',
    });
    return null;
  }

  let returnHref = '/';
  try {
    const storedRet = sessionStorage.getItem('hkWatchReturnTo') || '/';
    if (storedRet && !/^\/(?:assistir|projetos\/[^/]+)/i.test(storedRet)) {
      returnHref = storedRet;
    }
  } catch {}

  const toolsList = project.tools
    ? project.tools.split(/[·,/|]+/).map((t) => t.trim()).filter(Boolean)
    : [];

  const siteName = (content.brand?.siteName || CONTENT_DEFAULTS.brand.siteName).trim() || 'hi_kaleb';
  const markSrc = sanitizeMediaSrc(content.brand?.logoMarkUrl, '');
  const creatorAvatarHtml = markSrc
    ? `<img src="${escapeHtml(markSrc)}" width="40" height="40" alt="${escapeHtml(siteName)}">`
    : `<span>${escapeHtml(siteName.slice(0, 1).toUpperCase())}</span>`;

  const ytId = project.youtubeId || '';
  const hasYouTube = Boolean(ytId);
  const hasDirectVideo = Boolean(!hasYouTube && project.videoUrl);
  const isOpeningVideo = document.documentElement.dataset.hkProjectOpening === '1';
  if (isOpeningVideo) {
    delete document.documentElement.dataset.hkProjectOpening;
  }

  let mediaMarkup = '';
  if (hasYouTube) {
    mediaMarkup = `
      <iframe
        class="ytw-yt-iframe"
        id="ytw-yt-iframe"
        src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?autoplay=1&rel=0&modestbranding=1&playsinline=1"
        title="${escapeHtml(project.title)}"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowfullscreen></iframe>
    `;
  } else if (hasDirectVideo) {
    mediaMarkup = `
      <video class="ytw-video" id="ytw-video" src="${escapeHtml(project.videoUrl)}"${project.thumb ? ` poster="${escapeHtml(project.thumb)}"` : ''} playsinline preload="auto"></video>
    `;
  } else if (project.thumb) {
    mediaMarkup = `<img class="ytw-cover" src="${escapeHtml(project.thumb)}" alt="${escapeHtml(project.title)}">`;
  } else {
    mediaMarkup = `
      <div class="pjd-placeholder ytw-placeholder">
        <span class="hk-card-ph-ico" aria-hidden="true">${PLACEHOLDER_CARD_SVG}</span>
        <strong>${escapeHtml(project.title)}</strong>
        <span>${escapeHtml(project.categoryLabel)}</span>
      </div>
    `;
  }

  const discordUrl = buildDiscordContactUrl(content.links);
  const ytWatchHref = hasYouTube ? `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}` : '';
  const hasExternalLink =
    !hasYouTube &&
    project.link &&
    project.link !== '/contato' &&
    project.link !== 'contato.html' &&
    project.link !== '#';
  const isExt = /^https?:\/\//i.test(project.link);
  const externalActionHref = ytWatchHref || (hasExternalLink ? project.link : '');
  const externalActionLabel = ytWatchHref ? 'Ver no YouTube' : 'Abrir link';

  // Votos & salvos persistidos por projeto
  const votesMap = readWatchVotesMap();
  const savedMap = readSavedVideosMap();
  const voteEntry = votesMap[project.slug] || { vote: null, likes: 0 };
  const isSavedInitial = Boolean(savedMap[project.slug]);

  // Ordenar vídeos relacionados priorizando a mesma categoria primeiro
  const others = items.filter((it) => it.slug !== project.slug);
  const sameCat = others.filter((it) => it.category === project.category);
  const diffCat = others.filter((it) => it.category !== project.category);
  const upNextAll = [...sameCat, ...diffCat];

  const buildUpNextHtml = (filterMode = 'all') => {
    const filtered = upNextAll
      .filter((rel) => {
        if (filterMode === 'same') return rel.category === project.category;
        if (filterMode === 'video') return Boolean(rel.videoUrl || rel.youtubeId);
        return true;
      })
      .slice(0, 10);

    if (!filtered.length) {
      return `
        <div class="ytw-next-empty">
          <strong>Nenhum outro vídeo nessa filtragem</strong>
          <p>Mostre todos os vídeos acima para continuar assistindo.</p>
        </div>
      `;
    }

    return filtered
      .map((rel) => {
        let thumbInner = '';
        if (rel.thumb) {
          thumbInner = `<img src="${escapeHtml(rel.thumb)}" width="336" height="188" alt="${escapeHtml(rel.title)}" loading="lazy" decoding="async">`;
          if (rel.videoUrl) {
            thumbInner += `<video class="ytw-next-hover-vid" src="${escapeHtml(rel.videoUrl)}" muted loop playsinline preload="none" aria-hidden="true"></video>`;
          }
        } else if (rel.videoUrl) {
          thumbInner = `<video class="ytw-next-hover-vid is-primary" src="${escapeHtml(rel.videoUrl)}" muted loop playsinline preload="metadata" aria-hidden="true"></video>`;
        } else {
          thumbInner = `
            <div class="pj-v-art ytw-next-art">
              <span class="pj-v-art-cat">${escapeHtml(rel.categoryLabel)}</span>
              <strong class="pj-v-art-title">${escapeHtml(rel.title)}</strong>
            </div>
          `;
        }

        const stampLabel = rel.youtubeId ? 'YouTube · HD' : rel.videoUrl ? 'Vídeo · HD' : rel.categoryLabel;
        const subMeta = `${rel.categoryLabel}${rel.tools ? ` · ${rel.tools}` : ''}`;
        return `
          <a href="/assistir/${encodeURIComponent(rel.slug)}" class="ytw-next-card" data-project-open${rel.youtubeId ? ` data-yt-id="${escapeHtml(rel.youtubeId)}"` : ''} aria-label="${escapeHtml(rel.title)}">
            <div class="ytw-next-thumb">
              ${thumbInner}
              <span class="ytw-next-stamp" aria-hidden="true">${escapeHtml(stampLabel)}</span>
            </div>
            <div class="ytw-next-info">
              <h3 data-yt-title>${escapeHtml(rel.title)}</h3>
              <span class="ytw-next-channel">
                <span data-yt-author>${escapeHtml(siteName)}</span>
                <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><path d="M6.8 10.3l2.1 2.1 4.4-4.6"/></svg>
              </span>
              <span class="ytw-next-meta">${escapeHtml(subMeta)}</span>
            </div>
          </a>
        `;
      })
      .join('');
  };

  root.innerHTML = `
    <div class="ytw-page${isOpeningVideo ? ' is-buffering' : ''}" id="ytw-page">
      <div class="ytw-ambient" aria-hidden="true"></div>
      <div class="ytw-shell">
        <div class="ytw-topbar">
          <a href="${escapeHtml(returnHref)}" class="ytw-back-btn" id="ytw-back-btn">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
            <span>Voltar para o site</span>
          </a>
          <div class="ytw-topbar-right">
            <span class="ytw-topbar-meta">Assistindo · ${escapeHtml(project.categoryLabel)}</span>
            <button type="button" class="ytw-topbar-theater" id="ytw-top-theater-btn" aria-pressed="false" title="Alternar modo teatro">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2"/></svg>
              <span>Modo teatro</span>
            </button>
          </div>
        </div>

        <div class="ytw-layout" id="ytw-layout">
          <div class="ytw-main-col">
            <div class="ytw-player-slot">
              <div class="ytw-player-box${hasYouTube ? ' is-yt-embed' : hasDirectVideo ? ' is-video-mode' : ' is-static-mode'}" id="ytw-player-box">
                <div class="ytw-media-stage" id="ytw-media-stage">
                  ${mediaMarkup}
                </div>

                ${
                  !hasYouTube && markSrc
                    ? `<span class="ytw-watermark" aria-hidden="true"><img src="${escapeHtml(markSrc)}" alt=""></span>`
                    : ''
                }

                <div class="ytw-loader-veil" id="ytw-loader-veil" aria-hidden="true">
                  <span class="ytw-spinner"></span>
                </div>

                <div class="ytw-center-pulse" id="ytw-center-pulse" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>
                </div>

                ${
                  hasYouTube
                    ? ''
                    : `
                      <div class="ytw-controls" id="ytw-controls">
                        ${
                          hasDirectVideo
                            ? `
                              <div class="ytw-progress-wrap" id="ytw-progress-wrap" role="slider" aria-label="Linha do tempo do vídeo" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" tabindex="0">
                                <div class="ytw-progress-track">
                                  <span class="ytw-progress-buf" id="ytw-progress-buf"></span>
                                  <span class="ytw-progress-fill" id="ytw-progress-fill"></span>
                                </div>
                                <span class="ytw-progress-thumb" id="ytw-progress-thumb"></span>
                              </div>
                            `
                            : ''
                        }
                        <div class="ytw-ctrl-row">
                          <div class="ytw-ctrl-left">
                            ${
                              hasDirectVideo
                                ? `
                                  <button type="button" class="ytw-ctrl-btn" id="ytw-play-btn" aria-label="Reproduzir ou pausar">
                                    <svg class="ico-play" viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>
                                    <svg class="ico-pause" viewBox="0 0 24 24"><rect x="6.5" y="5" width="3.8" height="14" rx="1"/><rect x="13.7" y="5" width="3.8" height="14" rx="1"/></svg>
                                  </button>
                                  <div class="ytw-vol-group">
                                    <button type="button" class="ytw-ctrl-btn" id="ytw-mute-btn" aria-label="Silenciar ou ativar som">
                                      <svg class="ico-vol" viewBox="0 0 24 24"><path d="M4 9.5v5h4l5 4.2V5.3L8 9.5H4z"/><path class="vol-wave" d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>
                                      <svg class="ico-muted" viewBox="0 0 24 24"><path d="M4 9.5v5h4l5 4.2V5.3L8 9.5H4z"/><path d="M16.5 9.5l4 5M20.5 9.5l-4 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
                                    </button>
                                    <input type="range" class="ytw-vol-slider" id="ytw-vol-slider" min="0" max="1" step="0.05" value="1" aria-label="Volume">
                                  </div>
                                  <span class="ytw-time" id="ytw-time">0:00 / 0:00</span>
                                `
                                : `<span class="ytw-time">${escapeHtml(project.categoryLabel)}</span>`
                            }
                          </div>
                          <div class="ytw-ctrl-right">
                            ${
                              hasDirectVideo
                                ? `<button type="button" class="ytw-ctrl-btn ytw-speed-btn" id="ytw-speed-btn" aria-label="Velocidade de reprodução" title="Velocidade de reprodução">1x</button>`
                                : ''
                            }
                            <button type="button" class="ytw-ctrl-btn" id="ytw-theater-btn" aria-label="Modo teatro" aria-pressed="false" title="Modo teatro (T)">
                              <svg viewBox="0 0 24 24"><rect x="3" y="5.5" width="18" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>
                            </button>
                            <button type="button" class="ytw-ctrl-btn" id="ytw-fs-btn" aria-label="Tela cheia" title="Tela cheia (F)">
                              <svg viewBox="0 0 24 24"><path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                            </button>
                          </div>
                        </div>
                      </div>
                    `
                }
              </div>
            </div>

            <div class="ytw-primary-info">
              <div class="ytw-skel-block" aria-hidden="true">
                <div class="ytw-skel-line is-title"></div>
                <div class="ytw-skel-row">
                  <span class="ytw-skel-avatar"></span>
                  <div class="ytw-skel-stack">
                    <span class="ytw-skel-line is-short"></span>
                    <span class="ytw-skel-line is-xs"></span>
                  </div>
                </div>
                <div class="ytw-skel-card"></div>
              </div>

              <div class="ytw-real-info">
                <h1 class="ytw-title" id="ytw-title">${escapeHtml(project.title)}</h1>

                <div class="ytw-channel-bar">
                  <div class="ytw-channel-left">
                    <a href="${escapeHtml(returnHref)}" class="ytw-avatar" aria-label="Voltar para ${escapeHtml(siteName)}">${creatorAvatarHtml}</a>
                    <div class="ytw-channel-meta">
                      <div class="ytw-channel-name">
                        <strong id="ytw-channel-name">${escapeHtml(siteName)}</strong>
                        <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.5"/><path d="M6.8 10.3l2.1 2.1 4.4-4.6"/></svg>
                      </div>
                      <span id="ytw-channel-sub">${escapeHtml(project.categoryLabel)} · Portfólio oficial</span>
                    </div>
                    <a class="ytw-cta-btn" href="${escapeHtml(discordUrl)}" target="_blank" rel="noopener">Quero algo assim</a>
                  </div>

                  <div class="ytw-actions-row">
                    <div class="ytw-vote-pill" role="group" aria-label="Avaliar vídeo">
                      <button type="button" class="ytw-vote-btn${voteEntry.vote === 'like' ? ' is-active' : ''}" id="ytw-like-btn" aria-pressed="${voteEntry.vote === 'like'}">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3zm3 11h7.2a2 2 0 0 0 1.96-1.6l1.2-6A2 2 0 0 0 18.4 11H14V6.5a2.5 2.5 0 0 0-2.5-2.5L7 10v11z"/></svg>
                        <span id="ytw-like-count">${voteEntry.likes > 0 ? voteEntry.likes : 'Gostei'}</span>
                      </button>
                      <span class="ytw-vote-sep" aria-hidden="true"></span>
                      <button type="button" class="ytw-vote-btn is-dislike${voteEntry.vote === 'dislike' ? ' is-active' : ''}" id="ytw-dislike-btn" aria-label="Não gostei" aria-pressed="${voteEntry.vote === 'dislike'}">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 14V3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-3zm-3-11H6.8a2 2 0 0 0-1.96 1.6l-1.2 6A2 2 0 0 0 5.6 13H10v4.5a2.5 2.5 0 0 0 2.5 2.5L17 14V3z"/></svg>
                      </button>
                    </div>

                    <button type="button" class="ytw-action-btn" id="ytw-share-btn">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l5 5-5 5M20 10H9a5 5 0 0 0-5 5v4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
                      <span id="ytw-share-label">Compartilhar</span>
                    </button>

                    <button type="button" class="ytw-action-btn${isSavedInitial ? ' is-active' : ''}" id="ytw-save-btn" aria-pressed="${isSavedInitial}">
                      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12a1 1 0 0 1 1 1v16l-7-4-7 4V5a1 1 0 0 1 1-1z" fill="${isSavedInitial ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>
                      <span id="ytw-save-label">${isSavedInitial ? 'Salvo ✓' : 'Salvar'}</span>
                    </button>

                    ${
                      externalActionHref
                        ? `
                          <a class="ytw-action-btn" href="${escapeHtml(externalActionHref)}"${(ytWatchHref || isExt) ? ' target="_blank" rel="noopener"' : ''}>
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 5h5v5M10 14L19 5M19 14v5H5V5h5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>
                            <span>${escapeHtml(externalActionLabel)}</span>
                          </a>
                        `
                        : ''
                    }
                  </div>
                </div>

                <div class="ytw-desc-box" id="ytw-desc-box">
                  <p class="ytw-desc-stats" id="ytw-desc-stats">
                    <span>${escapeHtml(project.categoryLabel)}</span>
                    ${toolsList.length ? `<span aria-hidden="true">·</span><span>${escapeHtml(toolsList.join(' · '))}</span>` : ''}
                  </p>
                  <p class="ytw-desc-text" id="ytw-desc-text">${escapeHtml(project.description)}</p>
                  <button type="button" class="ytw-desc-toggle" id="ytw-desc-toggle" hidden>Mostrar mais</button>
                  <div class="ytw-desc-foot">
                    <a href="${escapeHtml(returnHref)}" class="ytw-desc-cat-link">← Voltar para o site</a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <aside class="ytw-sidebar" aria-label="Próximos vídeos">
            <div class="ytw-side-chips" id="ytw-side-chips" role="group" aria-label="Filtrar próximos vídeos">
              <button type="button" class="hk-yt-chip is-active" data-next-filter="all" aria-pressed="true">Todos</button>
              ${
                sameCat.length
                  ? `<button type="button" class="hk-yt-chip" data-next-filter="same" aria-pressed="false">${escapeHtml(project.categoryLabel)}</button>`
                  : ''
              }
              <button type="button" class="hk-yt-chip" data-next-filter="video" aria-pressed="false">Com vídeo</button>
            </div>

            <div class="ytw-next-list" id="ytw-next-list">
              ${buildUpNextHtml('all')}
            </div>
          </aside>
        </div>
      </div>
    </div>
  `;

  const ytwPage = document.getElementById('ytw-page');
  const playerBox = document.getElementById('ytw-player-box');
  const videoEl = document.getElementById('ytw-video');
  const mediaStage = document.getElementById('ytw-media-stage');
  const playBtn = document.getElementById('ytw-play-btn');
  const muteBtn = document.getElementById('ytw-mute-btn');
  const volSlider = document.getElementById('ytw-vol-slider');
  const timeEl = document.getElementById('ytw-time');
  const speedBtn = document.getElementById('ytw-speed-btn');
  const theaterBtn = document.getElementById('ytw-theater-btn');
  const topTheaterBtn = document.getElementById('ytw-top-theater-btn');
  const fsBtn = document.getElementById('ytw-fs-btn');
  const progressWrap = document.getElementById('ytw-progress-wrap');
  const progressBuf = document.getElementById('ytw-progress-buf');
  const progressFill = document.getElementById('ytw-progress-fill');
  const progressThumb = document.getElementById('ytw-progress-thumb');
  const centerPulse = document.getElementById('ytw-center-pulse');
  const shareBtn = document.getElementById('ytw-share-btn');
  const shareLabel = document.getElementById('ytw-share-label');
  const likeBtn = document.getElementById('ytw-like-btn');
  const dislikeBtn = document.getElementById('ytw-dislike-btn');
  const likeCountEl = document.getElementById('ytw-like-count');
  const saveBtn = document.getElementById('ytw-save-btn');
  const saveLabel = document.getElementById('ytw-save-label');
  const descTextEl = document.getElementById('ytw-desc-text');
  const descToggleBtn = document.getElementById('ytw-desc-toggle');
  const sideChips = document.getElementById('ytw-side-chips');
  const nextList = document.getElementById('ytw-next-list');

  const formatVideoTime = (secs) => {
    if (!Number.isFinite(secs) || secs < 0) return '0:00';
    const total = Math.floor(secs);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const rem = total % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }
    return `${mins}:${String(rem).padStart(2, '0')}`;
  };

  // Finalizar o estado rápido de mini-carregamento estilo YouTube (~250ms)
  if (isOpeningVideo && ytwPage) {
    setTimeout(() => {
      ytwPage.classList.remove('is-buffering');
    }, 250);
  }

  // Carregar automaticamente título, canal, visualizações, data e descrição quando for link do YouTube
  if (hasYouTube) {
    fetchYouTubeInfo(ytId).then((info) => {
      if (!info || !ytwPage?.isConnected) return;
      const titleEl = document.getElementById('ytw-title');
      const chanEl = document.getElementById('ytw-channel-name');
      const subEl = document.getElementById('ytw-channel-sub');
      const statsEl = document.getElementById('ytw-desc-stats');
      const iframeEl = document.getElementById('ytw-yt-iframe');

      if (info.title && titleEl) {
        titleEl.textContent = info.title;
        if (iframeEl) iframeEl.setAttribute('title', info.title);
        updateDocumentMeta({
          title: `${info.title} | ${siteName}`,
          description: info.description || project.description,
        });
      }
      if (info.authorName && chanEl) {
        chanEl.textContent = info.authorName;
      }
      if (subEl) {
        subEl.textContent = `${project.categoryLabel}${info.authorName ? ' · Canal no YouTube' : ' · Portfólio oficial'}`;
      }
      if (statsEl) {
        const parts = [];
        const viewsTxt = formatYtViewCount(info.viewCount);
        const dateTxt = formatYtPublishDate(info.publishDate);
        if (viewsTxt) parts.push(viewsTxt);
        if (dateTxt) parts.push(dateTxt);
        parts.push(project.categoryLabel);
        if (toolsList.length) parts.push(toolsList.join(' · '));
        statsEl.innerHTML = parts
          .map((p, idx) => `${idx > 0 ? '<span aria-hidden="true">·</span>' : ''}<span>${escapeHtml(p)}</span>`)
          .join('');
      }
      if (info.description && descTextEl) {
        descTextEl.textContent = info.description;
        if (info.description.length > 220 && descToggleBtn) {
          descTextEl.classList.add('is-clamped');
          descToggleBtn.hidden = false;
        }
      }
    });
  }

  descToggleBtn?.addEventListener('click', () => {
    if (!descTextEl) return;
    const expanded = !descTextEl.classList.toggle('is-clamped');
    descToggleBtn.textContent = expanded ? 'Mostrar menos' : 'Mostrar mais';
  });

  // Like / Dislike interativos (persistidos por slug)
  const syncVotesUi = (entry) => {
    likeBtn?.classList.toggle('is-active', entry.vote === 'like');
    likeBtn?.setAttribute('aria-pressed', String(entry.vote === 'like'));
    dislikeBtn?.classList.toggle('is-active', entry.vote === 'dislike');
    dislikeBtn?.setAttribute('aria-pressed', String(entry.vote === 'dislike'));
    if (likeCountEl) {
      likeCountEl.textContent = entry.likes > 0 ? String(entry.likes) : 'Gostei';
    }
  };

  likeBtn?.addEventListener('click', () => {
    const map = readWatchVotesMap();
    const cur = map[project.slug] || { vote: null, likes: 0 };
    if (cur.vote === 'like') {
      cur.vote = null;
      cur.likes = Math.max(0, (Number(cur.likes) || 0) - 1);
    } else {
      cur.vote = 'like';
      cur.likes = Math.max(1, (Number(cur.likes) || 0) + 1);
    }
    map[project.slug] = cur;
    writeWatchVotesMap(map);
    syncVotesUi(cur);
  });

  dislikeBtn?.addEventListener('click', () => {
    const map = readWatchVotesMap();
    const cur = map[project.slug] || { vote: null, likes: 0 };
    if (cur.vote === 'like') {
      cur.likes = Math.max(0, (Number(cur.likes) || 0) - 1);
    }
    cur.vote = cur.vote === 'dislike' ? null : 'dislike';
    map[project.slug] = cur;
    writeWatchVotesMap(map);
    syncVotesUi(cur);
  });

  saveBtn?.addEventListener('click', () => {
    const map = readSavedVideosMap();
    const nextSaved = !map[project.slug];
    if (nextSaved) map[project.slug] = true;
    else delete map[project.slug];
    writeSavedVideosMap(map);
    saveBtn.classList.toggle('is-active', nextSaved);
    saveBtn.setAttribute('aria-pressed', String(nextSaved));
    const pathEl = saveBtn.querySelector('path');
    if (pathEl) pathEl.setAttribute('fill', nextSaved ? 'currentColor' : 'none');
    if (saveLabel) saveLabel.textContent = nextSaved ? 'Salvo ✓' : 'Salvar';
  });

  let controlsHideTimer = null;
  const bumpControlsVisibility = () => {
    if (!playerBox) return;
    playerBox.classList.add('is-controls-visible');
    clearTimeout(controlsHideTimer);
    if (videoEl && !videoEl.paused) {
      controlsHideTimer = setTimeout(() => {
        playerBox.classList.remove('is-controls-visible');
      }, 2200);
    }
  };
  bumpControlsVisibility();

  const flashCenterPulse = (isPlayingNow) => {
    if (!centerPulse) return;
    centerPulse.innerHTML = isPlayingNow
      ? '<svg viewBox="0 0 24 24"><rect x="6.5" y="5" width="3.8" height="14" rx="1"/><rect x="13.7" y="5" width="3.8" height="14" rx="1"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>';
    centerPulse.classList.remove('is-show');
    centerPulse.offsetWidth;
    centerPulse.classList.add('is-show');
  };

  if (videoEl && playerBox) {
    const syncPlayUi = () => {
      const playing = !videoEl.paused && !videoEl.ended;
      playerBox.classList.toggle('is-playing', playing);
      if (playBtn) {
        playBtn.setAttribute('aria-label', playing ? 'Pausar (Espaço)' : 'Reproduzir (Espaço)');
      }
      if (!playing) {
        clearTimeout(controlsHideTimer);
        playerBox.classList.add('is-controls-visible');
      } else {
        bumpControlsVisibility();
      }
    };

    const syncVolumeUi = () => {
      const muted = videoEl.muted || videoEl.volume === 0;
      playerBox.classList.toggle('is-muted', muted);
      if (volSlider) {
        volSlider.value = muted ? '0' : String(videoEl.volume);
      }
      if (muteBtn) {
        muteBtn.setAttribute('aria-label', muted ? 'Ativar som (M)' : 'Silenciar (M)');
      }
    };

    const syncTimeUi = () => {
      const cur = videoEl.currentTime || 0;
      const dur = videoEl.duration || 0;
      const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
      if (timeEl) {
        timeEl.textContent = `${formatVideoTime(cur)} / ${formatVideoTime(dur)}`;
      }
      if (progressFill) progressFill.style.width = `${pct}%`;
      if (progressThumb) progressThumb.style.left = `${pct}%`;
      if (progressWrap) progressWrap.setAttribute('aria-valuenow', String(Math.round(pct)));
      if (progressBuf && dur > 0 && videoEl.buffered?.length) {
        const end = videoEl.buffered.end(videoEl.buffered.length - 1);
        progressBuf.style.width = `${Math.min(100, (end / dur) * 100)}%`;
      }
    };

    const togglePlay = () => {
      if (videoEl.paused || videoEl.ended) {
        videoEl.play().catch(() => {});
        flashCenterPulse(true);
      } else {
        videoEl.pause();
        flashCenterPulse(false);
      }
    };

    playBtn?.addEventListener('click', togglePlay);
    mediaStage?.addEventListener('click', togglePlay);
    mediaStage?.addEventListener('dblclick', () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else playerBox.requestFullscreen?.().catch(() => {});
    });

    muteBtn?.addEventListener('click', () => {
      if (videoEl.muted || videoEl.volume === 0) {
        videoEl.muted = false;
        if (videoEl.volume === 0) videoEl.volume = 0.8;
      } else {
        videoEl.muted = true;
      }
      syncVolumeUi();
    });

    volSlider?.addEventListener('input', () => {
      const v = Number(volSlider.value);
      videoEl.volume = Number.isFinite(v) ? v : 1;
      videoEl.muted = v === 0;
      syncVolumeUi();
    });

    const speeds = [1, 1.25, 1.5, 2];
    speedBtn?.addEventListener('click', () => {
      const curIdx = speeds.indexOf(videoEl.playbackRate);
      const nextRate = speeds[(curIdx + 1) % speeds.length];
      videoEl.playbackRate = nextRate;
      speedBtn.textContent = `${nextRate}x`;
    });

    let seeking = false;
    const seekByClientX = (clientX) => {
      if (!progressWrap || !videoEl.duration) return;
      const rect = progressWrap.getBoundingClientRect();
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
      videoEl.currentTime = ratio * videoEl.duration;
      syncTimeUi();
    };

    progressWrap?.addEventListener('pointerdown', (e) => {
      seeking = true;
      progressWrap.setPointerCapture?.(e.pointerId);
      seekByClientX(e.clientX);
    });
    progressWrap?.addEventListener('pointermove', (e) => {
      if (seeking) seekByClientX(e.clientX);
    });
    progressWrap?.addEventListener('pointerup', () => {
      seeking = false;
    });
    progressWrap?.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        videoEl.currentTime = Math.min(videoEl.duration || 0, (videoEl.currentTime || 0) + 5);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        videoEl.currentTime = Math.max(0, (videoEl.currentTime || 0) - 5);
      }
    });

    videoEl.addEventListener('play', syncPlayUi);
    videoEl.addEventListener('pause', syncPlayUi);
    videoEl.addEventListener('ended', syncPlayUi);
    videoEl.addEventListener('timeupdate', syncTimeUi);
    videoEl.addEventListener('loadedmetadata', syncTimeUi);
    videoEl.addEventListener('progress', syncTimeUi);
    videoEl.addEventListener('volumechange', syncVolumeUi);

    playerBox.addEventListener('mousemove', bumpControlsVisibility);
    playerBox.addEventListener('mouseleave', () => {
      if (!videoEl.paused) playerBox.classList.remove('is-controls-visible');
    });

    syncVolumeUi();
    syncTimeUi();

    if (isOpeningVideo) {
      videoEl.play().catch(() => {
        videoEl.muted = true;
        syncVolumeUi();
        videoEl.play().catch(() => {});
      });
    }
  }

  const toggleTheaterMode = () => {
    const active = ytwPage?.classList.toggle('is-theater');
    theaterBtn?.setAttribute('aria-pressed', String(Boolean(active)));
    topTheaterBtn?.setAttribute('aria-pressed', String(Boolean(active)));
    topTheaterBtn?.classList.toggle('is-active', Boolean(active));
  };

  theaterBtn?.addEventListener('click', toggleTheaterMode);
  topTheaterBtn?.addEventListener('click', toggleTheaterMode);

  fsBtn?.addEventListener('click', () => {
    if (!playerBox) return;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else playerBox.requestFullscreen?.().catch(() => {});
  });

  shareBtn?.addEventListener('click', () => {
    const urlToCopy = location.href;
    navigator.clipboard?.writeText(urlToCopy).catch(() => {});
    if (shareLabel) {
      shareLabel.textContent = 'Link copiado!';
      setTimeout(() => {
        if (shareLabel.isConnected) shareLabel.textContent = 'Compartilhar';
      }, 2000);
    }
  });

  // Hover video preview na coluna "Próximos vídeos" + hidratação automática de títulos YouTube
  const bindSideHovers = () => {
    nextList?.querySelectorAll('.ytw-next-card').forEach((card) => {
      const vid = card.querySelector('video.ytw-next-hover-vid');
      if (!vid) return;
      card.addEventListener('mouseenter', () => {
        vid.classList.add('is-playing');
        vid.play().catch(() => {});
      });
      card.addEventListener('mouseleave', () => {
        vid.classList.remove('is-playing');
        vid.pause();
      });
    });
    hydrateYouTubeCardsInContainer(nextList);
  };
  bindSideHovers();

  sideChips?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-next-filter]');
    if (!btn || !nextList) return;
    const mode = btn.dataset.nextFilter || 'all';
    sideChips.querySelectorAll('button[data-next-filter]').forEach((b) => {
      const act = b === btn;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    nextList.innerHTML = buildUpNextHtml(mode);
    bindSideHovers();
  });

  // Atalhos de teclado estilo YouTube (limpa automaticamente ao sair da página)
  if (window.__hkWatchKeyHandler) {
    document.removeEventListener('keydown', window.__hkWatchKeyHandler);
  }
  window.__hkWatchKeyHandler = (e) => {
    if (!document.getElementById('ytw-page')) {
      document.removeEventListener('keydown', window.__hkWatchKeyHandler);
      window.__hkWatchKeyHandler = null;
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const key = e.key.toLowerCase();
    if ((key === ' ' || key === 'k') && videoEl) {
      e.preventDefault();
      playBtn?.click();
    } else if (key === 'm' && videoEl) {
      e.preventDefault();
      muteBtn?.click();
    } else if (key === 't') {
      e.preventDefault();
      toggleTheaterMode();
    } else if (key === 'f' && !hasYouTube) {
      e.preventDefault();
      fsBtn?.click();
    }
  };
  document.addEventListener('keydown', window.__hkWatchKeyHandler);

  return project;
}

/* ============ VIEW 4: SERVIÇOS (ORÇAMENTO DIRETO NO DISCORD) ============ */
function renderServicesView(root, content) {
  const d = CONTENT_DEFAULTS.services;
  const s = { ...d, ...(content.services || {}) };
  const items = Array.isArray(s.items) && s.items.length ? s.items : d.items;

  const generalDiscordUrl = buildDiscordContactUrl(content.links);
  const cleanBannerSub = String(s.bannerSub || d.bannerSub).replace(/WhatsApp/gi, 'Discord');
  const cleanBannerCta = String(s.bannerCtaLabel || d.bannerCtaLabel).replace(/WhatsApp/gi, 'Discord');

  const cardsHtml = items
    .map((item, idx) => {
      const iconSvg = SERVICE_ICONS[item.icon] || SERVICE_ICONS.film;
      const badge = item.badge
        ? `<span class="sv-tag${idx === 0 ? ' sv-tag-red' : ''}">${escapeHtml(item.badge)}</span>`
        : '';
      const price = item.price ? `<span class="sv-price">${escapeHtml(item.price)}</span>` : '';
      const featuresHtml =
        Array.isArray(item.features) && item.features.filter(Boolean).length
          ? `<ul class="sv-list">${item.features.filter(Boolean).map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>`
          : '';
      const title = item.title || 'Serviço';
      const customHref = String(item.ctaHref || '').trim();
      const useDiscord =
        !customHref ||
        customHref === '/contato' ||
        customHref === 'contato.html' ||
        customHref.startsWith('https://wa.me/');
      const finalHref = useDiscord
        ? generalDiscordUrl
        : sanitizeHref(customHref, '/contato');
      const isExt = /^https?:\/\//i.test(finalHref);
      const ctaLabel = (item.ctaLabel || '').trim() || 'Pedir orçamento';

      return `
        <article class="sv-card${idx === 0 ? ' sv-card-featured' : ''}">
          <div class="sv-top">
            <div class="sv-top-left">
              <span class="sv-icon-wrap">${iconSvg}</span>
              ${badge}
            </div>
            ${price}
          </div>
          <h2>${escapeHtml(title)}</h2>
          <p>${escapeHtml(item.description || '')}</p>
          ${featuresHtml}
          <a class="ct-btn ${idx === 0 ? 'ct-btn-discord' : 'ct-btn-ghost'}" href="${escapeHtml(finalHref)}"${isExt ? ' target="_blank" rel="noopener"' : ''}>
            ${escapeHtml(ctaLabel)} <span aria-hidden="true">›</span>
          </a>
        </article>
      `;
    })
    .join('');

  root.innerHTML = `
    <div class="ct-page">
      <div class="ct-bg" aria-hidden="true"></div>
      <section class="ct-shell">
        <div class="ct-hero">
          <p class="ct-kicker">SERVIÇOS · hi_kaleb</p>
          <h1 id="sv-hero-title">${formatHeadingSplit(s.heroTitle || d.heroTitle)}</h1>
          <p class="ct-sub" id="sv-hero-sub">${escapeHtml(s.heroSubtitle || d.heroSubtitle)}</p>
        </div>

        <div class="sv-grid" id="sv-grid">${cardsHtml}</div>

        <section class="sv-cta-banner" aria-label="Solicitar orçamento personalizado">
          <div>
            <p class="ct-kicker">ATENDIMENTO DIRETO</p>
            <h2 id="sv-banner-head">${escapeHtml(s.bannerHeadline || d.bannerHeadline)}</h2>
            <p id="sv-banner-sub">${escapeHtml(cleanBannerSub)}</p>
          </div>
          <div class="sv-cta-actions">
            <a class="btn btn-red" id="sv-banner-cta" href="${escapeHtml(generalDiscordUrl)}" target="_blank" rel="noopener">${escapeHtml(cleanBannerCta)}</a>
            <a class="btn btn-glass" href="/projetos">Ver portfólio</a>
          </div>
        </section>
      </section>
    </div>
  `;
}

/* ============ VIEW 5: DOWNLOADS (FILTROS POR TIPO, ORDENAÇÃO E HISTÓRICO RECOLHÍVEL) ============ */
async function trackDownloadHit(itemId) {
  if (!itemId) return;
  try {
    const res = await fetch(`/api/downloads/${encodeURIComponent(itemId)}/hit`, {
      method: 'POST',
      keepalive: true,
    });
    if (res.ok) {
      const data = await res.json();
      if (typeof data?.count === 'number') {
        serverDownloadCounts[itemId] = data.count;
      }
    }
  } catch {
    // contagem local silenciosa em caso de offline
  }
}

function formatHistoryDateTime(ms) {
  const date = new Date(Number(ms) || Date.now());
  if (Number.isNaN(date.getTime())) return 'Agora';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function renderDownloadsView(root, content) {
  const d = CONTENT_DEFAULTS.plugins;
  const p = { ...d, ...(content.plugins || {}) };
  const items = getNormalizedDownloads(p, serverDownloadCounts);

  const params = new URLSearchParams(location.search);
  const rawTypeParam = params.get('tipo');
  if (rawTypeParam) {
    currentDownloadsType = rawTypeParam === 'all' ? 'all' : normalizeDownloadType(rawTypeParam);
  }
  let meusDrawerOpen = params.get('meus') === '1';
  let meusActiveTab = params.get('tab') === 'historico' ? 'history' : 'cart';

  const counts = { all: items.length };
  DOWNLOAD_TYPES.forEach((t) => {
    counts[t.slug] = items.filter((it) => it.type === t.slug).length;
  });

  const typeChipsHtml = [
    `<button type="button" class="pj-filter${currentDownloadsType === 'all' ? ' is-active' : ''}" data-dl-type="all" aria-pressed="${currentDownloadsType === 'all'}"><span>Todos</span><span class="pj-chip-count">${counts.all}</span></button>`,
    ...DOWNLOAD_TYPES.map((t) => {
      const isAct = currentDownloadsType === t.slug;
      return `<button type="button" class="pj-filter${isAct ? ' is-active' : ''}" data-dl-type="${escapeHtml(t.slug)}" aria-pressed="${isAct}"><span>${escapeHtml(t.label)}</span><span class="pj-chip-count">${counts[t.slug] || 0}</span></button>`;
    }),
  ].join('');

  root.innerHTML = `
    <div class="ct-page">
      <div class="ct-bg" aria-hidden="true"></div>
      <section class="ct-shell">
        <div class="ct-hero">
          <p class="ct-kicker">PACKS &amp; RECURSOS · hi_kaleb</p>
          <h1>Packs &amp; <span>Downloads</span></h1>
          <p class="ct-sub">${escapeHtml(p.modalSubtitle || d.modalSubtitle)}</p>
        </div>

        <div class="dl-toolbar">
          <div class="pj-filters dl-filters" id="dl-type-filters" role="group" aria-label="Filtrar downloads por categoria">
            ${typeChipsHtml}
          </div>

          <div class="dl-toolbar-right">
            <label class="dl-sort-wrap">
              <span>Ordenar:</span>
              <select id="dl-sort-select" aria-label="Ordenar downloads">
                <option value="recent"${currentDownloadsSort === 'recent' ? ' selected' : ''}>Mais recentes</option>
                <option value="popular"${currentDownloadsSort === 'popular' ? ' selected' : ''}>Mais baixados</option>
              </select>
            </label>

            <button type="button" class="dl-meus-btn" id="dl-open-meus-btn" aria-haspopup="dialog" aria-controls="dl-meus-drawer">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="20" r="1.6"/><circle cx="18" cy="20" r="1.6"/><path d="M2.5 3.5h2.7l2.4 11.4a1.5 1.5 0 0 0 1.5 1.2h8.7a1.5 1.5 0 0 0 1.4-1l2-6.6H6.2"/></svg>
              <span>Meus Downloads</span>
              <span class="dl-meus-badge" id="dl-meus-badge">0</span>
            </button>
          </div>
        </div>

        <div class="dl-grid" id="dl-grid"></div>
        <div class="hk-empty-state" id="dl-empty" hidden>
          <span class="hk-empty-ico" aria-hidden="true">${SERVICE_ICONS.layers}</span>
          <h2>Nenhum pack ou recurso nessa categoria ainda</h2>
          <p>Escolha outro filtro para explorar os packs, presets e templates disponíveis.</p>
          <button type="button" class="btn btn-glass btn-sm" id="dl-reset-filters">Ver todos os downloads</button>
        </div>
      </section>
    </div>

    <div class="dl-drawer-wrap" id="dl-meus-drawer" role="dialog" aria-modal="true" aria-labelledby="dl-drawer-title" ${meusDrawerOpen ? '' : 'hidden'}>
      <div class="dl-drawer-backdrop" data-close-drawer></div>
      <aside class="dl-drawer-panel">
        <div class="dl-drawer-head">
          <div>
            <h2 id="dl-drawer-title">Meus Downloads</h2>
            <p id="dl-drawer-sync-note">Salvo neste navegador</p>
          </div>
          <button type="button" class="af-close" data-close-drawer aria-label="Fechar Meus Downloads">×</button>
        </div>

        <div class="dl-drawer-tabs" role="tablist" aria-label="Carrinho e Histórico">
          <button type="button" role="tab" class="dl-drawer-tab${meusActiveTab === 'cart' ? ' is-active' : ''}" data-meus-tab="cart" aria-selected="${meusActiveTab === 'cart'}">
            <span>Carrinho</span>
            <span class="dl-tab-num" id="dl-tab-cart-count">0</span>
          </button>
          <button type="button" role="tab" class="dl-drawer-tab${meusActiveTab === 'history' ? ' is-active' : ''}" data-meus-tab="history" aria-selected="${meusActiveTab === 'history'}">
            <span>Histórico</span>
            <span class="dl-tab-num" id="dl-tab-history-count">0</span>
          </button>
        </div>

        <div class="dl-drawer-body">
          <div id="dl-cart-panel" ${meusActiveTab === 'cart' ? '' : 'hidden'}></div>
          <div id="dl-history-panel" ${meusActiveTab === 'history' ? '' : 'hidden'}></div>
        </div>

        <div class="dl-drawer-foot" id="dl-drawer-foot"></div>
      </aside>
    </div>
  `;

  const gridEl = document.getElementById('dl-grid');
  const emptyEl = document.getElementById('dl-empty');
  const filtersEl = document.getElementById('dl-type-filters');
  const sortEl = document.getElementById('dl-sort-select');
  const resetBtn = document.getElementById('dl-reset-filters');
  const openMeusBtn = document.getElementById('dl-open-meus-btn');
  const meusBadgeEl = document.getElementById('dl-meus-badge');
  const drawerEl = document.getElementById('dl-meus-drawer');
  const drawerSyncEl = document.getElementById('dl-drawer-sync-note');
  const tabCartCountEl = document.getElementById('dl-tab-cart-count');
  const tabHistoryCountEl = document.getElementById('dl-tab-history-count');
  const cartPanelEl = document.getElementById('dl-cart-panel');
  const historyPanelEl = document.getElementById('dl-history-panel');
  const drawerFootEl = document.getElementById('dl-drawer-foot');

  const itemsById = new Map(items.map((it) => [it.id, it]));

  const syncDrawerUrl = () => {
    const url = new URL(location.href);
    if (meusDrawerOpen) {
      url.searchParams.set('meus', '1');
      if (meusActiveTab === 'history') url.searchParams.set('tab', 'historico');
      else url.searchParams.delete('tab');
    } else {
      url.searchParams.delete('meus');
      url.searchParams.delete('tab');
    }
    history.replaceState({ hkSpa: true }, '', url.pathname + url.search + url.hash);
  };

  const setDrawerOpen = (open, targetTab = null) => {
    meusDrawerOpen = Boolean(open);
    if (targetTab) meusActiveTab = targetTab;
    if (drawerEl) drawerEl.hidden = !meusDrawerOpen;
    document.body.style.overflow = meusDrawerOpen ? 'hidden' : '';
    renderDrawerContent();
    syncDrawerUrl();
  };

  const incrementVisibleCounter = (itemId) => {
    const countEl = gridEl?.querySelector(`[data-dl-count-for="${CSS.escape(itemId)}"]`);
    if (countEl) {
      const curNum = parseInt(countEl.textContent || '0', 10) || 0;
      countEl.textContent = `${curNum + 1} downloads`;
    }
    trackDownloadHit(itemId);
  };

  const renderDrawerContent = () => {
    const cart = getCartItems();
    const historyList = getHistoryEntries();

    if (meusBadgeEl) {
      meusBadgeEl.textContent = String(cart.length);
      meusBadgeEl.classList.toggle('has-items', cart.length > 0);
    }
    if (tabCartCountEl) tabCartCountEl.textContent = String(cart.length);
    if (tabHistoryCountEl) tabHistoryCountEl.textContent = String(historyList.length);

    drawerEl?.querySelectorAll('[data-meus-tab]').forEach((btn) => {
      const act = btn.dataset.meusTab === meusActiveTab;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-selected', String(act));
    });
    if (cartPanelEl) cartPanelEl.hidden = meusActiveTab !== 'cart';
    if (historyPanelEl) historyPanelEl.hidden = meusActiveTab !== 'history';

    if (cartPanelEl) {
      if (!cart.length) {
        cartPanelEl.innerHTML = `
          <div class="dl-drawer-empty">
            <strong>Seu carrinho está vazio</strong>
            <p>Adicione packs, presets ou templates na fila para baixar tudo organizado.</p>
          </div>
        `;
      } else {
        cartPanelEl.innerHTML = `
          <ul class="dl-vault-list">
            ${cart
              .map(
                (it) => `
                  <li class="dl-vault-item">
                    <div class="dl-vault-info">
                      <strong>${escapeHtml(it.name)}</strong>
                      <span>${escapeHtml(it.typeLabel)} · ${escapeHtml(it.version)}${it.size ? ` · ${escapeHtml(it.size)}` : ''}${it.program ? ` · ${escapeHtml(it.program)}` : ''}</span>
                    </div>
                    <div class="dl-vault-actions">
                      <button type="button" class="dl-vault-btn" data-cart-download-one="${escapeHtml(it.itemId)}" title="Baixar este item">↓</button>
                      <button type="button" class="dl-vault-del" data-cart-remove="${escapeHtml(it.itemId)}" aria-label="Remover do carrinho">×</button>
                    </div>
                  </li>
                `
              )
              .join('')}
          </ul>
        `;
      }
    }

    if (historyPanelEl) {
      if (!historyList.length) {
        historyPanelEl.innerHTML = `
          <div class="dl-drawer-empty">
            <strong>Nenhum download registrado</strong>
            <p>Todo pack, preset ou versão que você baixar fica salvo aqui para baixar de novo quando precisar.</p>
          </div>
        `;
      } else {
        historyPanelEl.innerHTML = `
          <ul class="dl-vault-list">
            ${historyList
              .map((entry) => {
                const queued = isInCart(entry.itemId);
                return `
                  <li class="dl-vault-item">
                    <div class="dl-vault-info">
                      <strong>${escapeHtml(entry.name)}</strong>
                      <span>${escapeHtml(entry.typeLabel)} · ${escapeHtml(entry.version)}${entry.size ? ` · ${escapeHtml(entry.size)}` : ''} · ${escapeHtml(formatHistoryDateTime(entry.downloadedAtMs))}</span>
                    </div>
                    <div class="dl-vault-actions">
                      <button type="button" class="dl-vault-btn" data-hist-redownload="${escapeHtml(entry.entryId)}" title="Baixar novamente">↓</button>
                      <button type="button" class="dl-vault-btn${queued ? ' is-in-cart' : ''}" data-hist-tocart="${escapeHtml(entry.entryId)}" title="${queued ? 'Já no carrinho' : 'Adicionar ao carrinho'}">${queued ? '✓' : '+'}</button>
                      <button type="button" class="dl-vault-del" data-hist-remove="${escapeHtml(entry.entryId)}" aria-label="Remover do histórico">×</button>
                    </div>
                  </li>
                `;
              })
              .join('')}
          </ul>
        `;
      }
    }

    if (drawerFootEl) {
      if (meusActiveTab === 'cart') {
        drawerFootEl.innerHTML = cart.length
          ? `
            <button type="button" class="btn btn-glass btn-sm" id="dl-cart-clear">Limpar carrinho</button>
            <button type="button" class="btn btn-red btn-sm" id="dl-cart-download-all">Baixar carrinho (${cart.length})</button>
          `
          : `<button type="button" class="btn btn-glass btn-sm" data-close-drawer>Explorar downloads</button>`;
      } else {
        drawerFootEl.innerHTML = historyList.length
          ? `
            <button type="button" class="btn btn-glass btn-sm" id="dl-hist-clear">Limpar histórico</button>
            <button type="button" class="btn btn-white btn-sm" data-close-drawer>Continuar navegando</button>
          `
          : `<button type="button" class="btn btn-glass btn-sm" data-close-drawer>Fechar</button>`;
      }
    }
  };

  const renderGrid = () => {
    const freshItems = getNormalizedDownloads(p, serverDownloadCounts);
    let filtered = freshItems.filter(
      (it) => currentDownloadsType === 'all' || it.type === currentDownloadsType
    );

    filtered = [...filtered].sort((a, b) => {
      if (currentDownloadsSort === 'popular') {
        return b.downloadsCount - a.downloadsCount || toSortTime(b.date) - toSortTime(a.date);
      }
      return toSortTime(b.date) - toSortTime(a.date) || b.downloadsCount - a.downloadsCount;
    });

    if (!filtered.length) {
      gridEl.innerHTML = '';
      gridEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    gridEl.hidden = false;

    gridEl.innerHTML = filtered
      .map((item) => {
        const isExt = /^https?:\/\//i.test(item.fileUrl);
        const isDirectFile =
          /\.(zip|rar|7z|ffx|aep|mogrt|pdf|wav|mp3|cube|prfpset)$/i.test(item.fileUrl) ||
          item.fileUrl.startsWith('/uploads/');
        const inCart = isInCart(item.id);

        const versionsHtml = item.versions.length
          ? `
            <details class="dl-versions">
              <summary>
                <span>Histórico de versões (${item.versions.length})</span>
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 7.5L10 12l4.5-4.5"/></svg>
              </summary>
              <ul class="dl-version-list">
                ${item.versions
                  .map((ver) => {
                    const verExt = /^https?:\/\//i.test(ver.fileUrl);
                    const verDirect =
                      /\.(zip|rar|7z|ffx|aep|mogrt|pdf|wav|mp3|cube|prfpset)$/i.test(ver.fileUrl) ||
                      ver.fileUrl.startsWith('/uploads/');
                    return `
                      <li>
                        <div class="dl-ver-main">
                          <strong>${escapeHtml(ver.version)}</strong>
                          <span>${escapeHtml(formatDatePtBr(ver.date))}${ver.size ? ` · ${escapeHtml(ver.size)}` : ''}</span>
                          ${ver.notes ? `<small>${escapeHtml(ver.notes)}</small>` : ''}
                        </div>
                        <a class="dl-ver-link"
                           data-dl-hit="${escapeHtml(item.id)}"
                           data-dl-ver="${escapeHtml(ver.version)}"
                           data-dl-size="${escapeHtml(ver.size || item.size)}"
                           data-dl-url="${escapeHtml(ver.fileUrl)}"
                           href="${escapeHtml(ver.fileUrl)}"
                           ${verDirect ? 'download' : ''}
                           ${verExt ? 'target="_blank" rel="noopener"' : ''}>Baixar</a>
                      </li>
                    `;
                  })
                  .join('')}
              </ul>
            </details>
          `
          : '';

        return `
          <article class="dl-card${item.type === 'pack' ? ' dl-card-pack' : ''}" data-dl-id="${escapeHtml(item.id)}">
            <div class="dl-card-top">
              <span class="dl-card-kicker">${escapeHtml(item.typeLabel)} · ${escapeHtml(item.program)}</span>
              <span class="dl-ver-pill">${escapeHtml(item.version)}</span>
            </div>
            <h2>${escapeHtml(item.name)}</h2>
            <p>${escapeHtml(item.desc)}</p>
            <div class="dl-meta-row" aria-label="Detalhes do arquivo">
              <span><b>Tamanho:</b> ${escapeHtml(item.size)}</span>
              <span><b>Atualizado:</b> ${escapeHtml(formatDatePtBr(item.date))}</span>
              <span class="dl-count-badge" data-dl-count-for="${escapeHtml(item.id)}">${item.downloadsCount} downloads</span>
            </div>
            <div class="dl-actions">
              <a class="ct-btn ct-btn-discord"
                 data-dl-hit="${escapeHtml(item.id)}"
                 data-dl-ver="${escapeHtml(item.version)}"
                 data-dl-size="${escapeHtml(item.size)}"
                 data-dl-url="${escapeHtml(item.fileUrl)}"
                 href="${escapeHtml(item.fileUrl)}"
                 ${isDirectFile ? 'download' : ''}
                 ${isExt ? 'target="_blank" rel="noopener"' : ''}>
                Baixar ${escapeHtml(item.version)} <span aria-hidden="true">↓</span>
              </a>
              <button type="button" class="dl-cart-btn${inCart ? ' is-in-cart' : ''}" data-dl-cart="${escapeHtml(item.id)}" aria-pressed="${inCart}">
                ${inCart ? 'No carrinho ✓' : '+ Carrinho'}
              </button>
            </div>
            ${versionsHtml}
          </article>
        `;
      })
      .join('');
  };

  if (typeof dlVaultUnsub === 'function') {
    dlVaultUnsub();
    dlVaultUnsub = null;
  }
  dlVaultUnsub = subscribeDownloadVault(({ cart, isSignedIn }) => {
    if (drawerSyncEl) {
      drawerSyncEl.textContent = isSignedIn
        ? 'Sincronizado com sua conta hi_kaleb'
        : 'Salvo neste navegador · Entre para sincronizar';
    }
    syncHeaderCartBadge(cart.length);
    renderDrawerContent();
    // Atualiza estados dos botões na grade sem perder foco
    gridEl?.querySelectorAll('button[data-dl-cart]').forEach((btn) => {
      const id = btn.dataset.dlCart;
      const queued = isInCart(id);
      btn.classList.toggle('is-in-cart', queued);
      btn.setAttribute('aria-pressed', String(queued));
      btn.textContent = queued ? 'No carrinho ✓' : '+ Carrinho';
    });
  });

  filtersEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-dl-type]');
    if (!btn) return;
    currentDownloadsType = btn.dataset.dlType || 'all';
    filtersEl.querySelectorAll('button[data-dl-type]').forEach((b) => {
      const act = b === btn;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    const url = new URL(location.href);
    if (currentDownloadsType === 'all') url.searchParams.delete('tipo');
    else url.searchParams.set('tipo', currentDownloadsType);
    history.replaceState({ hkSpa: true }, '', url.pathname + url.search + url.hash);
    renderGrid();
  });

  sortEl?.addEventListener('change', () => {
    currentDownloadsSort = sortEl.value || 'recent';
    renderGrid();
  });

  resetBtn?.addEventListener('click', () => {
    currentDownloadsType = 'all';
    filtersEl?.querySelectorAll('button[data-dl-type]').forEach((b) => {
      const act = b.dataset.dlType === 'all';
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    renderGrid();
  });

  openMeusBtn?.addEventListener('click', () => setDrawerOpen(true));

  drawerEl?.addEventListener('click', async (e) => {
    if (e.target.closest('[data-close-drawer]')) {
      setDrawerOpen(false);
      return;
    }
    const tabBtn = e.target.closest('[data-meus-tab]');
    if (tabBtn) {
      meusActiveTab = tabBtn.dataset.meusTab === 'history' ? 'history' : 'cart';
      renderDrawerContent();
      syncDrawerUrl();
      return;
    }

    const remCartBtn = e.target.closest('[data-cart-remove]');
    if (remCartBtn) {
      await removeFromCart(remCartBtn.dataset.cartRemove);
      return;
    }

    const dlCartOneBtn = e.target.closest('[data-cart-download-one]');
    if (dlCartOneBtn) {
      const id = dlCartOneBtn.dataset.cartDownloadOne;
      const item = getCartItems().find((c) => c.itemId === id);
      if (item) {
        incrementVisibleCounter(item.itemId);
        await recordDownload(item);
        await removeFromCart(item.itemId);
        triggerSingleFileDownload(item.fileUrl, item.name);
      }
      return;
    }

    if (e.target.closest('#dl-cart-clear')) {
      await clearCart();
      return;
    }

    if (e.target.closest('#dl-cart-download-all')) {
      const queue = getCartItems();
      if (!queue.length) return;
      const downloadable = queue.filter((q) => q.fileUrl && q.fileUrl !== '/contato');
      for (const q of queue) {
        incrementVisibleCounter(q.itemId);
        await recordDownload(q);
      }
      await clearCart();
      meusActiveTab = 'history';
      renderDrawerContent();
      syncDrawerUrl();
      if (downloadable.length) {
        downloadable.forEach((q, idx) => {
          setTimeout(() => triggerSingleFileDownload(q.fileUrl, q.name), idx * 260);
        });
      }
      return;
    }

    const redownloadBtn = e.target.closest('[data-hist-redownload]');
    if (redownloadBtn) {
      const entry = getHistoryEntries().find((h) => h.entryId === redownloadBtn.dataset.histRedownload);
      if (entry) {
        incrementVisibleCounter(entry.itemId);
        await recordDownload(entry);
        triggerSingleFileDownload(entry.fileUrl, entry.name);
      }
      return;
    }

    const toCartBtn = e.target.closest('[data-hist-tocart]');
    if (toCartBtn) {
      const entry = getHistoryEntries().find((h) => h.entryId === toCartBtn.dataset.histTocart);
      if (entry) {
        await toggleCartItem(entry);
      }
      return;
    }

    const remHistBtn = e.target.closest('[data-hist-remove]');
    if (remHistBtn) {
      await removeHistoryEntry(remHistBtn.dataset.histRemove);
      return;
    }

    if (e.target.closest('#dl-hist-clear')) {
      await clearHistory();
    }
  });

  gridEl?.addEventListener('click', async (e) => {
    const cartBtn = e.target.closest('button[data-dl-cart]');
    if (cartBtn) {
      const item = itemsById.get(cartBtn.dataset.dlCart);
      if (item) {
        await toggleCartItem(item);
      }
      return;
    }

    const link = e.target.closest('a[data-dl-hit]');
    if (!link) return;
    const id = link.dataset.dlHit;
    const item = itemsById.get(id);
    if (!id || !item) return;

    incrementVisibleCounter(id);
    recordDownload({
      ...item,
      version: link.dataset.dlVer || item.version,
      size: link.dataset.dlSize || item.size,
      fileUrl: link.dataset.dlUrl || item.fileUrl,
    });
  });

  const onDrawerKeydown = (e) => {
    if (e.key === 'Escape' && meusDrawerOpen) {
      setDrawerOpen(false);
    }
  };
  if (typeof window.HiKalebCleanupDownloadsDrawer === 'function') {
    window.HiKalebCleanupDownloadsDrawer();
  }
  window.addEventListener('keydown', onDrawerKeydown);
  window.HiKalebCleanupDownloadsDrawer = () => {
    window.removeEventListener('keydown', onDrawerKeydown);
    document.body.style.overflow = '';
  };

  if (meusDrawerOpen) {
    document.body.style.overflow = 'hidden';
  }
  renderGrid();
  renderDrawerContent();
}

/* ============ VIEW 6: CONTATO (DESIGN ORIGINAL + DISCORD) ============ */
function renderContactView(root, content) {
  const d = CONTENT_DEFAULTS.links;
  const l = { ...d, ...(content.links || {}) };
  const discordSafe = buildDiscordContactUrl(l);
  const discordHandle = String(l.discordHandle || d.discordHandle).trim();
  const instaSafe = sanitizeHref(l.instagramUrl, d.instagramUrl);
  const linkedinSafe = sanitizeHref(l.linkedinUrl, d.linkedinUrl);
  const githubSafe = sanitizeHref(l.githubUrl, d.githubUrl);
  const emailVal = String(l.email || d.email).trim();
  const instaHandle = l.instagramHandle || d.instagramHandle;

  root.innerHTML = `
    <div id="contato-page" class="ct-legacy">
      <section class="ct-intro">
        <div class="ct-intro-in">
          <div class="ct-intro-txt">
            <h1>Entre em<br><span>Contato</span></h1>
            <hr class="ct-hr">
            <p>Caso queira tirar suas <strong>dúvidas</strong> ou pedir <strong>mais informações</strong>, pode chamar à vontade! (no horário que quiser)</p>
          </div>
          <img class="ct-bilhete" src="/img/contato-bilhete.webp" width="768" height="671" alt="Cartão Entre em contato" loading="eager">
        </div>
      </section>

      <section class="ct-red">
        <span class="ct-star star-a" aria-hidden="true">*</span>
        <span class="ct-star star-b" aria-hidden="true">*</span>
        <svg class="ct-mascot masc-a" viewBox="0 0 30 34" aria-hidden="true"><rect x="5" y="0" width="7" height="14" rx="2" fill="#ff8fc7"/><rect x="18" y="0" width="7" height="14" rx="2" fill="var(--accent-tint, #d8b4fe)"/><rect x="2" y="12" width="26" height="22" rx="3" fill="#1e1e1e"/><rect x="9" y="20" width="3" height="5" fill="#fff"/><rect x="18" y="20" width="3" height="5" fill="#fff"/></svg>
        <svg class="ct-mascot masc-b" viewBox="0 0 30 34" aria-hidden="true"><rect x="5" y="0" width="7" height="14" rx="2" fill="#ff8fc7"/><rect x="18" y="0" width="7" height="14" rx="2" fill="var(--accent-tint, #d8b4fe)"/><rect x="2" y="12" width="26" height="22" rx="3" fill="#1e1e1e"/><rect x="9" y="20" width="3" height="5" fill="#fff"/><rect x="18" y="20" width="3" height="5" fill="#fff"/></svg>
        <svg class="ct-mascot masc-c" viewBox="0 0 30 34" aria-hidden="true"><rect x="5" y="0" width="7" height="14" rx="2" fill="#ff8fc7"/><rect x="18" y="0" width="7" height="14" rx="2" fill="var(--accent-tint, #d8b4fe)"/><rect x="2" y="12" width="26" height="22" rx="3" fill="#1e1e1e"/><rect x="9" y="20" width="3" height="5" fill="#fff"/><rect x="18" y="20" width="3" height="5" fill="#fff"/></svg>
        <p class="ct-red-txt">bom, você consegue entrar em contato pelos seguintes canais;</p>
      </section>

      <section class="ct-insta" id="ct-instagram">
        <div class="ct-insta-in">
          <img class="ct-fone" src="/img/contato-instagram-fone.webp" width="750" height="589" alt="Celular com perfil do Instagram" loading="lazy">
          <div class="ct-insta-txt">
            <h2>Chame no<br><span class="l2">Instagram</span></h2>
            <hr class="ct-hr">
            <p>Pode mandar um <strong>direct</strong> no Instagram que eu te respondo em <strong>poucos minutos!</strong> Procure por <span id="ct-instagram-handle">${escapeHtml(instaHandle)}</span> ou clique abaixo;</p>
            <a class="ct-legacy-btn ct-legacy-btn-red" id="ct-instagram-btn" href="${escapeHtml(instaSafe)}" target="_blank" rel="noopener">Mande um Direct</a>
          </div>
        </div>
      </section>

      <section class="ct-wpp ct-discord" id="ct-discord">
        <div class="ct-wpp-in">
          <div class="ct-wpp-txt">
            <h2>Chame no<br><span class="l2">Discord;</span></h2>
            <hr class="ct-hr">
            <p>Me encontre no Discord como <strong id="ct-discord-handle">${escapeHtml(discordHandle)}</strong>, ou entre no servidor clicando abaixo;</p>
            <a class="ct-legacy-btn ct-legacy-btn-discord" id="ct-discord-btn" href="${escapeHtml(discordSafe)}" target="_blank" rel="noopener">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.74 19.74 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.11 13.11 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.3 12.3 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.84 19.84 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>
              <span>Abrir Discord</span>
            </a>

            <div class="ct-extra-links" aria-label="Outros canais de contato">
              ${
                emailVal
                  ? `
                    <a class="ct-extra-pill" id="ct-link-email" href="mailto:${escapeHtml(emailVal)}">
                      <span class="ct-extra-pill-ico is-mail-ico" aria-hidden="true">
                        <svg viewBox="0 0 24 24">
                          <rect class="is-ring" x="3" y="5" width="18" height="14" rx="2.5"/>
                          <path class="is-ring" d="M3.5 7l8.5 6 8.5-6"/>
                        </svg>
                      </span>
                      <span id="ct-email-label">${escapeHtml(emailVal)}</span>
                    </a>
                  `
                  : ''
              }
              ${
                String(l.linkedinUrl || '').trim()
                  ? `
                    <a class="ct-extra-pill" id="ct-link-linkedin" href="${escapeHtml(linkedinSafe)}" target="_blank" rel="noopener">
                      <span class="ct-extra-pill-ico is-dark-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="is-solid" d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg></span>
                      <span id="ct-linkedin-label">${escapeHtml(l.linkedinHandle || 'LinkedIn')}</span>
                    </a>
                  `
                  : ''
              }
              ${
                String(l.githubUrl || '').trim()
                  ? `
                    <a class="ct-extra-pill" id="ct-link-github" href="${escapeHtml(githubSafe)}" target="_blank" rel="noopener">
                      <span class="ct-extra-pill-ico is-dark-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path class="is-solid" d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2z"/></svg></span>
                      <span id="ct-github-label">${escapeHtml(l.githubHandle || 'GitHub')}</span>
                    </a>
                  `
                  : ''
              }
            </div>
          </div>

          <img class="ct-fone" src="/img/contato-whatsapp-fone.webp" width="764" height="670" alt="Celular com atendimento" loading="lazy">
        </div>
      </section>
    </div>
  `;
}

/* ============ VIEW 7: PÁGINA 404 ============ */
function renderNotFoundView(
  root,
  {
    title = 'Página não encontrada',
    desc = 'O endereço que você acessou não existe ou foi movido.',
    ctaHref = '/',
    ctaLabel = 'Voltar ao início',
  } = {}
) {
  root.innerHTML = `
    <div class="ct-page hk-404-page">
      <div class="ct-bg" aria-hidden="true"></div>
      <section class="hk-404-box">
        <span class="hk-404-code" aria-hidden="true">404</span>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(desc)}</p>
        <div class="hk-404-actions">
          <a class="btn btn-red" href="${escapeHtml(ctaHref)}">${escapeHtml(ctaLabel)}</a>
          ${ctaHref !== '/' ? '<a class="btn btn-glass" href="/">Voltar ao início</a>' : ''}
        </div>
      </section>
    </div>
  `;
}

function renderInDevelopmentView(root, sectionName = 'Esta área', checking = false) {
  if (checking) {
    root.innerHTML = `
      <div class="ct-page hk-404-page">
        <div class="ct-bg" aria-hidden="true"></div>
        <section class="hk-404-box hk-dev-lock-box">
          <p class="ct-kicker">VERIFICANDO ACESSO</p>
          <h1>Carregando ${escapeHtml(sectionName)}...</h1>
          <p>Aguarde um instante enquanto verificamos as permissões da sua conta.</p>
        </section>
      </div>
    `;
    return;
  }

  root.innerHTML = `
    <div class="ct-page hk-404-page">
      <div class="ct-bg" aria-hidden="true"></div>
      <section class="hk-404-box hk-dev-lock-box">
        <p class="ct-kicker">EM DESENVOLVIMENTO</p>
        <h1>${escapeHtml(sectionName)} em desenvolvimento</h1>
        <p>Esta seção ainda está em desenvolvimento e será liberada em breve. Por enquanto, você pode explorar o portfólio e os projetos publicados.</p>
        <div class="hk-404-actions">
          <a class="btn btn-red" href="/">Voltar ao início</a>
          <a class="btn btn-glass" href="/projetos">Ver projetos</a>
        </div>
      </section>
    </div>
  `;
}

/* ============ Renderização da Rota Atual ============ */
function renderCurrentRoute({ immediateGlider = true, scrollTop = false } = {}) {
  const root = document.getElementById('app-root');
  const route = parseRoute(location.pathname);

  hydrateBrandAndFooter(activeContent.brand, activeContent.links);
  hydrateNavigation(activeContent.navigation, root ? route.activeNav : '', immediateGlider);
  hydratePluginsModal(activeContent.plugins);
  updateSearchCatalog(activeContent);

  if (!root) {
    // Páginas protegidas standalone (/perfil, /admin)
    return;
  }

  if (typeof window.HiKalebStopHero === 'function') {
    window.HiKalebStopHero();
  }
  if (route.name !== 'home' && typeof activeTimelineCleanup === 'function') {
    activeTimelineCleanup();
    activeTimelineCleanup = null;
  }
  if (route.name !== 'projetos' && activeProjectsClockTimer) {
    window.clearInterval(activeProjectsClockTimer);
    activeProjectsClockTimer = null;
  }
  if (route.name === 'projeto-detail') {
    ProjectsOfficeAudio.duckForVideo();
  } else if (route.name !== 'projetos') {
    ProjectsOfficeAudio.leaveOffice();
  }
  if (route.name !== 'comunidade') {
    cleanupCommunityView();
  }
  if (route.name !== 'downloads') {
    if (typeof window.HiKalebCleanupDownloadsDrawer === 'function') {
      window.HiKalebCleanupDownloadsDrawer();
      window.HiKalebCleanupDownloadsDrawer = null;
    }
    if (typeof dlVaultUnsub === 'function') {
      dlVaultUnsub();
      dlVaultUnsub = null;
    }
  }

  const siteName = (activeContent.brand?.siteName || CONTENT_DEFAULTS.brand.siteName).trim() || 'hi_kaleb';
  const metaTitleHome = (activeContent.brand?.metaTitle || CONTENT_DEFAULTS.brand.metaTitle).trim();
  const metaDescHome = (activeContent.brand?.metaDescription || CONTENT_DEFAULTS.brand.metaDescription).trim();

  document.body.classList.toggle('ct-legacy-body', route.name === 'contato');

  switch (route.name) {
    case 'home':
      renderHomeView(root, activeContent);
      updateDocumentMeta({ title: metaTitleHome, description: metaDescHome });
      break;
    case 'projetos':
      renderProjectsView(root, activeContent);
      updateDocumentMeta({
        title: `Projetos | ${siteName}`,
        description: activeContent.projects?.heroSubtitle || CONTENT_DEFAULTS.projects.heroSubtitle,
      });
      break;
    case 'projeto-detail': {
      const proj = renderProjectDetailView(root, activeContent, route.slug);
      if (proj) {
        updateDocumentMeta({
          title: `${proj.title} | Projetos · ${siteName}`,
          description: proj.description,
        });
      } else {
        updateDocumentMeta({
          title: `Projeto não encontrado | ${siteName}`,
          description: 'O projeto solicitado não foi encontrado.',
        });
      }
      break;
    }
    case 'servicos':
      renderServicesView(root, activeContent);
      updateDocumentMeta({
        title: `Serviços | ${siteName}`,
        description: activeContent.services?.heroSubtitle || CONTENT_DEFAULTS.services.heroSubtitle,
      });
      break;
    case 'downloads':
      if (!hasDevSectionAccess()) {
        renderInDevelopmentView(root, 'Downloads', !authResolvedOnce);
        updateDocumentMeta({
          title: `Em desenvolvimento | ${siteName}`,
          description: 'Seção em desenvolvimento no portfólio hi_kaleb.',
        });
        break;
      }
      renderDownloadsView(root, activeContent);
      updateDocumentMeta({
        title: `Downloads | ${siteName}`,
        description: activeContent.plugins?.modalSubtitle || CONTENT_DEFAULTS.plugins.modalSubtitle,
      });
      break;
    case 'comunidade':
      if (!hasDevSectionAccess()) {
        renderInDevelopmentView(root, 'Comunidade', !authResolvedOnce);
        updateDocumentMeta({
          title: `Em desenvolvimento | ${siteName}`,
          description: 'Seção em desenvolvimento no portfólio hi_kaleb.',
        });
        break;
      }
      renderCommunityView(root, activeContent);
      updateDocumentMeta({
        title: `Comunidade | ${siteName}`,
        description: activeContent.links?.channelDesc || CONTENT_DEFAULTS.links.channelDesc,
      });
      break;
    case 'contato':
      renderContactView(root, activeContent);
      updateDocumentMeta({
        title: `Contato | ${siteName}`,
        description: `Entre em contato com Adson Kalebe (${siteName}) pelo Discord, Instagram, E-mail, LinkedIn ou GitHub.`,
      });
      break;
    default:
      renderNotFoundView(root);
      updateDocumentMeta({
        title: `Página não encontrada | ${siteName}`,
        description: 'A página solicitada não foi encontrada.',
      });
      break;
  }

  if (scrollTop) {
    window.scrollTo(0, 0);
  }
  if (typeof window.HiKalebSyncScroll === 'function') {
    window.HiKalebSyncScroll();
  }
  if (typeof window.HiKalebRebuildSearch === 'function') {
    window.HiKalebRebuildSearch();
  }
}

function navigate(rawTarget, { push = true, replace = false, fromProjectOpen = false } = {}) {
  const curParams = new URLSearchParams(location.search);
  const dest = new URL(normalizeRouteHref(rawTarget, '/'), location.origin);
  if (curParams.get('preview') === '1' && !dest.searchParams.has('preview')) {
    dest.searchParams.set('preview', '1');
  }

  const nextUrl = dest.pathname + dest.search + dest.hash;
  const currentUrl = location.pathname + location.search + location.hash;

  if (typeof window.HiKalebCloseSearch === 'function') window.HiKalebCloseSearch();
  if (typeof window.HiKalebCloseAllModals === 'function') window.HiKalebCloseAllModals();

  if (fromProjectOpen) {
    document.documentElement.dataset.hkProjectOpening = '1';
    ProjectsOfficeAudio.duckForVideo();
  }

  if (nextUrl !== currentUrl) {
    if (replace) history.replaceState({ hkSpa: true }, '', nextUrl);
    else if (push) history.pushState({ hkSpa: true }, '', nextUrl);
  }

  renderCurrentRoute({ immediateGlider: false, scrollTop: true });
}

window.HiKalebRouter = {
  navigate,
  renderCurrentRoute,
};

window.addEventListener('popstate', () => {
  if (!document.getElementById('app-root')) return;
  renderCurrentRoute({ immediateGlider: false, scrollTop: true });
});

/* ============ Carregamento do Firestore + Contagens de Download ============ */
async function fetchDownloadCounts() {
  try {
    const res = await fetch('/api/downloads/counts', { credentials: 'same-origin' });
    if (res.ok) {
      const data = await res.json();
      if (data?.counts && typeof data.counts === 'object') {
        serverDownloadCounts = data.counts;
      }
    }
  } catch {
    // segue com contagens padrão
  }
}

export async function loadAndApplyPublicContent(forceRefresh = false) {
  const merged = cloneContentDefaults();
  let remoteMap = {};
  let remoteFetchOk = false;
  const isPreview = new URLSearchParams(location.search).get('preview') === '1';

  const countsPromise = fetchDownloadCounts();

  if (isPreview) {
    try {
      const rawDraft = localStorage.getItem(PREVIEW_DRAFT_KEY);
      if (rawDraft) {
        remoteMap = JSON.parse(rawDraft) || {};
      }
      remoteFetchOk = true;
    } catch {
      remoteMap = {};
    }
  } else if (!forceRefresh && cachedRemoteMap && Date.now() - cachedAt < 30000) {
    remoteMap = cachedRemoteMap;
    remoteFetchOk = true;
  } else {
    try {
      const snap = await getDocs(collection(db, 'content'));
      snap.forEach((docSnap) => {
        remoteMap[docSnap.id] = docSnap.data();
      });
      cachedRemoteMap = remoteMap;
      cachedAt = Date.now();
      remoteFetchOk = true;
    } catch (err) {
      console.warn('Usando conteúdo padrão local (fallback):', err?.message || err);
    }
  }

  await countsPromise;
  if (remoteFetchOk) {
    hasLoadedRemoteContent = true;
  }

  activeContent = {
    brand: { ...merged.brand, ...(remoteMap.brand || {}) },
    navigation: { ...merged.navigation, ...(remoteMap.navigation || {}) },
    hero: { ...merged.hero, ...(remoteMap.hero || {}) },
    series: { ...merged.series, ...(remoteMap.series || {}) },
    timeline: { ...merged.timeline, ...(remoteMap.timeline || {}) },
    projects: { ...merged.projects, ...(remoteMap.projects || {}) },
    services: { ...merged.services, ...(remoteMap.services || {}) },
    plugins: { ...merged.plugins, ...(remoteMap.plugins || {}) },
    planos: { ...merged.planos, ...(remoteMap.planos || {}) },
    links: { ...merged.links, ...(remoteMap.links || {}) },
  };

  renderCurrentRoute({ immediateGlider: true, scrollTop: false });

  return {
    content: activeContent,
    remoteIds: Object.keys(remoteMap),
  };
}

window.HiKalebRefreshContent = loadAndApplyPublicContent;

window.addEventListener('storage', (e) => {
  if (e.key === CONTENT_VERSION_KEY) {
    loadAndApplyPublicContent(true);
  }
});

window.HiKalebAuth?.onAuthChange?.(({ isStaff, adminChecked }) => {
  const nextStaff = Boolean(isStaff);
  const nextChecked = Boolean(adminChecked);
  const changed = nextStaff !== hasDevStaffAccess || nextChecked !== authResolvedOnce;
  hasDevStaffAccess = nextStaff;
  if (nextChecked) authResolvedOnce = true;
  if (changed) {
    const curRoute = parseRoute(location.pathname);
    if (curRoute.name === 'downloads' || curRoute.name === 'comunidade' || !document.getElementById('app-root')) {
      renderCurrentRoute({ immediateGlider: true, scrollTop: false });
    } else {
      hydrateNavigation(activeContent.navigation, curRoute.activeNav, true);
      updateSearchCatalog(activeContent);
    }
  }
});

// Primeira pintura imediata com padrões preservando o tema em cache + atualização reativa do Firestore
renderCurrentRoute({ immediateGlider: true, scrollTop: false });
loadAndApplyPublicContent();
