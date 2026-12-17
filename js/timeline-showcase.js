// Interactive FrameCut NLE Timeline Showcase (Premiere Pro & After Effects) + Project Parser
// Ported and integrated cohesively for hi_kaleb

const PREMIERE_TICKS_PER_SECOND = 254016000000;

export function pad2(n) {
  return String(Math.floor(Math.max(0, Number(n) || 0))).padStart(2, '0');
}

export function formatTimecode(seconds, fps = 24) {
  const safeFps = Math.max(1, Math.round(Number(fps) || 24));
  const clamped = Math.max(0, Number(seconds) || 0);
  const totalFrames = Math.floor(clamped * safeFps);
  const frames = totalFrames % safeFps;
  const totalSecs = Math.floor(totalFrames / safeFps);
  const secs = totalSecs % 60;
  const mins = Math.floor(totalSecs / 60) % 60;
  const hrs = Math.floor(totalSecs / 3600);
  return `${pad2(hrs)}:${pad2(mins)}:${pad2(secs)}:${pad2(frames)}`;
}

export function formatMmSs(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${pad2(mins)}:${pad2(rem)}`;
}

export function parseMmSs(str, fallback = 0) {
  const clean = String(str || '').trim();
  if (!clean) return fallback;
  if (/^\d+(\.\d+)?$/.test(clean)) return Math.max(0, Number(clean));
  const parts = clean.split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => Number.isNaN(n) || n < 0)) return fallback;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return fallback;
}

export function extractYouTubeId(url) {
  const raw = String(url || '').trim();
  if (!raw) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) return raw;
  try {
    const u = new URL(raw);
    const host = u.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = u.pathname.replace('/', '').split('/')[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.includes('youtube.com')) {
      if (u.searchParams.get('v')) {
        const v = u.searchParams.get('v');
        return v && /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null;
      }
      const match = u.pathname.match(/\/(shorts|embed|live)\/([a-zA-Z0-9_-]{11})/);
      if (match) return match[2];
    }
  } catch {
    return null;
  }
  return null;
}

export function resolveVideoMedia(url, explicitType = 'mp4') {
  const clean = String(url || '').trim();
  const ytId = extractYouTubeId(clean);
  if (ytId) {
    return {
      youtubeId: ytId,
      normalizedUrl: `https://www.youtube.com/watch?v=${ytId}`,
      isImageOnly: false,
      sourceType: 'youtube',
    };
  }
  const isImageOnly = /\.(jpg|jpeg|png|webp|avif)(\?.*)?$/i.test(clean);
  return {
    youtubeId: null,
    normalizedUrl: clean,
    isImageOnly,
    sourceType: explicitType === 'youtube' ? 'mp4' : explicitType || 'mp4',
  };
}

export function generateProceduralWaveform(seed = 17, bars = 56) {
  const out = [];
  let x = (seed || 1) * 9301 + 49297;
  for (let i = 0; i < bars; i++) {
    x = (x * 9301 + 49297) % 233280;
    const rnd = x / 233280;
    const envelope = Math.sin((i / Math.max(1, bars - 1)) * Math.PI) * 0.45 + 0.55;
    out.push(Number(Math.min(0.95, Math.max(0.14, rnd * envelope)).toFixed(2)));
  }
  return out;
}

export function generateAutoTimeline(durationSec, title = 'Sequência') {
  const dur = Math.max(4, Number(durationSec) || 12);
  const t1 = Number((dur * 0.34).toFixed(2));
  const t2 = Number((dur * 0.68).toFixed(2));
  const bStart = Number((dur * 0.25).toFixed(2));
  const bEnd = Number((dur * 0.62).toFixed(2));
  const hint = String(title || 'Projeto').slice(0, 14);
  const ts = Date.now();
  return {
    cuts: [
      {
        id: `cut-v2-${ts}`,
        track: 'V2',
        label: 'Adjustment / B-Roll',
        startSec: bStart,
        endSec: bEnd,
        color: 'amber',
        effects: ['Lumetri Color', 'Vinheta'],
      },
      {
        id: `cut-v1-${ts}-1`,
        track: 'V1',
        label: `${hint} · Abertura`,
        startSec: 0,
        endSec: t1,
        color: 'blue',
        effects: ['Lumetri Color', 'Warp Stabilizer'],
      },
      {
        id: `cut-v1-${ts}-2`,
        track: 'V1',
        label: 'Corte Rítmico',
        startSec: t1,
        endSec: t2,
        color: 'violet',
        effects: ['Time Remapping', 'RSMB Motion Blur'],
      },
      {
        id: `cut-v1-${ts}-3`,
        track: 'V1',
        label: 'Fechamento',
        startSec: t2,
        endSec: dur,
        color: 'blue',
        effects: ['Lumetri Color', 'Deep Glow'],
      },
      {
        id: `cut-a1-${ts}-1`,
        track: 'A1',
        label: 'Trilha & SFX Master',
        startSec: 0,
        endSec: dur,
        color: 'emerald',
        effects: ['Parametric EQ', 'Multiband Compressor'],
      },
    ],
    markers: [
      { id: `mk-${ts}-1`, timeSec: Number((dur * 0.12).toFixed(2)), label: 'Abertura & Ritmo', note: 'Transição inicial sincronizada com a trilha.' },
      { id: `mk-${ts}-2`, timeSec: t1, label: 'Corte Principal', note: 'Mudança de plano e curva de movimento.' },
      { id: `mk-${ts}-3`, timeSec: t2, label: 'Clímax / Color Grade', note: 'Finalização de contraste e realce.' },
    ],
    keyframes: [
      { id: `kf-${ts}-1`, timeSec: Number((dur * 0.08).toFixed(2)), track: 'V1', param: 'Escala', value: 100 },
      { id: `kf-${ts}-2`, timeSec: bStart, track: 'V2', param: 'Opacidade', value: 100 },
      { id: `kf-${ts}-3`, timeSec: t1, track: 'V1', param: 'Velocidade', value: 160 },
      { id: `kf-${ts}-4`, timeSec: Number((dur * 0.85).toFixed(2)), track: 'V1', param: 'Escala', value: 108 },
    ],
  };
}

export function resolveVideoProjectApp(video) {
  if (video?.projectApp === 'aftereffects' || video?.projectApp === 'premiere') {
    return video.projectApp;
  }
  if (Array.isArray(video?.timelineCuts) && video.timelineCuts.some((c) => String(c?.id || '').startsWith('ae-'))) {
    return 'aftereffects';
  }
  const tools = String(video?.tools || '').toLowerCase();
  if (tools.includes('after effects') && !tools.includes('premiere')) {
    return 'aftereffects';
  }
  return 'premiere';
}

export function pickNextVideoIndex(videos, currentIndex, mode = 'manual', avoidConsecutive = false) {
  if (!Array.isArray(videos) || videos.length <= 1) return 0;
  const current = videos[currentIndex];
  const currentCat = current?.category;
  if (mode === 'random') {
    const candidates = videos
      .map((v, idx) => ({ v, idx }))
      .filter(({ v, idx }) => idx !== currentIndex && (!avoidConsecutive || !currentCat || v.category !== currentCat));
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)].idx;
    }
    const fallback = videos.map((_, idx) => idx).filter((idx) => idx !== currentIndex);
    return fallback[Math.floor(Math.random() * fallback.length)] ?? 0;
  }
  if (mode === 'alternated_category' || avoidConsecutive) {
    for (let offset = 1; offset < videos.length; offset++) {
      const idx = (currentIndex + offset) % videos.length;
      if (!currentCat || videos[idx].category !== currentCat) return idx;
    }
  }
  return (currentIndex + 1) % videos.length;
}

/* ============ Importador Real de Projetos (.prproj / .aep / .json) ============ */
const KNOWN_EFFECT_MATCH_NAMES = {
  'AE.ADBE Lumetri': 'Lumetri Color',
  'ADBE Lumetri': 'Lumetri Color',
  'AE.ADBE Gaussian Blur 2': 'Gaussian Blur',
  'ADBE Gaussian Blur 2': 'Gaussian Blur',
  'ADBE Gaussian Blur': 'Gaussian Blur',
  'ADBE Directional Blur': 'Directional Blur',
  'ADBE Fast Blur': 'Fast Blur',
  'ADBE Motion Blur': 'Motion Blur',
  'ADBE SubspaceStabilizer': 'Warp Stabilizer',
  'AE.ADBE SubspaceStabilizer': 'Warp Stabilizer',
  'ADBE Transform': 'Transform',
  'ADBE Geometry2': 'Transform',
  'ADBE Crop': 'Crop',
  'ADBE Glo2': 'Glow',
  'ADBE Exposure2': 'Exposure',
  'ADBE CurvesCustom': 'Curves',
  'ADBE Pro Levels2': 'Levels',
  'ADBE HUE SATURATION': 'Hue/Saturation',
  'ADBE Tint': 'Tint',
  'ADBE Black&White': 'Black & White',
  'ADBE Invert': 'Invert',
  'ADBE Drop Shadow': 'Drop Shadow',
  'ADBE Turbulent Displace': 'Turbulent Displace',
  'ADBE Sharpen': 'Sharpen',
  'ADBE Unsharp Mask2': 'Unsharp Mask',
  'ADBE UltraKey': 'Ultra Key',
  'ADBE Keylight 906': 'Keylight',
  'ADBE Corner Pin': 'Corner Pin',
  'ADBE Optics Compensation': 'Optics Compensation',
  'ADBE Noise2': 'Noise',
  'ADBE Add Grain': 'Film Grain',
  'ADBE Ramp': 'Gradient Ramp',
  'ADBE Fill': 'Fill',
  'ADBE Echo': 'Echo',
  'ADBE Posterize Time': 'Posterize Time',
  'ADBE Timewarp': 'Timewarp',
  'ADBE Mirror': 'Mirror',
  'ADBE Offset': 'Offset',
  'ADBE Tile': 'Motion Tile',
  'CC Force Motion Blur': 'CC Force Motion Blur',
  'CC Lens': 'CC Lens',
  'CC Light Sweep': 'CC Light Sweep',
  'CC Radial Fast Blur': 'CC Radial Fast Blur',
  'CC Vignette': 'Vinheta (CC)',
  'CC Scale Wipe': 'CC Scale Wipe',
  'CC Toner': 'CC Toner',
};

const THIRD_PARTY_PLUGIN_PATTERNS = [
  { re: /\bDeep\s*Glow\b/i, name: () => 'Deep Glow' },
  { re: /\bOptical\s*Flares\b/i, name: () => 'Optical Flares' },
  { re: /\bRSMB(?:\s*Pro)?\b/i, name: () => 'RSMB Motion Blur' },
  { re: /\bTwixtor(?:\s*Pro)?\b/i, name: () => 'Twixtor' },
  { re: /\bMagic\s*Bullet\s*Looks\b/i, name: () => 'Magic Bullet Looks' },
  { re: /\bFilmConvert(?:\s*Nitrate)?\b/i, name: () => 'FilmConvert' },
  { re: /\bDehancer(?:\s*Pro)?\b/i, name: () => 'Dehancer Film' },
  { re: /\bElement\s*3D?\b/i, name: () => 'Element 3D' },
  { re: /\bParticular\b/i, name: () => 'Trapcode Particular' },
  { re: /\bSaber\b/i, name: () => 'Video Copilot Saber' },
  { re: /\bS_([A-Za-z0-9_]{2,28})\b/, name: (m) => `Sapphire ${m[1].replace(/_/g, ' ')}` },
  { re: /\bBCC[\s_]?([A-Za-z0-9 ]{2,26})\b/, name: (m) => `BCC ${m[1].trim()}` },
  { re: /\buni\.([A-Za-z0-9_]{2,24})\b/i, name: (m) => `Universe ${m[1].replace(/_/g, ' ')}` },
  { re: /\bLumetri\s*Color\b/i, name: () => 'Lumetri Color' },
  { re: /\bWarp\s*Stabilizer\b/i, name: () => 'Warp Stabilizer' },
  { re: /\bGaussian\s*Blur\b/i, name: () => 'Gaussian Blur' },
  { re: /\bDirectional\s*Blur\b/i, name: () => 'Directional Blur' },
  { re: /\bTurbulent\s*Displace\b/i, name: () => 'Turbulent Displace' },
  { re: /\bDrop\s*Shadow\b/i, name: () => 'Drop Shadow' },
  { re: /\bParametric\s*Equalizer\b/i, name: () => 'Parametric EQ' },
  { re: /\bDeNoise\b/i, name: () => 'DeNoise' },
  { re: /\bStudio\s*Reverb\b/i, name: () => 'Studio Reverb' },
  { re: /\bMultiband\s*Compressor\b/i, name: () => 'Multiband Compressor' },
];

function cleanEffectName(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (KNOWN_EFFECT_MATCH_NAMES[trimmed]) return KNOWN_EFFECT_MATCH_NAMES[trimmed];
  if (/^(AE\.ADBE\s*)?(Motion|Opacity|Volume|Channel\s*Volume|Panner|Time\s*Remapping)$/i.test(trimmed)) {
    return /Time\s*Remapping/i.test(trimmed) ? 'Time Remapping' : null;
  }
  for (const pat of THIRD_PARTY_PLUGIN_PATTERNS) {
    const match = trimmed.match(pat.re);
    if (match) return pat.name(match);
  }
  const stripped = trimmed.replace(/^AE\.ADBE\s*/i, '').replace(/^ADBE\s*/i, '').replace(/^PR\./i, '').trim();
  if (stripped.length < 3 || stripped.length > 48 || /^(Intrinsic|Group|Container|Root|Layer|Standard|Audio|Video)$/i.test(stripped)) {
    return null;
  }
  return stripped;
}

function ticksToSec(raw) {
  if (!raw) return null;
  const n = Number(String(raw).trim());
  if (!Number.isFinite(n)) return null;
  return Math.abs(n) > 1_000_000 ? n / PREMIERE_TICKS_PER_SECOND : n;
}

function mapParamName(raw) {
  const lower = String(raw || '').toLowerCase();
  if (lower.includes('scale')) return 'Escala';
  if (lower.includes('opac')) return 'Opacidade';
  if (lower.includes('rotat')) return 'Rotação';
  if (lower.includes('pos')) return 'Posição';
  if (lower.includes('speed') || lower.includes('time')) return 'Velocidade';
  if (lower.includes('expos') || lower.includes('lumetri')) return 'Exposição';
  if (lower.includes('blur')) return 'Desfoque';
  if (lower.includes('glow')) return 'Brilho';
  return String(raw || '').slice(0, 24) || 'Escala';
}

function inferCutColor(track, label) {
  if (String(track).startsWith('A')) return 'emerald';
  const lower = String(label || '').toLowerCase();
  if (
    ['V3', 'V4', 'V5', 'V6'].includes(track) ||
    lower.includes('text') ||
    lower.includes('title') ||
    lower.includes('titulo') ||
    lower.includes('overlay') ||
    lower.includes('adjust')
  ) {
    return 'amber';
  }
  return track === 'V2' ? 'amber' : 'blue';
}

function toVideoTrackId(index) {
  return ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'][Math.min(5, Math.max(0, index))];
}

function toAudioTrackId(index) {
  return ['A1', 'A2', 'A3', 'A4'][Math.min(3, Math.max(0, index))];
}

async function decompressIfGzip(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Seu navegador não suporta descompressão GZIP para .prproj.');
    }
    const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
    return await new Response(stream).text();
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function normalizeToExcerptWindow(rawCuts, rawMarkers, rawKeyframes, excerptStartSec, excerptEndSec, seqZeroSec = 0) {
  const excerptDuration = Math.max(2, excerptEndSec - excerptStartSec);
  const minRawStart = rawCuts.length ? Math.min(...rawCuts.map((c) => c.startSec)) : 0;
  const effZero = seqZeroSec > 0 ? seqZeroSec : minRawStart >= 3590 ? Math.floor(minRawStart / 3600) * 3600 : 0;

  const shiftedCuts = rawCuts
    .map((c) => ({ ...c, startSec: c.startSec - effZero, endSec: c.endSec - effZero }))
    .sort((a, b) => a.startSec - b.startSec);
  const shiftedMarkers = rawMarkers.map((m) => ({ ...m, timeSec: m.timeSec - effZero }));
  const shiftedKfs = rawKeyframes.map((k) => ({ ...k, timeSec: k.timeSec - effZero }));

  const inWin = shiftedCuts.filter((c) => c.endSec > excerptStartSec && c.startSec < excerptEndSec);
  let cuts = [];
  let markers = [];
  let keyframes = [];

  if (inWin.length > 0) {
    cuts = inWin.slice(0, 40).map((c) => ({
      ...c,
      startSec: Number(Math.max(0, c.startSec - excerptStartSec).toFixed(2)),
      endSec: Number(Math.min(excerptDuration, c.endSec - excerptStartSec).toFixed(2)),
    }));
    markers = shiftedMarkers
      .filter((m) => m.timeSec >= excerptStartSec && m.timeSec <= excerptEndSec)
      .slice(0, 20)
      .map((m) => ({ ...m, timeSec: Number((m.timeSec - excerptStartSec).toFixed(2)) }));
    keyframes = shiftedKfs
      .filter((k) => k.timeSec >= excerptStartSec && k.timeSec <= excerptEndSec)
      .slice(0, 32)
      .map((k) => ({ ...k, timeSec: Number((k.timeSec - excerptStartSec).toFixed(2)) }));
  } else if (shiftedCuts.length > 0) {
    const firstStart = shiftedCuts[0].startSec;
    const lastEnd = Math.max(...shiftedCuts.map((c) => c.endSec));
    const totalSpan = Math.max(0.5, lastEnd - firstStart);
    const scale = excerptDuration / totalSpan;
    cuts = shiftedCuts.slice(0, 40).map((c) => ({
      ...c,
      startSec: Number(Math.max(0, (c.startSec - firstStart) * scale).toFixed(2)),
      endSec: Number(Math.min(excerptDuration, Math.max((c.startSec - firstStart) * scale + 0.3, (c.endSec - firstStart) * scale)).toFixed(2)),
    }));
    markers = shiftedMarkers.slice(0, 20).map((m) => ({
      ...m,
      timeSec: Number(Math.max(0, Math.min(excerptDuration, (m.timeSec - firstStart) * scale)).toFixed(2)),
    }));
    keyframes = shiftedKfs.slice(0, 32).map((k) => ({
      ...k,
      timeSec: Number(Math.max(0, Math.min(excerptDuration, (k.timeSec - firstStart) * scale)).toFixed(2)),
    }));
  }

  return {
    cuts: cuts.filter((c) => c.endSec > c.startSec + 0.05),
    markers,
    keyframes,
  };
}

function parsePremiereXml(xmlText, excerptStartSec, excerptEndSec) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Não foi possível interpretar a estrutura XML do arquivo .prproj.');
  }

  const byId = new Map();
  doc.querySelectorAll('[ObjectID]').forEach((el) => {
    const id = el.getAttribute('ObjectID');
    if (id) byId.set(id, el);
  });

  const seqs = Array.from(doc.querySelectorAll('Sequence'));
  let mainSeq = null;
  let bestScore = -1;
  for (const seq of seqs) {
    const trackCount = seq.querySelectorAll('TrackGroup[ObjectRef]').length;
    if (trackCount > bestScore) {
      bestScore = trackCount;
      mainSeq = seq;
    }
  }
  const sequenceName = mainSeq?.querySelector('Name')?.textContent?.trim() || 'Sequência Premiere Pro';

  let seqVideoTracks = [];
  let seqAudioTracks = [];
  const rootGroups = mainSeq ? Array.from(mainSeq.querySelectorAll('TrackGroups > TrackGroup[ObjectRef], TrackGroup[ObjectRef]')) : [];
  for (const ref of rootGroups) {
    const tg = byId.get(ref.getAttribute('ObjectRef') || '');
    if (!tg) continue;
    if (tg.tagName.includes('VideoTrackGroup')) {
      tg.querySelectorAll('Track[ObjectRef]').forEach((tr) => {
        const te = byId.get(tr.getAttribute('ObjectRef') || '');
        if (te) seqVideoTracks.push(te);
      });
    } else if (tg.tagName.includes('AudioTrackGroup')) {
      tg.querySelectorAll('Track[ObjectRef]').forEach((tr) => {
        const te = byId.get(tr.getAttribute('ObjectRef') || '');
        if (te) seqAudioTracks.push(te);
      });
    }
  }
  if (!seqVideoTracks.length) seqVideoTracks = Array.from(doc.querySelectorAll('VideoTrack'));
  if (!seqAudioTracks.length) seqAudioTracks = Array.from(doc.querySelectorAll('AudioTrack'));

  let fps;
  let resolution;
  const tbText = doc.querySelector('VideoMediaType > Timebase, Sequence > Timebase')?.textContent;
  const tb = ticksToSec(tbText);
  if (tb && tb > 0 && tb < 1) {
    const calc = Math.round(1 / tb);
    if (calc >= 15 && calc <= 120) fps = calc;
  }
  const rectText = doc.querySelector('FrameRect')?.textContent?.trim();
  if (rectText) {
    const p = rectText.split(',').map((n) => Number(n.trim()));
    if (p.length === 4 && p[2] > 0 && p[3] > 0) resolution = `${p[2]} × ${p[3]}`;
  }

  const ordered = [];
  const seen = new Set();
  seqVideoTracks.forEach((trk, idx) => {
    const track = toVideoTrackId(idx);
    trk.querySelectorAll('TrackItem[ObjectRef], TrackItem').forEach((ref) => {
      const id = ref.getAttribute('ObjectRef');
      if (!id || seen.has(id)) return;
      const el = byId.get(id);
      if (el) {
        seen.add(id);
        ordered.push({ el, track });
      }
    });
  });
  seqAudioTracks.forEach((trk, idx) => {
    const track = toAudioTrackId(idx);
    trk.querySelectorAll('TrackItem[ObjectRef], TrackItem').forEach((ref) => {
      const id = ref.getAttribute('ObjectRef');
      if (!id || seen.has(id)) return;
      const el = byId.get(id);
      if (el) {
        seen.add(id);
        ordered.push({ el, track });
      }
    });
  });
  if (!ordered.length) {
    doc.querySelectorAll('VideoClipTrackItem').forEach((el) => ordered.push({ el, track: 'V1' }));
    doc.querySelectorAll('AudioClipTrackItem').forEach((el) => ordered.push({ el, track: 'A1' }));
  }

  const allEffects = new Set();
  const rawCuts = [];
  const rawKeyframes = [];
  const ts = Date.now();

  ordered.forEach(({ el, track }, idx) => {
    if (el.tagName.toLowerCase().includes('transition')) return;
    const startSec = ticksToSec(el.querySelector(':scope > Start, ClipTrackItem > Start, Start')?.textContent);
    const endSec = ticksToSec(el.querySelector(':scope > End, ClipTrackItem > End, End')?.textContent);
    if (startSec === null || endSec === null || endSec <= startSec) return;

    let label = el.querySelector(':scope > Name')?.textContent?.trim();
    if (!label) {
      const subId = el.querySelector('SubClip[ObjectRef]')?.getAttribute('ObjectRef');
      if (subId) label = byId.get(subId)?.querySelector(':scope > Name')?.textContent?.trim();
    }
    if (!label) label = el.querySelector('Name')?.textContent?.trim() || `${track}_Clip_${pad2(idx + 1)}`;

    const clipEffects = new Set();
    el.querySelectorAll('ComponentOwner > Components[ObjectRef], Components[ObjectRef]').forEach((cr) => {
      const chain = byId.get(cr.getAttribute('ObjectRef') || '');
      if (!chain) return;
      chain.querySelectorAll('Component[ObjectRef]').forEach((compRef) => {
        const comp = byId.get(compRef.getAttribute('ObjectRef') || '');
        if (!comp) return;
        const rawEff = comp.querySelector('DisplayName')?.textContent?.trim() || comp.querySelector('MatchName')?.textContent?.trim() || '';
        const cleaned = cleanEffectName(rawEff);
        if (cleaned) {
          clipEffects.add(cleaned);
          allEffects.add(cleaned);
        }
        if (!track.startsWith('A')) {
          comp.querySelectorAll('Param[ObjectRef]').forEach((pr, pIdx) => {
            const pEl = byId.get(pr.getAttribute('ObjectRef') || '');
            const kfText = pEl?.querySelector('Keyframes')?.textContent?.trim();
            if (!kfText) return;
            const pName = mapParamName(pEl?.querySelector('Name')?.textContent?.trim() || cleaned || 'Escala');
            kfText.split(';').filter(Boolean).forEach((entry, kIdx) => {
              const cols = entry.split(',');
              if (cols.length < 2) return;
              const t = ticksToSec(cols[0]);
              const v = Number(cols[1]);
              if (t === null || !Number.isFinite(v)) return;
              const alignedT = t >= startSec && t <= endSec ? t : startSec + Math.min(endSec - startSec, Math.max(0, t));
              rawKeyframes.push({ id: `pr-kf-${idx}-${pIdx}-${kIdx}-${ts}`, timeSec: alignedT, track, param: pName, value: Math.round(v) });
            });
          });
        }
      });
    });

    rawCuts.push({
      id: `pr-${track.toLowerCase()}-${idx}-${ts}`,
      track,
      label: label.slice(0, 60),
      startSec,
      endSec,
      color: inferCutColor(track, label),
      effects: Array.from(clipEffects).slice(0, 10),
    });
  });

  const rawMarkers = [];
  doc.querySelectorAll('Marker, CommentMarker').forEach((el, idx) => {
    const timeSec = ticksToSec(el.querySelector('StartTime, Start')?.textContent);
    if (timeSec === null || timeSec < 0) return;
    rawMarkers.push({
      id: `pr-mk-${idx}-${ts}`,
      timeSec,
      label: (el.querySelector('Name')?.textContent?.trim() || `Marcador ${idx + 1}`).slice(0, 60),
      note: (el.querySelector('Comment')?.textContent?.trim() || '').slice(0, 160),
    });
  });

  const normalized = normalizeToExcerptWindow(rawCuts, rawMarkers, rawKeyframes, excerptStartSec, excerptEndSec);
  if (!normalized.cuts.length) {
    const auto = generateAutoTimeline(Math.max(4, excerptEndSec - excerptStartSec), sequenceName);
    return {
      sourceApp: 'Premiere Pro',
      sequenceName,
      fps,
      resolution,
      cuts: auto.cuts,
      markers: auto.markers,
      keyframes: auto.keyframes,
      detectedEffects: Array.from(allEffects),
      summary: `Arquivo .prproj lido ("${sequenceName}"). Efeitos detectados: ${allEffects.size}.`,
    };
  }
  return {
    sourceApp: 'Premiere Pro',
    sequenceName,
    fps,
    resolution,
    cuts: normalized.cuts,
    markers: normalized.markers,
    keyframes: normalized.keyframes,
    detectedEffects: Array.from(allEffects),
    summary: `Premiere Pro "${sequenceName}": ${normalized.cuts.length} clipes, ${normalized.markers.length} marcadores, ${normalized.keyframes.length} keyframes.`,
  };
}

function parseAeBinary(bytes, excerptStartSec, excerptEndSec, fileName) {
  const decoder = new TextDecoder('latin1');
  const text = decoder.decode(bytes);
  const foundEffects = new Set();
  for (const pat of THIRD_PARTY_PLUGIN_PATTERNS) {
    const m = text.match(pat.re);
    if (m) foundEffects.add(pat.name(m));
  }
  Object.entries(KNOWN_EFFECT_MATCH_NAMES).forEach(([k, v]) => {
    if (text.includes(k)) foundEffects.add(v);
  });
  const clipMatches = Array.from(text.matchAll(/[A-Za-z0-9_\-\s]{3,40}\.(?:mp4|mov|mxf|png|jpg|wav|aep)/gi))
    .map((m) => m[0].trim())
    .filter((v, i, a) => a.indexOf(v) === i)
    .slice(0, 6);

  const dur = Math.max(4, excerptEndSec - excerptStartSec);
  const effArr = Array.from(foundEffects);
  const cuts = [];
  const ts = Date.now();
  if (clipMatches.length) {
    const step = dur / Math.min(4, clipMatches.length);
    clipMatches.slice(0, 4).forEach((lbl, idx) => {
      const trk = idx === 0 ? 'V2' : 'V1';
      cuts.push({
        id: `ae-bin-${idx}-${ts}`,
        track: trk,
        label: lbl.slice(0, 44),
        startSec: Number((idx * step).toFixed(2)),
        endSec: Number(((idx + 1) * step).toFixed(2)),
        color: inferCutColor(trk, lbl),
        effects: effArr.slice(0, 4),
      });
    });
  } else {
    const auto = generateAutoTimeline(dur, fileName);
    cuts.push(...auto.cuts.map((c, i) => ({ ...c, id: `ae-bin-${i}-${ts}`, effects: effArr.slice(0, 4) })));
  }
  const auto = generateAutoTimeline(dur, fileName);
  return {
    sourceApp: 'After Effects',
    sequenceName: fileName.replace(/\.(aep|aepx)$/i, ''),
    cuts,
    markers: auto.markers,
    keyframes: auto.keyframes,
    detectedEffects: effArr,
    summary: `Projeto After Effects "${fileName}": ${cuts.length} camadas reconstruídas e ${effArr.length} efeitos detectados. Para 100% dos keyframes exatos, use o Script .jsx no AE.`,
  };
}

export async function parseEditingProjectFile(file, excerptStartSec = 0, excerptEndSec = 12) {
  const name = String(file?.name || '');
  const lower = name.toLowerCase();
  const buf = await file.arrayBuffer();

  if (lower.endsWith('.json')) {
    const data = JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(buf)));
    const rawCuts = Array.isArray(data.cuts || data.layers) ? data.cuts || data.layers : [];
    const rawMarkers = Array.isArray(data.markers) ? data.markers : [];
    const rawKfs = Array.isArray(data.keyframes) ? data.keyframes : [];
    const ts = Date.now();
    const mappedCuts = rawCuts.map((c, idx) => ({
      id: String(c.id || `ae-cut-${idx}-${ts}`),
      track: c.track || (idx === 0 ? 'V2' : 'V1'),
      label: String(c.label || c.name || `Camada ${idx + 1}`).slice(0, 60),
      startSec: Number(c.startSec ?? c.inPoint ?? 0),
      endSec: Number(c.endSec ?? c.outPoint ?? 5),
      color: c.color || inferCutColor(c.track || 'V1', c.label || ''),
      effects: Array.isArray(c.effects) ? c.effects.map((e) => cleanEffectName(e) || e).filter(Boolean).slice(0, 10) : [],
    }));
    const mappedMarkers = rawMarkers.map((m, i) => ({
      id: String(m.id || `mk-${i}-${ts}`),
      timeSec: Number(m.timeSec ?? m.time ?? 0),
      label: String(m.label || m.comment || `Marcador ${i + 1}`).slice(0, 60),
      note: String(m.note || m.comment || '').slice(0, 160),
    }));
    const mappedKfs = rawKfs.map((k, i) => ({
      id: String(k.id || `kf-${i}-${ts}`),
      timeSec: Number(k.timeSec ?? k.time ?? 0),
      track: k.track || 'V1',
      param: mapParamName(k.param || k.property || 'Escala'),
      value: Math.round(Number(k.value ?? 100) || 100),
    }));
    const norm = normalizeToExcerptWindow(mappedCuts, mappedMarkers, mappedKfs, excerptStartSec, excerptEndSec);
    return {
      sourceApp: 'JSON',
      sequenceName: data.compName || data.sequenceName || name.replace(/\.json$/i, ''),
      fps: Number(data.fps) || undefined,
      resolution: data.resolution || undefined,
      cuts: norm.cuts,
      markers: norm.markers,
      keyframes: norm.keyframes,
      detectedEffects: [],
      summary: `JSON "${name}" importado: ${norm.cuts.length} camadas, ${norm.markers.length} marcadores e ${norm.keyframes.length} keyframes.`,
    };
  }

  if (lower.endsWith('.prproj')) {
    const xml = await decompressIfGzip(buf);
    return parsePremiereXml(xml, excerptStartSec, excerptEndSec);
  }

  if (lower.endsWith('.aep') || lower.endsWith('.aepx')) {
    const bytes = new Uint8Array(buf);
    const head = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 200));
    if (head.trim().startsWith('<?xml') || head.includes('<AfterEffectsProject')) {
      const xml = new TextDecoder('utf-8').decode(bytes);
      const parsed = parsePremiereXml(xml, excerptStartSec, excerptEndSec);
      return { ...parsed, sourceApp: 'After Effects' };
    }
    return parseAeBinary(bytes, excerptStartSec, excerptEndSec, name);
  }

  throw new Error('Formato não suportado. Use .prproj (Premiere), .aep/.aepx (After Effects) ou .json.');
}

export function downloadAfterEffectsExporterScript() {
  const script = `/* FrameCut Showcase — Exportador JSON para After Effects */\n(function(){\n  var comp = app.project && app.project.activeItem;\n  if (!comp || !(comp instanceof CompItem)) { alert("Abra uma composição ativa primeiro."); return; }\n  var cuts = [], markers = [], keyframes = [];\n  for (var i = 1; i <= comp.numLayers; i++) {\n    var l = comp.layer(i);\n    var isAud = !l.hasVideo && l.hasAudio;\n    var trk = isAud ? ("A" + Math.min(4, Math.max(1, i))) : ("V" + Math.min(6, Math.max(1, comp.numLayers - i + 1)));\n    var fxList = [];\n    try { var fxGrp = l.property("ADBE Effect Parade"); if (fxGrp) { for (var e = 1; e <= fxGrp.numProperties; e++) fxList.push(fxGrp.property(e).name); } } catch(_){}\n    cuts.push({ track: trk, label: l.name, startSec: Number(l.inPoint.toFixed(3)), endSec: Number(l.outPoint.toFixed(3)), effects: fxList });\n    try {\n      var sc = l.property("ADBE Transform Group").property("ADBE Scale");\n      for (var k = 1; k <= Math.min(8, sc.numKeys); k++) {\n        var val = sc.keyValue(k);\n        keyframes.push({ track: isAud ? "V1" : trk, timeSec: Number(sc.keyTime(k).toFixed(3)), param: "Escala", value: Math.round(val[0] || 100) });\n      }\n    } catch(_){}\n  }\n  if (comp.markerProperty) {\n    for (var m = 1; m <= comp.markerProperty.numKeys; m++) {\n      markers.push({ timeSec: Number(comp.markerProperty.keyTime(m).toFixed(3)), label: comp.markerProperty.keyValue(m).comment || ("Marcador " + m), note: "" });\n    }\n  }\n  var payload = { compName: comp.name, fps: Math.round(comp.frameRate), resolution: comp.width + " × " + comp.height, duration: Number(comp.duration.toFixed(3)), cuts: cuts, markers: markers, keyframes: keyframes };\n  var out = File.saveDialog("Salvar timeline para o hi_kaleb Admin", "*.json");\n  if (out) { out.encoding = "UTF-8"; out.open("w"); out.write(JSON.stringify(payload, null, 2)); out.close(); alert("Exportado com sucesso!"); }\n})();\n`;
  const blob = new Blob([script], { type: 'text/javascript;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'FrameCut_Export_AfterEffects.jsx';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ============ YouTube IFrame API Helper ============ */
let ytApiPromise = null;
function loadYouTubeIframeApi() {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

/* ============ Inline SVG Icons (Crisp Studio Aesthetic) ============ */
const ICONS = {
  film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4"/></svg>',
  zap: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M15 18l-6-6 6-6"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 18l6-6-6-6"/></svg>',
  chevD: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M6 9l6 6 6-6"/></svg>',
  vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M22 9l-6 6M16 9l6 6"/></svg>',
  max: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  select: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 3l14 9-6.5 1.8L9 20z"/></svg>',
  razor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12"/></svg>',
  pen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>',
  hand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 11V6a2 2 0 0 0-4 0v4M14 10V4a2 2 0 0 0-4 0v6M10 10V6a2 2 0 0 0-4 0v8l-1.5-1.5a2 2 0 0 0-2.8 2.8L7 21h9a4 4 0 0 0 4-4v-6a2 2 0 0 0-2-2z"/></svg>',
  snap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 15V9a6 6 0 0 1 12 0v6M6 15h4M14 15h4"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.5 1.5M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7L13 18"/></svg>',
  marker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
  reset: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.9 17.9A10 10 0 0 1 12 19c-6.5 0-10-7-10-7a18 18 0 0 1 5.1-5.9M9.9 4.2A9 9 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.3 4.3M2 2l20 20"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
  unlock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>',
  sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="2" y1="14" x2="6" y2="14"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="18" y1="16" x2="22" y2="16"/></svg>',
};

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getClipPalette(track, color, label) {
  const isAudio = String(track).startsWith('A') || color === 'emerald';
  if (isAudio) {
    return { bg: '#2a684d', top: '#449e76', border: '#3f8a69', text: '#e6f5ee' };
  }
  const lower = String(label || '').toLowerCase();
  const isGraphic =
    ['V3', 'V4', 'V5', 'V6'].includes(track) ||
    color === 'amber' ||
    color === 'pink' ||
    lower.includes('overlay') ||
    lower.includes('title') ||
    lower.includes('tipografia') ||
    lower.includes('adjustment') ||
    lower.includes('b-roll') ||
    lower.includes('macro');
  if (color === 'violet') {
    return { bg: '#5c4e87', top: '#9b87d4', border: '#7967ad', text: '#f1edff' };
  }
  if (isGraphic) {
    return { bg: '#8c5b2e', top: '#c48345', border: '#a66f3a', text: '#f7ece1' };
  }
  return { bg: '#4b619e', top: '#708ad1', border: '#6078bc', text: '#eef2fb' };
}

function trackSortPriority(track) {
  const order = { V6: 0, V5: 1, V4: 2, V3: 3, V2: 4, V1: 5, A1: 6, A2: 7, A3: 8, A4: 9 };
  return order[track] ?? 10;
}

/* ============ Interactive FrameCut Showcase Engine ============ */
export function mountTimelineShowcase(containerEl, options = {}) {
  if (!containerEl) return () => {};

  const { timelineConfig = {}, projectsFallback = [] } = options;

  const rawItems = Array.isArray(timelineConfig.items) && timelineConfig.items.length
    ? timelineConfig.items
    : projectsFallback;

  const playlist = rawItems
    .filter((v) => v && v.active !== false && v.showInHero !== false)
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
    .map((v, i) => {
      const start = Math.max(0, Number(v.excerptStartSec) || 0);
      const end = Math.max(start + 2, Number(v.excerptEndSec) || start + 12);
      const media = resolveVideoMedia(v.videoUrl || v.posterUrl || '', v.sourceType);
      const auto = generateAutoTimeline(end - start, v.title || `Projeto ${i + 1}`);
      return {
        id: String(v.id || `tl-${i}`),
        slug: String(v.slug || '').trim(),
        title: String(v.title || `Projeto ${i + 1}`).trim(),
        description: String(v.description || '').trim(),
        client: String(v.client || 'Portfólio hi_kaleb').trim(),
        resolution: String(v.resolution || '3840 × 2160').trim(),
        fps: Math.max(12, Number(v.fps) || 24),
        tools: String(v.tools || 'Premiere Pro, After Effects').trim(),
        projectApp: resolveVideoProjectApp(v),
        sourceType: media.sourceType,
        youtubeId: media.youtubeId,
        videoUrl: media.normalizedUrl,
        posterUrl: String(v.posterUrl || v.thumb || (media.youtubeId ? `https://i.ytimg.com/vi/${media.youtubeId}/hqdefault.jpg` : '')).trim(),
        isImageOnly: media.isImageOnly || !media.normalizedUrl,
        excerptStartSec: start,
        excerptEndSec: end,
        category: String(v.category || 'Motion Design'),
        fadeDurationMs: Math.max(100, Number(v.fadeDurationMs) || Number(timelineConfig.fadeDurationMs) || 600),
        timelineCuts: Array.isArray(v.timelineCuts) && v.timelineCuts.length ? v.timelineCuts : auto.cuts,
        timelineMarkers: Array.isArray(v.timelineMarkers) && v.timelineMarkers.length ? v.timelineMarkers : auto.markers,
        timelineKeyframes: Array.isArray(v.timelineKeyframes) && v.timelineKeyframes.length ? v.timelineKeyframes : auto.keyframes,
      };
    });

  if (!playlist.length) {
    containerEl.innerHTML = `<div class="fc-empty"><strong>Nenhum vídeo ativo na Timeline</strong><span>Adicione ou ative vídeos na aba Timeline NLE do painel Admin.</span></div>`;
    return () => {};
  }

  const state = {
    idx: 0,
    isPlaying: true,
    isMuted: true,
    relativeTime: 0,
    inPointSec: null,
    outPointSec: null,
    activeTool: 'select',
    snapEnabled: true,
    linkedSelection: true,
    zoom: 1,
    selectedClipId: null,
    expandedLayerIds: new Set(),
    hiddenTracks: {},
    lockedTracks: {},
    mutedTracks: {},
    soloTracks: {},
    aeSwitches: { shy: false, motionBlur: true, frameBlend: true },
    sessionCuts: [],
    sessionMarkers: [],
    sessionKeyframes: [],
    hasVisitorEdits: false,
    statusNote: null,
    isDraggingWin: false,
    dragOffset: { x: 0, y: 0 },
    tilt: { rx: 2.2, ry: -5.4 },
    ytPlayer: null,
    ytPollTimer: null,
    fallbackTimer: null,
    fadeTimer: null,
    disposed: false,
  };

  const cfg = {
    heroTitle: String(timelineConfig.heroTitle || 'Edição Frame a Frame.'),
    heroSubtitle: String(timelineConfig.heroSubtitle || 'Cada corte, transição e ajuste de cor pensado para dar ritmo e personalidade ao vídeo.'),
    autoRotate: timelineConfig.autoRotate !== false,
    rotationMode: String(timelineConfig.rotationMode || 'manual'),
    avoidConsecutive: Boolean(timelineConfig.avoidConsecutiveCategory),
    allowDrag: timelineConfig.allowDrag !== false,
  };

  containerEl.innerHTML = `
    <div class="fc-showcase-grid" id="fc-showcase-grid">
      <div class="fc-macbook" id="fc-left-panel" aria-label="Informações do vídeo em destaque"></div>
      <div class="fc-nle-perspective">
        <div class="fc-nle-window" id="fc-nle-window"></div>
      </div>
    </div>
  `;

  const REST_TILT = { rx: 2.2, ry: -5.4 };
  const gridEl = containerEl.querySelector('#fc-showcase-grid');
  const leftEl = containerEl.querySelector('#fc-left-panel');
  const perspEl = containerEl.querySelector('.fc-nle-perspective');
  const winEl = containerEl.querySelector('#fc-nle-window');

  const applyWindowTransform = () => {
    if (!winEl) return;
    winEl.style.transform = `translate3d(${state.dragOffset.x}px, ${state.dragOffset.y}px, 0) rotateX(${state.tilt.rx.toFixed(2)}deg) rotateY(${state.tilt.ry.toFixed(2)}deg)`;
  };

  const curVideo = () => playlist[state.idx] || playlist[0];
  const curDuration = () => {
    const v = curVideo();
    return Math.max(2, v.excerptEndSec - v.excerptStartSec);
  };

  const resetSandboxForVideo = (v) => {
    state.sessionCuts = JSON.parse(JSON.stringify(v.timelineCuts));
    state.sessionMarkers = JSON.parse(JSON.stringify(v.timelineMarkers));
    state.sessionKeyframes = JSON.parse(JSON.stringify(v.timelineKeyframes));
    state.hasVisitorEdits = false;
    state.selectedClipId = null;
    state.hiddenTracks = {};
    state.lockedTracks = {};
    state.mutedTracks = {};
    state.soloTracks = {};
    state.inPointSec = null;
    state.outPointSec = null;
    state.statusNote = null;
  };

  resetSandboxForVideo(curVideo());

  const stopMediaTimers = () => {
    if (state.ytPollTimer) {
      window.clearInterval(state.ytPollTimer);
      state.ytPollTimer = null;
    }
    if (state.fallbackTimer) {
      window.clearInterval(state.fallbackTimer);
      state.fallbackTimer = null;
    }
    if (state.ytPlayer) {
      try {
        state.ytPlayer.destroy();
      } catch {}
      state.ytPlayer = null;
    }
  };

  const transitionToIndex = (targetIdx) => {
    if (state.disposed) return;
    const nextIdx = ((targetIdx % playlist.length) + playlist.length) % playlist.length;
    state.isPlaying = true;
    if (nextIdx === state.idx) {
      seekRelative(0);
      return;
    }
    const screenWrap = winEl.querySelector('.fc-screen-fade');
    if (screenWrap) screenWrap.classList.add('is-fading');
    if (state.fadeTimer) window.clearTimeout(state.fadeTimer);
    state.fadeTimer = window.setTimeout(() => {
      if (state.disposed) return;
      state.idx = nextIdx;
      state.relativeTime = 0;
      resetSandboxForVideo(curVideo());
      renderAll();
    }, 220);
  };

  const handleExcerptEnded = () => {
    if (playlist.length > 1) {
      const nextIdx = pickNextVideoIndex(playlist, state.idx, cfg.rotationMode, cfg.avoidConsecutive);
      transitionToIndex(nextIdx);
    } else {
      seekRelative(0);
    }
  };

  const updateLiveProgressUi = () => {
    const dur = curDuration();
    const pct = Math.max(0, Math.min(100, (state.relativeTime / dur) * 100));
    const tc = formatTimecode(state.relativeTime, curVideo().fps);

    const leftProg = leftEl.querySelector('.fc-prog-fill');
    if (leftProg) leftProg.style.width = `${pct}%`;

    const tcEl = winEl.querySelector('.fc-transport-tc');
    if (tcEl) tcEl.textContent = tc;

    const seqTcEl = winEl.querySelector('.fc-seq-tc');
    if (seqTcEl) seqTcEl.textContent = tc;

    const scrubFill = winEl.querySelector('.fc-scrub-fill');
    const scrubThumb = winEl.querySelector('.fc-scrub-thumb');
    if (scrubFill) scrubFill.style.width = `${pct}%`;
    if (scrubThumb) scrubThumb.style.left = `${pct}%`;

    const playhead = winEl.querySelector('.fc-playhead');
    if (playhead) playhead.style.left = `${pct}%`;

    const vuL = winEl.querySelector('.fc-vu-l');
    const vuR = winEl.querySelector('.fc-vu-r');
    if (vuL && vuR) {
      const anySolo = Object.values(state.soloTracks).some(Boolean);
      const a1Muted = state.mutedTracks.A1 || (anySolo && !state.soloTracks.A1);
      const effMuted = state.isMuted || a1Muted;
      if (state.isPlaying && !effMuted) {
        const wave = Math.abs(Math.sin(state.relativeTime * 7.5)) * 0.45 + 0.42;
        vuL.style.width = `${Math.round(Math.min(96, wave * 92))}%`;
        vuR.style.width = `${Math.round(Math.min(96, wave * 84 + 6))}%`;
      } else {
        vuL.style.width = '4%';
        vuR.style.width = '4%';
      }
    }

    if (
      state.isPlaying &&
      state.inPointSec !== null &&
      state.outPointSec !== null &&
      state.outPointSec > state.inPointSec + 0.25 &&
      state.relativeTime >= state.outPointSec
    ) {
      seekRelative(state.inPointSec);
    }
  };

  function seekRelative(relSec) {
    const dur = curDuration();
    const clamped = Math.max(0, Math.min(dur, Number(relSec) || 0));
    state.relativeTime = clamped;
    const v = curVideo();
    const absTarget = v.excerptStartSec + clamped;

    const mp4El = winEl.querySelector('#fc-mp4-player');
    if (mp4El) {
      try {
        mp4El.currentTime = absTarget;
      } catch {}
    } else if (state.ytPlayer && typeof state.ytPlayer.seekTo === 'function') {
      try {
        state.ytPlayer.seekTo(absTarget, true);
      } catch {}
    }
    updateLiveProgressUi();
  }

  const togglePlay = () => {
    state.isPlaying = !state.isPlaying;
    const mp4El = winEl.querySelector('#fc-mp4-player');
    if (mp4El) {
      if (state.isPlaying) mp4El.play().catch(() => {});
      else mp4El.pause();
    } else if (state.ytPlayer) {
      try {
        if (state.isPlaying) state.ytPlayer.playVideo();
        else state.ytPlayer.pauseVideo();
      } catch {}
    }
    renderTransportIcons();
    renderScreenPlayOverlay();
  };

  const toggleMute = () => {
    state.isMuted = !state.isMuted;
    const anySolo = Object.values(state.soloTracks).some(Boolean);
    const a1Muted = state.mutedTracks.A1 || (anySolo && !state.soloTracks.A1);
    const effMuted = state.isMuted || a1Muted;
    const mp4El = winEl.querySelector('#fc-mp4-player');
    if (mp4El) mp4El.muted = effMuted;
    if (state.ytPlayer) {
      try {
        if (effMuted) state.ytPlayer.mute();
        else state.ytPlayer.unMute();
      } catch {}
    }
    renderTransportIcons();
  };

  function renderTransportIcons() {
    const playBtn = winEl.querySelector('[data-fc-action="toggle-play"]');
    if (playBtn) {
      playBtn.innerHTML = state.isPlaying ? ICONS.pause : ICONS.play;
      playBtn.setAttribute('aria-label', state.isPlaying ? 'Pausar' : 'Reproduzir');
    }
    const muteBtn = winEl.querySelector('[data-fc-action="toggle-mute"]');
    if (muteBtn) {
      muteBtn.innerHTML = state.isMuted ? ICONS.mute : ICONS.vol;
      muteBtn.classList.toggle('is-unmuted', !state.isMuted);
    }
  }

  function renderScreenPlayOverlay() {
    const overlay = winEl.querySelector('.fc-play-overlay-btn');
    if (overlay) {
      overlay.classList.toggle('is-playing', state.isPlaying);
    }
  }

  function renderLeftPanel() {
    const v = curVideo();
    const pct = Math.max(0, Math.min(100, (state.relativeTime / curDuration()) * 100));
    const descText = v.description || cfg.heroSubtitle || '';

    leftEl.innerHTML = `
      <div class="fc-mb-stage">
        <div class="fc-mb-lid">
          <div class="fc-mb-bezel">
            <div class="fc-mb-notch" aria-hidden="true"><span class="fc-mb-cam"></span></div>
            <div class="fc-mb-screen">
              <div class="fc-mb-wallpaper" aria-hidden="true"></div>
              <div class="fc-mb-glass" aria-hidden="true"></div>
              <div class="fc-mb-menubar">
                <span class="fc-mb-traffic" aria-hidden="true"><i></i><i></i><i></i></span>
              </div>

              <div class="fc-mb-body">
                <span class="fc-mb-kicker">${esc(v.category || 'Showreel')}</span>
                <h3 class="fc-mb-title">${esc(v.title)}</h3>
                ${descText ? `<p class="fc-mb-desc">${esc(descText)}</p>` : ''}
              </div>

              <div class="fc-mb-foot">
                <div class="fc-prog-track"><div class="fc-prog-fill" style="width:${pct}%"></div></div>
              </div>
            </div>
          </div>
        </div>
        <div class="fc-mb-base" aria-hidden="true">
          <div class="fc-mb-hinge"></div>
          <div class="fc-mb-front-edge">
            <span class="fc-mb-scoop"></span>
          </div>
          <div class="fc-mb-desk-shadow"></div>
        </div>
      </div>
    `;
  }

  function renderTimelineSubpanel() {
    const panelEl = winEl.querySelector('#fc-nle-timeline-host');
    if (!panelEl) return;

    const v = curVideo();
    const dur = curDuration();
    const isAe = v.projectApp === 'aftereffects';
    const pct = Math.max(0, Math.min(100, (state.relativeTime / dur) * 100));
    const tickCount = Math.max(4, Math.round(4 * state.zoom));
    const ticks = Array.from({ length: tickCount + 1 }, (_, i) => (dur / tickCount) * i);
    const seed = v.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 17);
    const waveform = generateProceduralWaveform(seed, 56);
    const selectedClip = state.sessionCuts.find((c) => c.id === state.selectedClipId) || null;

    if (isAe) {
      const layers = [...state.sessionCuts].sort((a, b) => trackSortPriority(a.track) - trackSortPriority(b.track) || a.startSec - b.startSec);
      panelEl.innerHTML = `
        <div class="fc-ae-panel">
          <div class="fc-nle-seqbar">
            <div class="fc-nle-seqbar-l">
              <span class="fc-nle-seqtab is-ae">Comp 01</span>
              <span class="fc-seq-tc fc-mono">${formatTimecode(state.relativeTime, v.fps)}</span>
              <button type="button" class="fc-nle-minibtn${state.aeSwitches.motionBlur ? ' is-on' : ''}" data-fc-ae-sw="motionBlur" title="Motion Blur">MB</button>
              <button type="button" class="fc-nle-minibtn${state.aeSwitches.frameBlend ? ' is-on' : ''}" data-fc-ae-sw="frameBlend" title="Frame Blending">FB</button>
              <button type="button" class="fc-nle-minibtn" data-fc-action="add-marker" title="Adicionar marcador (M)">${ICONS.marker}</button>
            </div>
            <div class="fc-nle-seqbar-r">
              ${state.hasVisitorEdits ? `<button type="button" class="fc-nle-reset" data-fc-action="reset-sandbox">${ICONS.reset}<span>Reset</span></button>` : ''}
              <button type="button" class="fc-nle-zbtn" data-fc-zoom="-0.3">-</button>
              <span class="fc-mono fc-zval">${state.zoom.toFixed(1)}x</span>
              <button type="button" class="fc-nle-zbtn" data-fc-zoom="0.3">+</button>
            </div>
          </div>

          <div class="fc-nle-body">
            <div class="fc-ae-layers-col">
              <div class="fc-ae-col-head"><span>#</span><span>Camada / Efeitos</span><span>Modo</span></div>
              ${layers
                .map((layer, idx) => {
                  const pal = getClipPalette(layer.track, layer.color, layer.label);
                  const hidden = Boolean(state.hiddenTracks[layer.id]);
                  const locked = Boolean(state.lockedTracks[layer.id]);
                  const expanded = state.expandedLayerIds.has(layer.id);
                  const sel = state.selectedClipId === layer.id;
                  const isAudio = layer.track.startsWith('A');
                  return `
                    <div class="fc-ae-layer-row${sel ? ' is-selected' : ''}" data-fc-clip-select="${esc(layer.id)}">
                      <div class="fc-ae-layer-ctrls">
                        <button type="button" class="fc-ae-exp" data-fc-ae-exp="${esc(layer.id)}" title="Expandir propriedades">${expanded ? ICONS.chevD : ICONS.chevR}</button>
                        <button type="button" class="fc-trk-ico${hidden ? ' is-off' : ''}" data-fc-hide="${esc(layer.id)}">${hidden ? ICONS.eyeOff : ICONS.eye}</button>
                        <button type="button" class="fc-trk-ico${locked ? ' is-warn' : ''}" data-fc-lock="${esc(layer.id)}">${locked ? ICONS.lock : ICONS.unlock}</button>
                      </div>
                      <span class="fc-ae-idx fc-mono">${idx + 1}</span>
                      <span class="fc-ae-swatch" style="background:${pal.top}"></span>
                      <span class="fc-ae-name">${esc(layer.label)}</span>
                      <span class="fc-ae-blend">${isAudio ? 'Áudio' : 'Normal'}</span>
                    </div>
                    ${
                      expanded
                        ? `<div class="fc-ae-layer-sub">${
                            Array.isArray(layer.effects) && layer.effects.length
                              ? `fx: ${layer.effects.map(esc).join(' · ')}`
                              : 'Transform: Âncora · Posição · Escala · Rotação · Opacidade'
                          }</div>`
                        : ''
                    }
                  `;
                })
                .join('')}
            </div>

            <div class="fc-nle-scroll nle-scroll" id="fc-timeline-scroll">
              <div class="fc-nle-canvas" id="fc-timeline-canvas" style="width:${Math.round(state.zoom * 100)}%">
                <div class="fc-nle-ruler" data-fc-scrub-zone="true">
                  ${ticks
                    .map(
                      (t, i) => `
                        <div class="fc-ruler-tick${i === ticks.length - 1 ? ' is-end' : ''}" style="left:${(t / dur) * 100}%">
                          <span>${formatTimecode(t, v.fps).slice(0, 8)}</span>
                        </div>
                      `
                    )
                    .join('')}
                  ${state.sessionMarkers
                    .map(
                      (m) => `
                        <button type="button" class="fc-marker-pin" style="left:${Math.max(1, Math.min(99, (m.timeSec / dur) * 100))}%" data-fc-seek="${m.timeSec}" title="${esc(m.label)}${m.note ? ` — ${esc(m.note)}` : ''}">
                          <i></i>
                        </button>
                      `
                    )
                    .join('')}
                </div>
                ${layers
                  .map((layer) => {
                    const pal = getClipPalette(layer.track, layer.color, layer.label);
                    const start = Math.max(0, Math.min(dur - 0.15, layer.startSec));
                    const end = Math.max(start + 0.15, Math.min(dur, layer.endSec));
                    const wPct = Math.max(3, ((end - start) / dur) * 100);
                    const lPct = Math.min(100 - wPct, (start / dur) * 100);
                    const hidden = Boolean(state.hiddenTracks[layer.id]);
                    const sel = state.selectedClipId === layer.id;
                    const expanded = state.expandedLayerIds.has(layer.id);
                    const isAudio = layer.track.startsWith('A');
                    const layerKfs = state.sessionKeyframes.filter((k) => k.track === layer.track);
                    return `
                      <div class="fc-ae-track-row${hidden ? ' is-hidden' : ''}" data-fc-scrub-zone="true">
                        <div class="fc-clip-block${sel ? ' is-selected' : ''}" data-fc-clip-select="${esc(layer.id)}" style="left:${lPct}%;width:${wPct}%;background:${pal.bg};border-color:${sel ? '#fff' : pal.border}">
                          <div class="fc-clip-top" style="background:${pal.top}"></div>
                          <div class="fc-clip-in">
                            <span style="color:${pal.text}">${esc(layer.label)}</span>
                            ${!isAudio && layer.effects?.length ? `<em class="fc-fx-pill">fx (${layer.effects.length})</em>` : ''}
                          </div>
                          ${
                            isAudio
                              ? `<div class="fc-waveform">${waveform.map((a) => `<span style="height:${Math.max(14, Math.round(a * 100))}%"></span>`).join('')}</div>`
                              : ''
                          }
                        </div>
                        ${
                          !isAudio
                            ? layerKfs
                                .map((kf) => {
                                  const kPct = Math.max(1.5, Math.min(98.5, (kf.timeSec / dur) * 100));
                                  const near = Math.abs(kf.timeSec - state.relativeTime) < 0.25;
                                  return `<button type="button" class="fc-kf-diamond${near ? ' is-near' : ''}" style="left:${kPct}%" data-fc-kf="${kf.timeSec}" data-fc-kf-note="${esc(`${kf.param}: ${kf.value}`)}" title="Keyframe ${esc(kf.param)}: ${kf.value}"></button>`;
                                })
                                .join('')
                            : ''
                        }
                      </div>
                      ${expanded ? `<div class="fc-ae-track-sub">${layer.effects?.length ? `fx: ${layer.effects.map(esc).join(' · ')}` : 'Âncora · Posição · Escala · Rotação · Opacidade'}</div>` : ''}
                    `;
                  })
                  .join('')}
                <div class="fc-playhead" style="left:${pct}%"><div class="fc-playhead-cap" data-fc-playhead-drag="true"></div></div>
              </div>
            </div>
          </div>
          ${renderInspectorOrStatus(selectedClip, v.fps)}
        </div>
      `;
      return;
    }

    // Premiere Pro Mode
    const vTracksAll = ['V6', 'V5', 'V4', 'V3', 'V2', 'V1'];
    const presentV = new Set(['V2', 'V1']);
    state.sessionCuts.forEach((c) => { if (String(c.track).startsWith('V')) presentV.add(c.track); });
    state.sessionKeyframes.forEach((k) => { if (String(k.track).startsWith('V')) presentV.add(k.track); });
    const vTracks = vTracksAll.filter((t) => presentV.has(t));

    const aTracksAll = ['A1', 'A2', 'A3', 'A4'];
    const presentA = new Set(['A1']);
    state.sessionCuts.forEach((c) => { if (String(c.track).startsWith('A')) presentA.add(c.track); });
    const aTracks = aTracksAll.filter((t) => presentA.has(t));

    const tools = [
      { id: 'select', title: 'Seleção (V)', icon: ICONS.select },
      { id: 'razor', title: 'Navalha — cortar clipe (C)', icon: ICONS.razor },
      { id: 'pen', title: 'Caneta — adicionar keyframe (P)', icon: ICONS.pen },
      { id: 'hand', title: 'Mão — mover zoom (H)', icon: ICONS.hand },
    ];

    panelEl.innerHTML = `
      <div class="fc-pr-panel">
        <div class="fc-nle-seqbar">
          <div class="fc-nle-seqbar-l">
            <span class="fc-nle-seqtab">Sequência 01</span>
            <span class="fc-seq-tc fc-mono">${formatTimecode(state.relativeTime, v.fps)}</span>
            <button type="button" class="fc-nle-minibtn${state.snapEnabled ? ' is-on' : ''}" data-fc-action="toggle-snap" title="Snap magnético (S)">${ICONS.snap}</button>
            <button type="button" class="fc-nle-minibtn${state.linkedSelection ? ' is-on' : ''}" data-fc-action="toggle-link" title="Seleção vinculada">${ICONS.link}</button>
            <button type="button" class="fc-nle-minibtn" data-fc-action="add-marker" title="Adicionar marcador (M)">${ICONS.marker}</button>
          </div>
          <div class="fc-nle-seqbar-r">
            ${state.hasVisitorEdits ? `<button type="button" class="fc-nle-reset" data-fc-action="reset-sandbox">${ICONS.reset}<span>Reset</span></button>` : ''}
            <button type="button" class="fc-nle-zbtn" data-fc-zoom="-0.3">-</button>
            <span class="fc-mono fc-zval">${state.zoom.toFixed(1)}x</span>
            <button type="button" class="fc-nle-zbtn" data-fc-zoom="0.3">+</button>
          </div>
        </div>

        <div class="fc-nle-body fc-has-toolbox">
          <div class="fc-toolbox" role="toolbar" aria-label="Ferramentas da Timeline">
            ${tools
              .map(
                (tl) => `
                  <button type="button" class="fc-tool-btn${state.activeTool === tl.id ? ' is-active' : ''}" data-fc-tool="${tl.id}" title="${esc(tl.title)}">
                    ${tl.icon}
                  </button>
                `
              )
              .join('')}
          </div>

          <div class="fc-trk-headers">
            <div class="fc-trk-ruler-spacer"></div>
            ${vTracks
              .map(
                (t) => `
                  <div class="fc-trk-head is-video">
                    <span class="fc-trk-id">${t}</span>
                    <button type="button" class="fc-trk-ico${state.lockedTracks[t] ? ' is-warn' : ''}" data-fc-lock="${t}" title="Bloquear trilha ${t}">${state.lockedTracks[t] ? ICONS.lock : ICONS.unlock}</button>
                    <button type="button" class="fc-trk-ico${state.hiddenTracks[t] ? ' is-off' : ''}" data-fc-hide="${t}" title="Ocultar trilha ${t}">${state.hiddenTracks[t] ? ICONS.eyeOff : ICONS.eye}</button>
                  </div>
                `
              )
              .join('')}
            <div class="fc-trk-divider"></div>
            ${aTracks
              .map(
                (t) => `
                  <div class="fc-trk-head is-audio">
                    <span class="fc-trk-id is-a">${t}</span>
                    <button type="button" class="fc-ms-btn${state.mutedTracks[t] ? ' is-m' : ''}" data-fc-mute-trk="${t}" title="Mutear trilha ${t}">M</button>
                    <button type="button" class="fc-ms-btn${state.soloTracks[t] ? ' is-s' : ''}" data-fc-solo-trk="${t}" title="Solo trilha ${t}">S</button>
                  </div>
                `
              )
              .join('')}
          </div>

          <div class="fc-nle-scroll nle-scroll" id="fc-timeline-scroll">
            <div class="fc-nle-canvas${state.activeTool === 'razor' ? ' is-razor' : ''}" id="fc-timeline-canvas" style="width:${Math.round(state.zoom * 100)}%">
              <div class="fc-nle-ruler" data-fc-scrub-zone="true">
                ${ticks
                  .map(
                    (t, i) => `
                      <div class="fc-ruler-tick${i === ticks.length - 1 ? ' is-end' : ''}" style="left:${(t / dur) * 100}%">
                        <span>${formatTimecode(t, v.fps).slice(0, 8)}</span>
                      </div>
                    `
                  )
                  .join('')}
                ${state.sessionMarkers
                  .map(
                    (m) => `
                      <button type="button" class="fc-marker-pin" style="left:${Math.max(1, Math.min(99, (m.timeSec / dur) * 100))}%" data-fc-seek="${m.timeSec}" title="${esc(m.label)}${m.note ? ` — ${esc(m.note)}` : ''}">
                        <i></i>
                      </button>
                    `
                  )
                  .join('')}
              </div>

              ${vTracks
                .map((trk) => {
                  const cuts = state.sessionCuts.filter((c) => c.track === trk);
                  const kfs = state.sessionKeyframes.filter((k) => k.track === trk);
                  const hidden = Boolean(state.hiddenTracks[trk]);
                  return `
                    <div class="fc-pr-track-row${hidden ? ' is-hidden' : ''}" data-fc-track="${trk}" data-fc-scrub-zone="true">
                      ${cuts
                        .map((cut) => {
                          const pal = getClipPalette(trk, cut.color, cut.label);
                          const start = Math.max(0, Math.min(dur - 0.15, cut.startSec));
                          const end = Math.max(start + 0.15, Math.min(dur, cut.endSec));
                          const wPct = Math.max(3, ((end - start) / dur) * 100);
                          const lPct = Math.min(100 - wPct, (start / dur) * 100);
                          const sel = state.selectedClipId === cut.id;
                          return `
                            <div class="fc-clip-block${sel ? ' is-selected' : ''}" data-fc-clip-id="${esc(cut.id)}" style="left:${lPct}%;width:${wPct}%;background:${pal.bg};border-color:${sel ? '#fff' : pal.border}">
                              <div class="fc-clip-top" style="background:${pal.top}"></div>
                              <div class="fc-clip-in">
                                <span style="color:${pal.text}">${esc(cut.label)}</span>
                                ${cut.effects?.length ? `<em class="fc-fx-pill">fx</em>` : ''}
                              </div>
                            </div>
                          `;
                        })
                        .join('')}
                      ${kfs
                        .map((kf) => {
                          const kPct = Math.max(1.5, Math.min(98.5, (kf.timeSec / dur) * 100));
                          const near = Math.abs(kf.timeSec - state.relativeTime) < 0.25;
                          return `<button type="button" class="fc-kf-diamond${near ? ' is-near' : ''}" style="left:${kPct}%" data-fc-kf="${kf.timeSec}" data-fc-kf-note="${esc(`${kf.param}: ${kf.value}`)}" title="Keyframe ${esc(kf.param)}: ${kf.value}"></button>`;
                        })
                        .join('')}
                    </div>
                  `;
                })
                .join('')}

              <div class="fc-trk-divider"></div>

              ${aTracks
                .map((trk) => {
                  const cuts = state.sessionCuts.filter((c) => c.track === trk);
                  const anySolo = Object.values(state.soloTracks).some(Boolean);
                  const muted = Boolean(state.mutedTracks[trk]) || (anySolo && !state.soloTracks[trk]);
                  return `
                    <div class="fc-pr-track-row is-audio${muted ? ' is-hidden' : ''}" data-fc-track="${trk}" data-fc-scrub-zone="true">
                      ${cuts
                        .map((cut) => {
                          const pal = getClipPalette(trk, cut.color, cut.label);
                          const start = Math.max(0, Math.min(dur - 0.15, cut.startSec));
                          const end = Math.max(start + 0.15, Math.min(dur, cut.endSec));
                          const wPct = Math.max(3, ((end - start) / dur) * 100);
                          const lPct = Math.min(100 - wPct, (start / dur) * 100);
                          const sel = state.selectedClipId === cut.id;
                          return `
                            <div class="fc-clip-block${sel ? ' is-selected' : ''}" data-fc-clip-id="${esc(cut.id)}" style="left:${lPct}%;width:${wPct}%;background:${pal.bg};border-color:${sel ? '#fff' : pal.border}">
                              <div class="fc-clip-top" style="background:${pal.top}"></div>
                              <div class="fc-clip-in"><span style="color:${pal.text}">${esc(cut.label)}</span></div>
                              <div class="fc-waveform">${waveform.map((a) => `<span style="height:${Math.max(14, Math.round(a * 100))}%"></span>`).join('')}</div>
                            </div>
                          `;
                        })
                        .join('')}
                    </div>
                  `;
                })
                .join('')}

              <div class="fc-playhead" style="left:${pct}%"><div class="fc-playhead-cap" data-fc-playhead-drag="true"></div></div>
            </div>
          </div>
        </div>
        ${renderInspectorOrStatus(selectedClip, v.fps)}
      </div>
    `;
  }

  function renderInspectorOrStatus(clip, fps) {
    if (clip) {
      return `
        <div class="fc-inspector-strip">
          <div class="fc-inspector-info">
            <span class="fc-inspector-ico">${ICONS.sliders}</span>
            <strong>${esc(clip.label)}</strong>
            <span class="fc-mono fc-inspector-span">(${esc(clip.track)} · ${formatTimecode(clip.startSec, fps).slice(0, 5)}–${formatTimecode(clip.endSec, fps).slice(0, 5)})</span>
            ${
              clip.effects?.length
                ? `<div class="fc-inspector-fx">${clip.effects
                    .map((fx) => `<span class="fc-fx-chip"><i>fx</i>${esc(fx)}</span>`)
                    .join('')}</div>`
                : ''
            }
          </div>
          <button type="button" class="fc-inspector-close" data-fc-action="clear-clip">Fechar</button>
        </div>
      `;
    }
    if (state.statusNote) {
      return `
        <div class="fc-status-strip">
          <span>${esc(state.statusNote)}</span>
          <button type="button" class="fc-inspector-close" data-fc-action="clear-status">Fechar</button>
        </div>
      `;
    }
    return '';
  }

  function mountScreenPlayer() {
    stopMediaTimers();
    const v = curVideo();
    const dur = curDuration();
    const screenBox = winEl.querySelector('#fc-screen-media');
    if (!screenBox) return;

    if (v.youtubeId) {
      screenBox.innerHTML = `<div id="fc-yt-host" class="fc-yt-host"></div>`;
      const host = screenBox.querySelector('#fc-yt-host');
      loadYouTubeIframeApi().then(() => {
        if (state.disposed || !host || !window.YT?.Player || curVideo().id !== v.id) return;
        state.ytPlayer = new window.YT.Player(host, {
          videoId: v.youtubeId,
          playerVars: {
            autoplay: state.isPlaying ? 1 : 0,
            controls: 0,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            start: Math.floor(v.excerptStartSec),
            enablejsapi: 1,
          },
          events: {
            onReady: (ev) => {
              if (state.disposed) return;
              if (state.isMuted) ev.target.mute();
              else ev.target.unMute();
              ev.target.seekTo(v.excerptStartSec, true);
              if (state.isPlaying) ev.target.playVideo();
            },
            onStateChange: (ev) => {
              if (ev.data === 0 && !state.disposed) handleExcerptEnded();
            },
            onError: () => {
              if (state.disposed) return;
              screenBox.innerHTML = v.posterUrl
                ? `<img src="${esc(v.posterUrl)}" alt="${esc(v.title)}" referrerpolicy="no-referrer">`
                : `<div class="fc-visual-fallback"><strong>${esc(v.title)}</strong><span>${esc(v.tools)}</span></div>`;
              startImagePlaybackLoop(dur);
            },
          },
        });
        state.ytPollTimer = window.setInterval(() => {
          if (!state.ytPlayer || state.disposed || !state.isPlaying) return;
          try {
            const abs = state.ytPlayer.getCurrentTime();
            const rel = Math.max(0, abs - v.excerptStartSec);
            state.relativeTime = rel;
            updateLiveProgressUi();
            if (abs >= v.excerptEndSec - 0.14) handleExcerptEnded();
          } catch {}
        }, 120);
      });
      return;
    }

    if (!v.isImageOnly && v.videoUrl) {
      screenBox.innerHTML = `<video id="fc-mp4-player" src="${esc(v.videoUrl)}"${v.posterUrl ? ` poster="${esc(v.posterUrl)}"` : ''} preload="metadata" autoplay playsinline ${state.isMuted ? 'muted' : ''}></video>`;
      const vidEl = screenBox.querySelector('#fc-mp4-player');
      let endedOnce = false;
      vidEl.addEventListener('loadedmetadata', () => {
        if (v.excerptStartSec > 0) vidEl.currentTime = v.excerptStartSec;
        if (state.isPlaying) vidEl.play().catch(() => {});
      });
      vidEl.addEventListener('timeupdate', () => {
        const abs = vidEl.currentTime || 0;
        const rel = Math.max(0, abs - v.excerptStartSec);
        state.relativeTime = Math.min(dur, rel);
        updateLiveProgressUi();
        if (abs < v.excerptEndSec - 0.4) endedOnce = false;
        if (abs >= v.excerptEndSec - 0.12 && !endedOnce && state.isPlaying) {
          endedOnce = true;
          handleExcerptEnded();
        }
      });
      vidEl.addEventListener('ended', () => {
        if (!endedOnce && state.isPlaying) {
          endedOnce = true;
          handleExcerptEnded();
        }
      });
      vidEl.addEventListener('error', () => {
        if (v.posterUrl) {
          screenBox.innerHTML = `<img src="${esc(v.posterUrl)}" alt="${esc(v.title)}" referrerpolicy="no-referrer">`;
          startImagePlaybackLoop(dur);
        }
      });
      if (state.isPlaying) {
        vidEl.muted = state.isMuted;
        vidEl.play().catch(() => {
          vidEl.muted = true;
          vidEl.play().catch(() => {});
        });
      }
      return;
    }

    // Image or visual poster fallback: smooth live playback clock
    screenBox.innerHTML = v.posterUrl
      ? `<img src="${esc(v.posterUrl)}" alt="${esc(v.title)}" referrerpolicy="no-referrer">`
      : `<div class="fc-visual-fallback"><strong>${esc(v.title)}</strong><span>${esc(v.tools)}</span></div>`;
    startImagePlaybackLoop(dur);
  }

  function startImagePlaybackLoop(dur) {
    state.fallbackTimer = window.setInterval(() => {
      if (state.disposed || !state.isPlaying) return;
      state.relativeTime += 0.1;
      if (state.relativeTime >= dur) {
        handleExcerptEnded();
      } else {
        updateLiveProgressUi();
      }
    }, 100);
  }

  function renderWindow() {
    const v = curVideo();
    const isAe = v.projectApp === 'aftereffects';
    const dur = curDuration();
    const pct = Math.max(0, Math.min(100, (state.relativeTime / dur) * 100));
    const inPct = state.inPointSec !== null ? (state.inPointSec / dur) * 100 : null;
    const outPct = state.outPointSec !== null ? (state.outPointSec / dur) * 100 : null;

    applyWindowTransform();
    winEl.innerHTML = `
      <div class="fc-macos-bar" id="fc-macos-bar" title="${cfg.allowDrag ? 'Arraste para mover a janela · Somente leitura' : ''}">
        <div class="fc-macos-lights">
          <span class="is-r"></span><span class="is-y"></span><span class="is-g"></span>
          <span class="fc-app-pill ${isAe ? 'is-ae' : 'is-pr'}"><b>${isAe ? 'Ae' : 'Pr'}</b>${isAe ? 'After Effects' : 'Premiere Pro'}</span>
        </div>
        <span class="fc-macos-title">${esc(v.title)}</span>
        <span class="fc-macos-mode">Somente leitura</span>
      </div>

      <div class="fc-monitor-stage" id="fc-monitor-stage">
        <div class="fc-screen-fade" id="fc-screen-media"></div>
        <button type="button" class="fc-play-overlay-btn${state.isPlaying ? ' is-playing' : ''}" data-fc-action="toggle-play" aria-label="${state.isPlaying ? 'Pausar' : 'Reproduzir'}">
          <span>${ICONS.play}</span>
        </button>

        <div class="fc-transport-bar">
          <button type="button" class="fc-tr-btn" data-fc-action="toggle-play" aria-label="Reproduzir ou pausar">${state.isPlaying ? ICONS.pause : ICONS.play}</button>
          <div class="fc-tr-inout">
            <button type="button" class="fc-inout-btn${state.inPointSec !== null ? ' is-on' : ''}" data-fc-action="mark-in" title="Marcar Entrada (I)">{</button>
            <button type="button" class="fc-inout-btn${state.outPointSec !== null ? ' is-on' : ''}" data-fc-action="mark-out" title="Marcar Saída (O)">}</button>
          </div>
          <div class="fc-tr-step">
            <button type="button" class="fc-tr-btn" data-fc-step="-1" title="Voltar 1 quadro (←)">${ICONS.chevL}</button>
            <button type="button" class="fc-tr-btn" data-fc-step="1" title="Avançar 1 quadro (→)">${ICONS.chevR}</button>
          </div>
          <span class="fc-transport-tc fc-mono">${formatTimecode(state.relativeTime, v.fps)}</span>
          <div class="fc-scrub-track" id="fc-scrub-track" title="Clique ou arraste para navegar">
            ${inPct !== null && outPct !== null && outPct > inPct ? `<span class="fc-scrub-range" style="left:${inPct}%;width:${outPct - inPct}%"></span>` : ''}
            <span class="fc-scrub-fill" style="width:${pct}%"></span>
            <span class="fc-scrub-thumb" style="left:${pct}%"></span>
          </div>
          <span class="fc-transport-dur fc-mono">${formatTimecode(dur, v.fps)}</span>
          <button type="button" class="fc-tr-btn${state.isMuted ? '' : ' is-unmuted'}" data-fc-action="toggle-mute" title="Áudio">${state.isMuted ? ICONS.mute : ICONS.vol}</button>
          <div class="fc-vu-meter" title="Medidor de Áudio (L/R)">
            <div><span class="fc-vu-l" style="width:12%"></span></div>
            <div><span class="fc-vu-r" style="width:16%"></span></div>
          </div>
          <button type="button" class="fc-tr-btn" data-fc-action="fullscreen" title="Tela cheia">${ICONS.max}</button>
        </div>
      </div>

      <div id="fc-nle-timeline-host"></div>
    `;

    renderTimelineSubpanel();
    mountScreenPlayer();
  }

  function renderAll() {
    renderLeftPanel();
    renderWindow();
  }

  renderAll();

  /* ============ Delegated Event Handling ============ */

  let scrubDragging = false;
  let timelineScrub = false;
  let panState = null;

  const computeTimelineTime = (clientX) => {
    const canvas = winEl.querySelector('#fc-timeline-canvas');
    if (!canvas) return state.relativeTime;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return ratio * curDuration();
  };

  const onWinClick = (e) => {
    const actEl = e.target.closest('[data-fc-action]');
    if (actEl) {
      const act = actEl.dataset.fcAction;
      if (act === 'toggle-play') togglePlay();
      else if (act === 'toggle-mute') toggleMute();
      else if (act === 'mark-in') {
        state.inPointSec = state.inPointSec !== null ? null : state.relativeTime;
        renderWindow();
      } else if (act === 'mark-out') {
        state.outPointSec = state.outPointSec !== null ? null : state.relativeTime;
        renderWindow();
      } else if (act === 'fullscreen') {
        const stage = winEl.querySelector('#fc-monitor-stage');
        if (stage?.requestFullscreen) stage.requestFullscreen().catch(() => {});
      } else if (act === 'toggle-snap') {
        state.snapEnabled = !state.snapEnabled;
        renderTimelineSubpanel();
      } else if (act === 'toggle-link') {
        state.linkedSelection = !state.linkedSelection;
        renderTimelineSubpanel();
      } else if (act === 'add-marker') {
        state.sessionMarkers.push({
          id: `vis-mk-${Date.now()}`,
          timeSec: Number(state.relativeTime.toFixed(2)),
          label: `Marcador ${state.sessionMarkers.length + 1}`,
          note: 'Marcador local da sessão.',
        });
        state.hasVisitorEdits = true;
        state.statusNote = `Marcador criado em ${formatTimecode(state.relativeTime, curVideo().fps)}`;
        renderTimelineSubpanel();
      } else if (act === 'reset-sandbox') {
        resetSandboxForVideo(curVideo());
        renderTimelineSubpanel();
      } else if (act === 'clear-clip') {
        state.selectedClipId = null;
        renderTimelineSubpanel();
      } else if (act === 'clear-status') {
        state.statusNote = null;
        renderTimelineSubpanel();
      }
      return;
    }

    const stepEl = e.target.closest('[data-fc-step]');
    if (stepEl) {
      const dir = Number(stepEl.dataset.fcStep) || 0;
      seekRelative(state.relativeTime + dir / Math.max(1, curVideo().fps));
      return;
    }

    const toolEl = e.target.closest('[data-fc-tool]');
    if (toolEl) {
      state.activeTool = toolEl.dataset.fcTool || 'select';
      renderTimelineSubpanel();
      return;
    }

    const zoomEl = e.target.closest('[data-fc-zoom]');
    if (zoomEl) {
      state.zoom = Math.max(1, Math.min(3.5, Number((state.zoom + Number(zoomEl.dataset.fcZoom)).toFixed(1))));
      renderTimelineSubpanel();
      return;
    }

    const aeSwEl = e.target.closest('[data-fc-ae-sw]');
    if (aeSwEl) {
      const key = aeSwEl.dataset.fcAeSw;
      state.aeSwitches[key] = !state.aeSwitches[key];
      renderTimelineSubpanel();
      return;
    }

    const aeExpEl = e.target.closest('[data-fc-ae-exp]');
    if (aeExpEl) {
      const id = aeExpEl.dataset.fcAeExp;
      if (state.expandedLayerIds.has(id)) state.expandedLayerIds.delete(id);
      else state.expandedLayerIds.add(id);
      renderTimelineSubpanel();
      return;
    }

    const hideEl = e.target.closest('[data-fc-hide]');
    if (hideEl) {
      const k = hideEl.dataset.fcHide;
      state.hiddenTracks[k] = !state.hiddenTracks[k];
      renderTimelineSubpanel();
      return;
    }

    const lockEl = e.target.closest('[data-fc-lock]');
    if (lockEl) {
      const k = lockEl.dataset.fcLock;
      state.lockedTracks[k] = !state.lockedTracks[k];
      renderTimelineSubpanel();
      return;
    }

    const muteTrkEl = e.target.closest('[data-fc-mute-trk]');
    if (muteTrkEl) {
      const t = muteTrkEl.dataset.fcMuteTrk;
      state.mutedTracks[t] = !state.mutedTracks[t];
      const anySolo = Object.values(state.soloTracks).some(Boolean);
      const effMuted = state.isMuted || Boolean(state.mutedTracks.A1) || (anySolo && !state.soloTracks.A1);
      const mp4El = winEl.querySelector('#fc-mp4-player');
      if (mp4El) mp4El.muted = effMuted;
      renderTimelineSubpanel();
      return;
    }

    const soloTrkEl = e.target.closest('[data-fc-solo-trk]');
    if (soloTrkEl) {
      const t = soloTrkEl.dataset.fcSoloTrk;
      state.soloTracks[t] = !state.soloTracks[t];
      const anySolo = Object.values(state.soloTracks).some(Boolean);
      const effMuted = state.isMuted || Boolean(state.mutedTracks.A1) || (anySolo && !state.soloTracks.A1);
      const mp4El = winEl.querySelector('#fc-mp4-player');
      if (mp4El) mp4El.muted = effMuted;
      renderTimelineSubpanel();
      return;
    }

    const seekEl = e.target.closest('[data-fc-seek]');
    if (seekEl) {
      seekRelative(Number(seekEl.dataset.fcSeek) || 0);
      return;
    }

    const kfEl = e.target.closest('[data-fc-kf]');
    if (kfEl) {
      const t = Number(kfEl.dataset.fcKf) || 0;
      state.statusNote = `Keyframe · ${kfEl.dataset.fcKfNote || ''} (${formatTimecode(t, curVideo().fps)})`;
      seekRelative(t);
      renderTimelineSubpanel();
      return;
    }

    const aeClipSel = e.target.closest('[data-fc-clip-select]');
    if (aeClipSel) {
      state.selectedClipId = aeClipSel.dataset.fcClipSelect;
      renderTimelineSubpanel();
      return;
    }
  };

  const onWinPointerDown = (e) => {
    // 1. Bounded macOS window drag
    const bar = e.target.closest('#fc-macos-bar');
    if (bar && cfg.allowDrag && window.innerWidth >= 1024 && !e.target.closest('button')) {
      e.preventDefault();
      state.isDraggingWin = true;
      const sx = e.clientX;
      const sy = e.clientY;
      const init = { ...state.dragOffset };
      const winRect = winEl.getBoundingClientRect();
      const boundsRect = gridEl.getBoundingClientRect();
      const baseLeft = winRect.left - init.x;
      const baseTop = winRect.top - init.y;

      const onMove = (ev) => {
        const minX = boundsRect.left - baseLeft - 24;
        const maxX = Math.max(minX, boundsRect.right - winRect.width - baseLeft + 24);
        const minY = boundsRect.top - baseTop - 16;
        const maxY = Math.max(minY, boundsRect.bottom - winRect.height - baseTop + 16);
        state.dragOffset.x = Math.max(minX, Math.min(maxX, init.x + (ev.clientX - sx)));
        state.dragOffset.y = Math.max(minY, Math.min(maxY, init.y + (ev.clientY - sy)));
        applyWindowTransform();
      };
      const onUp = () => {
        state.isDraggingWin = false;
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    // 2. Monitor transport scrub
    const scrubTrack = e.target.closest('#fc-scrub-track');
    if (scrubTrack) {
      e.preventDefault();
      scrubDragging = true;
      winEl.querySelector('#fc-monitor-stage')?.classList.add('is-scrubbing');
      const updateScrub = (cx) => {
        const rect = scrubTrack.getBoundingClientRect();
        const r = Math.max(0, Math.min(1, (cx - rect.left) / Math.max(1, rect.width)));
        seekRelative(r * curDuration());
      };
      updateScrub(e.clientX);
      return;
    }

    // 3. Clip click / Razor cut / Select
    const clipEl = e.target.closest('[data-fc-clip-id]');
    if (clipEl) {
      const cid = clipEl.dataset.fcClipId;
      const cut = state.sessionCuts.find((c) => c.id === cid);
      if (!cut) return;
      if (state.activeTool === 'razor') {
        const cutTime = computeTimelineTime(e.clientX);
        if (cutTime > cut.startSec + 0.25 && cutTime < cut.endSec - 0.25) {
          const ts = Date.now();
          const idx = state.sessionCuts.findIndex((c) => c.id === cid);
          state.sessionCuts.splice(
            idx,
            1,
            { ...cut, id: `${cut.id}-L-${ts}`, endSec: Number(cutTime.toFixed(2)) },
            { ...cut, id: `${cut.id}-R-${ts}`, startSec: Number(cutTime.toFixed(2)) }
          );
          state.hasVisitorEdits = true;
          state.statusNote = `Corte em "${cut.label}" (${formatTimecode(cutTime, curVideo().fps)})`;
          renderTimelineSubpanel();
        }
        return;
      }
      state.selectedClipId = cid;
      seekRelative(computeTimelineTime(e.clientX));
      renderTimelineSubpanel();
      return;
    }

    // 4. Pen tool: drop keyframe on click
    const trkRow = e.target.closest('[data-fc-track]');
    if (trkRow && state.activeTool === 'pen') {
      const trk = trkRow.dataset.fcTrack;
      if (trk.startsWith('V')) {
        const t = Number(computeTimelineTime(e.clientX).toFixed(2));
        state.sessionKeyframes.push({
          id: `vis-kf-${Date.now()}`,
          timeSec: t,
          track: trk,
          param: 'Escala',
          value: 105,
        });
        state.hasVisitorEdits = true;
        state.statusNote = `Keyframe adicionado em ${trk} (${formatTimecode(t, curVideo().fps)})`;
        renderTimelineSubpanel();
        return;
      }
    }

    // 5. Hand tool or playhead/ruler scrub
    const scrollBox = winEl.querySelector('#fc-timeline-scroll');
    if (state.activeTool === 'hand' && scrollBox && e.target.closest('#fc-timeline-canvas')) {
      panState = { sx: e.clientX, sl: scrollBox.scrollLeft };
      return;
    }

    if (e.target.closest('[data-fc-playhead-drag], [data-fc-scrub-zone]')) {
      timelineScrub = true;
      seekRelative(computeTimelineTime(e.clientX));
    }
  };

  const onWindowMove = (e) => {
    if (scrubDragging) {
      const track = winEl.querySelector('#fc-scrub-track');
      if (track) {
        const rect = track.getBoundingClientRect();
        const r = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
        seekRelative(r * curDuration());
      }
    } else if (timelineScrub) {
      seekRelative(computeTimelineTime(e.clientX));
    } else if (panState) {
      const sb = winEl.querySelector('#fc-timeline-scroll');
      if (sb) sb.scrollLeft = panState.sl - (e.clientX - panState.sx);
    }
  };

  const onWindowUp = () => {
    scrubDragging = false;
    timelineScrub = false;
    panState = null;
    winEl.querySelector('#fc-monitor-stage')?.classList.remove('is-scrubbing');
  };

  const onKeyDown = (e) => {
    const tag = e.target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) {
      return;
    }
    const k = e.key.toLowerCase();
    if (k === 'v') { state.activeTool = 'select'; renderTimelineSubpanel(); }
    else if (k === 'c') { state.activeTool = 'razor'; renderTimelineSubpanel(); }
    else if (k === 'p') { state.activeTool = 'pen'; renderTimelineSubpanel(); }
    else if (k === 'h') { state.activeTool = 'hand'; renderTimelineSubpanel(); }
    else if (k === 's') { state.snapEnabled = !state.snapEnabled; renderTimelineSubpanel(); }
    else if (k === 'm') {
      state.sessionMarkers.push({
        id: `vis-mk-${Date.now()}`,
        timeSec: Number(state.relativeTime.toFixed(2)),
        label: `Marcador ${state.sessionMarkers.length + 1}`,
        note: 'Marcador local da sessão.',
      });
      state.hasVisitorEdits = true;
      state.statusNote = `Marcador criado em ${formatTimecode(state.relativeTime, curVideo().fps)}`;
      renderTimelineSubpanel();
    }
  };

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const onPerspMove = (e) => {
    if (
      state.disposed ||
      window.innerWidth <= 1080 ||
      prefersReducedMotion?.matches ||
      state.isDraggingWin ||
      scrubDragging ||
      timelineScrub ||
      !perspEl
    ) {
      return;
    }
    const rect = perspEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
    const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
    state.tilt.rx = REST_TILT.rx - ny * 2.8;
    state.tilt.ry = REST_TILT.ry + nx * 4.2;
    winEl.classList.add('is-tilting');
    applyWindowTransform();
  };

  const onPerspLeave = () => {
    winEl.classList.remove('is-tilting');
    state.tilt = { ...REST_TILT };
    applyWindowTransform();
  };

  winEl.addEventListener('click', onWinClick);
  winEl.addEventListener('pointerdown', onWinPointerDown);
  perspEl?.addEventListener('pointermove', onPerspMove);
  perspEl?.addEventListener('pointerleave', onPerspLeave);
  window.addEventListener('pointermove', onWindowMove);
  window.addEventListener('pointerup', onWindowUp);
  window.addEventListener('keydown', onKeyDown);

  return () => {
    state.disposed = true;
    if (state.fadeTimer) window.clearTimeout(state.fadeTimer);
    stopMediaTimers();
    winEl.removeEventListener('click', onWinClick);
    winEl.removeEventListener('pointerdown', onWinPointerDown);
    perspEl?.removeEventListener('pointermove', onPerspMove);
    perspEl?.removeEventListener('pointerleave', onPerspLeave);
    window.removeEventListener('pointermove', onWindowMove);
    window.removeEventListener('pointerup', onWindowUp);
    window.removeEventListener('keydown', onKeyDown);
  };
}
