import { escapeHtml } from './firebase.js';
import { CONTENT_DEFAULTS, slugifyProject } from './content-defaults.js';
import {
  formatMmSs,
  parseMmSs,
  resolveVideoMedia,
  generateAutoTimeline,
  parseEditingProjectFile,
  downloadAfterEffectsExporterScript,
} from './timeline-showcase.js';

const TRACK_OPTIONS = ['V6', 'V5', 'V4', 'V3', 'V2', 'V1', 'A1', 'A2', 'A3', 'A4'];
const COLOR_OPTIONS = [
  { value: 'blue', label: 'Azul (V1 / Vídeo)' },
  { value: 'amber', label: 'Âmbar (V2 / Texto / FX)' },
  { value: 'violet', label: 'Violeta (Destaque / Motion)' },
  { value: 'emerald', label: 'Verde (Áudio / SFX)' },
];
const KF_PARAM_OPTIONS = ['Escala', 'Opacidade', 'Posição', 'Rotação', 'Velocidade', 'Exposição', 'Desfoque', 'Brilho'];
const ROTATION_MODES = [
  { value: 'manual', label: 'Sequencial (ordem da lista)' },
  { value: 'alternated_category', label: 'Alternar categorias automaticamente' },
  { value: 'random', label: 'Aleatório' },
];

function sanitizeTimelineItem(v, idx) {
  const start = Math.max(0, Number(v?.excerptStartSec) || 0);
  const end = Math.max(start + 2, Number(v?.excerptEndSec) || start + 12);
  const title = String(v?.title || `Vídeo Timeline ${idx + 1}`).trim().slice(0, 90);
  const slug = slugifyProject(v?.slug || title, `timeline-${idx + 1}`);
  const media = resolveVideoMedia(v?.videoUrl || '', v?.sourceType);
  const fadeMs = Math.max(100, Math.min(3000, Math.round(Number(v?.fadeDurationMs) || 600)));

  const cuts = (Array.isArray(v?.timelineCuts) ? v.timelineCuts : [])
    .slice(0, 40)
    .map((c, ci) => ({
      id: String(c?.id || `cut-${idx}-${ci}`).slice(0, 48),
      track: TRACK_OPTIONS.includes(c?.track) ? c.track : 'V1',
      label: String(c?.label || `Corte ${ci + 1}`).trim().slice(0, 60),
      startSec: Number(Math.max(0, Number(c?.startSec) || 0).toFixed(2)),
      endSec: Number(Math.max(0.2, Number(c?.endSec) || 2).toFixed(2)),
      color: ['blue', 'amber', 'violet', 'emerald'].includes(c?.color) ? c.color : 'blue',
      effects: Array.isArray(c?.effects)
        ? c.effects.map((e) => String(e || '').trim().slice(0, 48)).filter(Boolean).slice(0, 10)
        : [],
    }));

  const markers = (Array.isArray(v?.timelineMarkers) ? v.timelineMarkers : [])
    .slice(0, 20)
    .map((m, mi) => ({
      id: String(m?.id || `mk-${idx}-${mi}`).slice(0, 48),
      timeSec: Number(Math.max(0, Number(m?.timeSec) || 0).toFixed(2)),
      label: String(m?.label || `Marcador ${mi + 1}`).trim().slice(0, 60),
      note: String(m?.note || '').trim().slice(0, 160),
    }));

  const keyframes = (Array.isArray(v?.timelineKeyframes) ? v.timelineKeyframes : [])
    .slice(0, 32)
    .map((k, ki) => ({
      id: String(k?.id || `kf-${idx}-${ki}`).slice(0, 48),
      timeSec: Number(Math.max(0, Number(k?.timeSec) || 0).toFixed(2)),
      track: ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'].includes(k?.track) ? k.track : 'V1',
      param: String(k?.param || 'Escala').trim().slice(0, 30),
      value: Math.round(Number(k?.value) || 100),
    }));

  return {
    id: String(v?.id || `tl-${idx + 1}`).trim().slice(0, 48),
    slug,
    title,
    description: String(v?.description || '').trim().slice(0, 320),
    client: String(v?.client || 'Portfólio hi_kaleb').trim().slice(0, 80),
    resolution: String(v?.resolution || '3840 × 2160').trim().slice(0, 40),
    fps: Math.max(12, Math.min(240, Math.round(Number(v?.fps) || 24))),
    tools: String(v?.tools || 'Premiere Pro, After Effects').trim().slice(0, 120),
    projectApp: v?.projectApp === 'aftereffects' ? 'aftereffects' : 'premiere',
    sourceType: media.youtubeId ? 'youtube' : 'mp4',
    videoUrl: String(v?.videoUrl || '').trim().slice(0, 400),
    posterUrl: String(v?.posterUrl || '').trim().slice(0, 400),
    excerptStartSec: Number(start.toFixed(2)),
    excerptEndSec: Number(end.toFixed(2)),
    category: String(v?.category || 'Motion Design').trim().slice(0, 60),
    order: idx,
    active: v?.active !== false,
    showInHero: v?.showInHero !== false,
    fadeDurationMs: fadeMs,
    timelineCuts: cuts,
    timelineMarkers: markers,
    timelineKeyframes: keyframes,
  };
}

export function collectTimelinePayloadFromState(timelineState) {
  const tl = timelineState || {};
  const fadeMs = Math.max(100, Math.min(3000, Math.round(Number(tl.fadeDurationMs) || 600)));
  const mode = ROTATION_MODES.some((m) => m.value === tl.rotationMode) ? tl.rotationMode : 'manual';
  const rawItems = Array.isArray(tl.items) ? tl.items : [];

  return {
    heroTitle: String(tl.heroTitle || CONTENT_DEFAULTS.timeline.heroTitle).trim().slice(0, 120),
    heroSubtitle: String(tl.heroSubtitle || '').trim().slice(0, 320),
    autoRotate: tl.autoRotate !== false,
    rotationMode: mode,
    avoidConsecutiveCategory: Boolean(tl.avoidConsecutiveCategory),
    fadeDurationMs: fadeMs,
    allowDrag: tl.allowDrag !== false,
    items: rawItems.slice(0, 40).map((item, idx) => sanitizeTimelineItem(item, idx)),
  };
}

export function createTimelineAdminController({
  mountEl,
  getContentState,
  onDirty,
  uploadFile,
  showFeedback,
  getFeedbackEl,
}) {
  let selectedId = null;
  let activeSubtab = 'video';
  let searchQuery = '';
  let importBanner = null;
  let trimmerLoopTimer = null;

  const ensureTimelineState = () => {
    const root = getContentState();
    if (!root.timeline || typeof root.timeline !== 'object') {
      root.timeline = JSON.parse(JSON.stringify(CONTENT_DEFAULTS.timeline));
    }
    if (!Array.isArray(root.timeline.items)) {
      root.timeline.items = [];
    }
    return root.timeline;
  };

  const stopTrimmerLoop = () => {
    if (trimmerLoopTimer) {
      window.clearInterval(trimmerLoopTimer);
      trimmerLoopTimer = null;
    }
  };

  const getSelectedItem = () => {
    const tl = ensureTimelineState();
    if (!tl.items.length) {
      selectedId = null;
      return null;
    }
    let found = tl.items.find((it) => it.id === selectedId);
    if (!found) {
      found = tl.items[0];
      selectedId = found.id;
    }
    return found;
  };

  const markDirty = () => {
    if (typeof onDirty === 'function') onDirty();
  };

  const render = () => {
    if (!mountEl) return;
    stopTrimmerLoop();

    const tl = ensureTimelineState();
    const cur = getSelectedItem();
    const q = searchQuery.trim().toLowerCase();
    const filtered = tl.items
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => {
        if (!q) return true;
        return `${item.title || ''} ${item.client || ''} ${item.category || ''} ${item.tools || ''}`.toLowerCase().includes(q);
      });

    const curMedia = cur ? resolveVideoMedia(cur.videoUrl || '', cur.sourceType) : null;
    const curDur = cur ? Math.max(2, (Number(cur.excerptEndSec) || 12) - (Number(cur.excerptStartSec) || 0)) : 12;

    mountEl.innerHTML = `
      <div class="adm-form-group">
        <div class="adm-row-between">
          <div>
            <h3>Configurações Gerais da Timeline na Home</h3>
            <p class="adm-subnote">Controla os textos do painel esquerdo Liquid Glass, rotação automática, fade e janela móvel do editor.</p>
          </div>
          <div class="adm-seed-actions">
            <button type="button" class="adm-ghost-btn" id="adm-tl-import-projects">Importar dos Vídeos Publicados</button>
            <button type="button" class="adm-ghost-btn" id="adm-tl-restore-demos">Restaurar Showreel Padrão</button>
            <button type="button" class="adm-ghost-btn" id="adm-tl-download-jsx">Script .jsx (AE)</button>
            <button type="button" class="adm-btn-red adm-btn-sm" id="adm-tl-add-btn">+ Novo Vídeo na Timeline</button>
          </div>
        </div>

        <div class="adm-grid-2">
          <div class="adm-field">
            <label for="tl-hero-title">Título principal (Painel Showreel)</label>
            <input id="tl-hero-title" type="text" maxlength="120" value="${escapeHtml(tl.heroTitle || '')}">
          </div>
          <div class="adm-field">
            <label for="tl-rotation-mode">Ordem de rotação automática</label>
            <select id="tl-rotation-mode">
              ${ROTATION_MODES.map((m) => `<option value="${m.value}"${tl.rotationMode === m.value ? ' selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="adm-field">
          <label for="tl-hero-subtitle">Subtítulo do painel</label>
          <input id="tl-hero-subtitle" type="text" maxlength="320" value="${escapeHtml(tl.heroSubtitle || '')}">
        </div>

        <div class="adm-grid-4 adm-tl-toggles-row">
          <label class="adm-tl-check">
            <input type="checkbox" id="tl-auto-rotate" ${tl.autoRotate !== false ? 'checked' : ''}>
            <span>Trocar vídeo automaticamente ao fim do trecho</span>
          </label>
          <label class="adm-tl-check">
            <input type="checkbox" id="tl-avoid-cat" ${tl.avoidConsecutiveCategory ? 'checked' : ''}>
            <span>Evitar repetir a mesma categoria seguida</span>
          </label>
          <label class="adm-tl-check">
            <input type="checkbox" id="tl-allow-drag" ${tl.allowDrag !== false ? 'checked' : ''}>
            <span>Permitir arrastar a janela flutuante no desktop</span>
          </label>
          <div class="adm-field">
            <label for="tl-fade-ms">Duração do fade (ms)</label>
            <input id="tl-fade-ms" type="number" min="100" max="3000" step="50" value="${Math.max(100, Math.min(3000, Number(tl.fadeDurationMs) || 600))}">
          </div>
        </div>
      </div>

      <div class="adm-tl-layout">
        <aside class="adm-tl-sidebar">
          <div class="adm-vid-search">
            <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
            <input type="search" id="adm-tl-search" value="${escapeHtml(searchQuery)}" placeholder="Buscar na Timeline...">
          </div>

          <div class="adm-tl-list" id="adm-tl-list">
            ${
              filtered.length
                ? filtered
                    .map(({ item, idx }) => {
                      const active = cur && cur.id === item.id;
                      const isAe = item.projectApp === 'aftereffects';
                      const m = resolveVideoMedia(item.videoUrl || '', item.sourceType);
                      const hasUrl = Boolean(String(item.videoUrl || '').trim());
                      const cutsLen = Array.isArray(item.timelineCuts) ? item.timelineCuts.length : 0;
                      return `
                        <div class="adm-tl-item${active ? ' is-selected' : ''}${item.active === false ? ' is-hidden-item' : ''}" data-tl-select="${escapeHtml(item.id)}">
                          <div class="adm-tl-item-top">
                            <span class="adm-tl-badge ${isAe ? 'is-ae' : 'is-pr'}">${isAe ? 'Ae' : 'Pr'}</span>
                            <div class="adm-tl-item-text">
                              <strong>#${idx + 1} · ${escapeHtml(item.title || 'Sem título')}</strong>
                              <span>${m.youtubeId ? 'YouTube' : 'MP4'} · ${formatMmSs(item.excerptStartSec)}–${formatMmSs(item.excerptEndSec)} · ${cutsLen} cortes</span>
                            </div>
                          </div>
                          <div class="adm-tl-item-actions">
                            <button type="button" class="adm-order-btn" data-tl-toggle="${idx}" title="${item.active === false ? 'Ativar na Timeline' : 'Ocultar da Timeline'}">${item.active === false ? 'Oculto' : 'Ativo'}</button>
                            <button type="button" class="adm-order-btn" data-tl-move="${idx}:-1" ${idx === 0 ? 'disabled' : ''} title="Subir">↑</button>
                            <button type="button" class="adm-order-btn" data-tl-move="${idx}:1" ${idx === tl.items.length - 1 ? 'disabled' : ''} title="Descer">↓</button>
                            <button type="button" class="adm-item-del" data-tl-del="${idx}" title="Remover">×</button>
                          </div>
                          ${!hasUrl ? '<span class="adm-tl-warn">Sem URL de vídeo configurada</span>' : ''}
                        </div>
                      `;
                    })
                    .join('')
                : `<div class="adm-vid-empty"><strong>Lista vazia</strong><p>Clique em "+ Novo Vídeo na Timeline" ou importe dos vídeos publicados.</p></div>`
            }
          </div>
        </aside>

        <section class="adm-tl-editor">
          ${
            cur
              ? `
                <div class="adm-tl-subtabs" role="tablist">
                  <button type="button" class="adm-tl-subtab${activeSubtab === 'video' ? ' is-active' : ''}" data-tl-subtab="video">1. Vídeo &amp; Trecho</button>
                  <button type="button" class="adm-tl-subtab${activeSubtab === 'timeline' ? ' is-active' : ''}" data-tl-subtab="timeline">2. Cortes, Marcadores &amp; FX</button>
                  <button type="button" class="adm-tl-subtab${activeSubtab === 'details' ? ' is-active' : ''}" data-tl-subtab="details">3. Ficha Técnica &amp; Detalhes</button>
                </div>

                ${
                  activeSubtab === 'video'
                    ? `
                      <div class="adm-tl-pane">
                        <div class="adm-grid-2">
                          <div class="adm-field">
                            <label>Programa exibido na interface NLE</label>
                            <select data-tl-field="projectApp">
                              <option value="premiere"${cur.projectApp !== 'aftereffects' ? ' selected' : ''}>Premiere Pro (Pr · V1–V6 / A1–A4)</option>
                              <option value="aftereffects"${cur.projectApp === 'aftereffects' ? ' selected' : ''}>After Effects (Ae · Camadas &amp; Composição)</option>
                            </select>
                          </div>
                          <div class="adm-field">
                            <label>Slug para abrir no Watch ("Assistir projeto")</label>
                            <input type="text" data-tl-field="slug" maxlength="64" value="${escapeHtml(cur.slug || '')}" placeholder="projeto-01">
                          </div>
                        </div>

                        <div class="adm-grid-2">
                          <div class="adm-field">
                            <label>Vídeo (Link MP4, YouTube ou Upload direto)</label>
                            <div class="adm-upload-row">
                              <input type="text" id="tl-cur-video-url" data-tl-field="videoUrl" maxlength="400" value="${escapeHtml(cur.videoUrl || '')}" placeholder="https://youtu.be/... ou /media/prompt.mp4">
                              <label class="adm-ghost-btn adm-upload-btn">Enviar<input type="file" accept=".mp4,.webm,.mov" data-tl-upload="videoUrl" hidden></label>
                            </div>
                          </div>
                          <div class="adm-field">
                            <label>Poster / Capa (Opcional · Link ou Upload)</label>
                            <div class="adm-upload-row">
                              <input type="text" id="tl-cur-poster-url" data-tl-field="posterUrl" maxlength="400" value="${escapeHtml(cur.posterUrl || '')}" placeholder="/assets/timeline/... ou /uploads/...">
                              <label class="adm-ghost-btn adm-upload-btn">Enviar<input type="file" accept=".png,.jpg,.jpeg,.webp" data-tl-upload="posterUrl" hidden></label>
                            </div>
                          </div>
                        </div>

                        <div class="adm-tl-trimmer">
                          <div class="adm-tl-trimmer-head">
                            <strong>Recorte do Trecho no Showreel (${formatMmSs(curDur)} de loop)</strong>
                            ${
                              !curMedia.youtubeId && curMedia.normalizedUrl
                                ? `<button type="button" class="adm-ghost-btn" id="adm-tl-preview-loop">Pré-visualizar trecho</button>`
                                : ''
                            }
                          </div>
                          <div class="adm-tl-trimmer-player">
                            ${
                              curMedia.youtubeId
                                ? `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(curMedia.youtubeId)}?start=${Math.floor(cur.excerptStartSec)}&rel=0" title="${escapeHtml(cur.title)}" allowfullscreen></iframe>`
                                : !curMedia.isImageOnly && curMedia.normalizedUrl
                                  ? `<video id="adm-tl-trim-video" src="${escapeHtml(curMedia.normalizedUrl)}" controls playsinline preload="metadata"${cur.posterUrl ? ` poster="${escapeHtml(cur.posterUrl)}"` : ''}></video>`
                                  : `<div class="adm-tl-trimmer-empty">Adicione um link MP4/YouTube ou envie um arquivo de vídeo acima para recortar o trecho.</div>`
                            }
                          </div>
                          <div class="adm-grid-2">
                            <div class="adm-field">
                              <label>Início do trecho (mm:ss ou segundos)</label>
                              <div class="adm-upload-row">
                                <input type="text" id="tl-trim-start" value="${formatMmSs(cur.excerptStartSec)}">
                                <button type="button" class="adm-ghost-btn" data-tl-capture="start">Usar tempo atual</button>
                              </div>
                            </div>
                            <div class="adm-field">
                              <label>Fim do trecho (mm:ss ou segundos)</label>
                              <div class="adm-upload-row">
                                <input type="text" id="tl-trim-end" value="${formatMmSs(cur.excerptEndSec)}">
                                <button type="button" class="adm-ghost-btn" data-tl-capture="end">Usar tempo atual</button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    `
                    : activeSubtab === 'timeline'
                      ? `
                        <div class="adm-tl-pane">
                          <div class="adm-tl-importer">
                            <div>
                              <strong>Importar Timeline Real (.prproj, .aep, .aepx ou .json)</strong>
                              <p class="adm-subnote">Extrai automaticamente clipes, camadas, efeitos/plugins, marcadores e keyframes do Premiere Pro ou After Effects.</p>
                            </div>
                            <div class="adm-seed-actions">
                              <label class="adm-btn-red adm-btn-sm adm-upload-btn">
                                Importar arquivo
                                <input type="file" id="adm-tl-import-file" accept=".prproj,.aep,.aepx,.json" hidden>
                              </label>
                              <button type="button" class="adm-ghost-btn" id="adm-tl-auto-gen">Gerar Timeline Auto</button>
                            </div>
                          </div>
                          ${importBanner ? `<p class="adm-feedback ${importBanner.isError ? 'is-error' : 'is-success'}">${escapeHtml(importBanner.text)}</p>` : ''}

                          <div class="adm-tl-subblock">
                            <div class="adm-row-between">
                              <h4>Cortes / Camadas (${(cur.timelineCuts || []).length})</h4>
                              <button type="button" class="adm-ghost-btn" id="adm-tl-add-cut">+ Adicionar corte</button>
                            </div>
                            <div class="adm-tl-rows">
                              ${(cur.timelineCuts || [])
                                .map(
                                  (c, ci) => `
                                    <div class="adm-tl-row-card" data-tl-cut-idx="${ci}">
                                      <select data-tl-cut-field="track">${TRACK_OPTIONS.map((t) => `<option value="${t}"${c.track === t ? ' selected' : ''}>${t}</option>`).join('')}</select>
                                      <input type="text" data-tl-cut-field="label" maxlength="60" value="${escapeHtml(c.label || '')}" placeholder="Nome do clipe/camada">
                                      <input type="number" data-tl-cut-field="startSec" min="0" step="0.1" value="${Number(c.startSec) || 0}" title="Início (s)">
                                      <input type="number" data-tl-cut-field="endSec" min="0.2" step="0.1" value="${Number(c.endSec) || 2}" title="Fim (s)">
                                      <select data-tl-cut-field="color">${COLOR_OPTIONS.map((co) => `<option value="${co.value}"${c.color === co.value ? ' selected' : ''}>${co.label}</option>`).join('')}</select>
                                      <input type="text" data-tl-cut-field="effects" value="${escapeHtml((c.effects || []).join(', '))}" placeholder="Efeitos separados por vírgula">
                                      <button type="button" class="adm-item-del" data-tl-del-cut="${ci}" aria-label="Remover corte">×</button>
                                    </div>
                                  `
                                )
                                .join('')}
                            </div>
                          </div>

                          <div class="adm-tl-subblock">
                            <div class="adm-row-between">
                              <h4>Marcadores (${(cur.timelineMarkers || []).length})</h4>
                              <button type="button" class="adm-ghost-btn" id="adm-tl-add-marker">+ Adicionar marcador</button>
                            </div>
                            <div class="adm-tl-rows">
                              ${(cur.timelineMarkers || [])
                                .map(
                                  (m, mi) => `
                                    <div class="adm-tl-row-card is-3col" data-tl-mk-idx="${mi}">
                                      <input type="number" data-tl-mk-field="timeSec" min="0" step="0.1" value="${Number(m.timeSec) || 0}" title="Tempo (s)">
                                      <input type="text" data-tl-mk-field="label" maxlength="60" value="${escapeHtml(m.label || '')}" placeholder="Rótulo">
                                      <input type="text" data-tl-mk-field="note" maxlength="160" value="${escapeHtml(m.note || '')}" placeholder="Nota técnica">
                                      <button type="button" class="adm-item-del" data-tl-del-mk="${mi}" aria-label="Remover marcador">×</button>
                                    </div>
                                  `
                                )
                                .join('')}
                            </div>
                          </div>

                          <div class="adm-tl-subblock">
                            <div class="adm-row-between">
                              <h4>Keyframes (${(cur.timelineKeyframes || []).length})</h4>
                              <button type="button" class="adm-ghost-btn" id="adm-tl-add-kf">+ Adicionar keyframe</button>
                            </div>
                            <div class="adm-tl-rows">
                              ${(cur.timelineKeyframes || [])
                                .map(
                                  (k, ki) => `
                                    <div class="adm-tl-row-card is-4col" data-tl-kf-idx="${ki}">
                                      <input type="number" data-tl-kf-field="timeSec" min="0" step="0.1" value="${Number(k.timeSec) || 0}" title="Tempo (s)">
                                      <select data-tl-kf-field="track">${['V1', 'V2', 'V3', 'V4', 'V5', 'V6'].map((t) => `<option value="${t}"${k.track === t ? ' selected' : ''}>${t}</option>`).join('')}</select>
                                      <select data-tl-kf-field="param">${KF_PARAM_OPTIONS.map((p) => `<option value="${p}"${k.param === p ? ' selected' : ''}>${p}</option>`).join('')}</select>
                                      <input type="number" data-tl-kf-field="value" value="${Math.round(Number(k.value) || 100)}" title="Valor">
                                      <button type="button" class="adm-item-del" data-tl-del-kf="${ki}" aria-label="Remover keyframe">×</button>
                                    </div>
                                  `
                                )
                                .join('')}
                            </div>
                          </div>
                        </div>
                      `
                      : `
                        <div class="adm-tl-pane">
                          <div class="adm-grid-2">
                            <div class="adm-field">
                              <label>Título do vídeo na Timeline</label>
                              <input type="text" data-tl-field="title" maxlength="90" value="${escapeHtml(cur.title || '')}">
                            </div>
                            <div class="adm-field">
                              <label>Cliente / Marca</label>
                              <input type="text" data-tl-field="client" maxlength="80" value="${escapeHtml(cur.client || '')}">
                            </div>
                            <div class="adm-field">
                              <label>Resolução (ex: 3840 × 2160)</label>
                              <input type="text" data-tl-field="resolution" maxlength="40" value="${escapeHtml(cur.resolution || '')}">
                            </div>
                            <div class="adm-field">
                              <label>FPS</label>
                              <input type="number" data-tl-field="fps" min="12" max="240" value="${Math.round(Number(cur.fps) || 24)}">
                            </div>
                            <div class="adm-field">
                              <label>Ferramentas / Softwares</label>
                              <input type="text" data-tl-field="tools" maxlength="120" value="${escapeHtml(cur.tools || '')}">
                            </div>
                            <div class="adm-field">
                              <label>Categoria</label>
                              <input type="text" data-tl-field="category" maxlength="60" value="${escapeHtml(cur.category || '')}">
                            </div>
                          </div>
                          <div class="adm-field">
                            <label>Descrição técnica na Ficha</label>
                            <textarea data-tl-field="description" maxlength="320">${escapeHtml(cur.description || '')}</textarea>
                          </div>
                          <div class="adm-grid-2">
                            <label class="adm-tl-check">
                              <input type="checkbox" data-tl-bool="active" ${cur.active !== false ? 'checked' : ''}>
                              <span>Ativo na Timeline pública</span>
                            </label>
                            <label class="adm-tl-check">
                              <input type="checkbox" data-tl-bool="showInHero" ${cur.showInHero !== false ? 'checked' : ''}>
                              <span>Exibir nos atalhos de sequência (1–4)</span>
                            </label>
                          </div>
                        </div>
                      `
                }
              `
              : `<div class="adm-vid-empty"><strong>Selecione ou crie um vídeo à esquerda</strong></div>`
          }
        </section>
      </div>
    `;
  };

  /* ============ Delegated Event Listeners ============ */
  mountEl?.addEventListener('input', (e) => {
    const tl = ensureTimelineState();
    const cur = getSelectedItem();
    const t = e.target;

    if (t.id === 'adm-tl-search') {
      searchQuery = t.value || '';
      render();
      const restored = document.getElementById('adm-tl-search');
      if (restored) {
        restored.focus();
        restored.setSelectionRange(restored.value.length, restored.value.length);
      }
      return;
    }

    if (t.id === 'tl-hero-title') { tl.heroTitle = t.value; markDirty(); return; }
    if (t.id === 'tl-hero-subtitle') { tl.heroSubtitle = t.value; markDirty(); return; }
    if (t.id === 'tl-fade-ms') { tl.fadeDurationMs = Math.max(100, Math.min(3000, Math.round(Number(t.value) || 600))); markDirty(); return; }

    if (!cur) return;

    if (t.id === 'tl-trim-start') {
      cur.excerptStartSec = parseMmSs(t.value, cur.excerptStartSec || 0);
      if (cur.excerptEndSec <= cur.excerptStartSec + 1) cur.excerptEndSec = cur.excerptStartSec + 4;
      markDirty();
      return;
    }
    if (t.id === 'tl-trim-end') {
      cur.excerptEndSec = Math.max((cur.excerptStartSec || 0) + 2, parseMmSs(t.value, cur.excerptEndSec || 12));
      markDirty();
      return;
    }

    if (t.dataset.tlField) {
      const f = t.dataset.tlField;
      cur[f] = f === 'fps' ? Math.max(12, Math.min(240, Math.round(Number(t.value) || 24))) : t.value;
      if (f === 'videoUrl') {
        const m = resolveVideoMedia(t.value);
        cur.sourceType = m.youtubeId ? 'youtube' : 'mp4';
      }
      markDirty();
      return;
    }

    const cutRow = t.closest('[data-tl-cut-idx]');
    if (cutRow && t.dataset.tlCutField) {
      const cut = cur.timelineCuts?.[Number(cutRow.dataset.tlCutIdx)];
      if (!cut) return;
      const cf = t.dataset.tlCutField;
      if (cf === 'effects') cut.effects = t.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 10);
      else if (cf === 'startSec' || cf === 'endSec') cut[cf] = Number(t.value) || 0;
      else cut[cf] = t.value;
      markDirty();
      return;
    }

    const mkRow = t.closest('[data-tl-mk-idx]');
    if (mkRow && t.dataset.tlMkField) {
      const mk = cur.timelineMarkers?.[Number(mkRow.dataset.tlMkIdx)];
      if (!mk) return;
      const mf = t.dataset.tlMkField;
      mk[mf] = mf === 'timeSec' ? Number(t.value) || 0 : t.value;
      markDirty();
      return;
    }

    const kfRow = t.closest('[data-tl-kf-idx]');
    if (kfRow && t.dataset.tlKfField) {
      const kf = cur.timelineKeyframes?.[Number(kfRow.dataset.tlKfIdx)];
      if (!kf) return;
      const kff = t.dataset.tlKfField;
      kf[kff] = kff === 'timeSec' ? Number(t.value) || 0 : kff === 'value' ? Math.round(Number(t.value) || 100) : t.value;
      markDirty();
    }
  });

  mountEl?.addEventListener('change', async (e) => {
    const tl = ensureTimelineState();
    const cur = getSelectedItem();
    const t = e.target;

    if (t.id === 'tl-rotation-mode') { tl.rotationMode = t.value; markDirty(); return; }
    if (t.id === 'tl-auto-rotate') { tl.autoRotate = Boolean(t.checked); markDirty(); return; }
    if (t.id === 'tl-avoid-cat') { tl.avoidConsecutiveCategory = Boolean(t.checked); markDirty(); return; }
    if (t.id === 'tl-allow-drag') { tl.allowDrag = Boolean(t.checked); markDirty(); return; }

    if (t.dataset.tlBool && cur) {
      cur[t.dataset.tlBool] = Boolean(t.checked);
      markDirty();
      render();
      return;
    }

    if (t.dataset.tlField === 'projectApp' && cur) {
      cur.projectApp = t.value === 'aftereffects' ? 'aftereffects' : 'premiere';
      markDirty();
      render();
      return;
    }

    if (t.id === 'adm-tl-import-file' && cur) {
      const file = t.files?.[0];
      if (!file) return;
      try {
        const res = await parseEditingProjectFile(file, cur.excerptStartSec || 0, cur.excerptEndSec || 12);
        cur.timelineCuts = res.cuts;
        cur.timelineMarkers = res.markers;
        cur.timelineKeyframes = res.keyframes;
        if (res.fps) cur.fps = res.fps;
        if (res.resolution) cur.resolution = res.resolution;
        if (res.sourceApp === 'After Effects') cur.projectApp = 'aftereffects';
        else if (res.sourceApp === 'Premiere Pro') cur.projectApp = 'premiere';
        importBanner = { isError: false, text: res.summary };
        markDirty();
        render();
      } catch (err) {
        importBanner = { isError: true, text: err?.message || 'Erro ao importar arquivo do projeto.' };
        render();
      } finally {
        t.value = '';
      }
      return;
    }

    if (t.dataset.tlUpload && cur && typeof uploadFile === 'function') {
      const file = t.files?.[0];
      if (!file) return;
      const fieldName = t.dataset.tlUpload;
      const lbl = t.closest('.adm-upload-btn');
      if (lbl?.childNodes?.[0]) lbl.childNodes[0].textContent = 'Enviando...';
      try {
        const url = await uploadFile(file);
        cur[fieldName] = url;
        if (fieldName === 'videoUrl') cur.sourceType = 'mp4';
        markDirty();
        render();
      } catch (err) {
        showFeedback?.(getFeedbackEl?.(), err?.message || 'Erro ao enviar arquivo.', true);
      } finally {
        t.value = '';
      }
    }
  });

  mountEl?.addEventListener('click', (e) => {
    const tl = ensureTimelineState();
    const cur = getSelectedItem();

    if (e.target.closest('#adm-tl-download-jsx')) {
      downloadAfterEffectsExporterScript();
      return;
    }

    if (e.target.closest('#adm-tl-restore-demos')) {
      tl.items = JSON.parse(JSON.stringify(CONTENT_DEFAULTS.timeline.items));
      selectedId = tl.items[0]?.id || null;
      importBanner = null;
      markDirty();
      render();
      return;
    }

    if (e.target.closest('#adm-tl-import-projects')) {
      const root = getContentState();
      const pub = Array.isArray(root.projects?.items) ? root.projects.items : [];
      const existingSlugs = new Set(tl.items.map((v) => String(v.slug || '').toLowerCase()));
      let added = 0;
      pub.forEach((p, idx) => {
        const slug = slugifyProject(p.slug || p.title, p.id || `projeto-${idx + 1}`);
        if (existingSlugs.has(slug.toLowerCase()) || tl.items.length >= 40) return;
        const m = resolveVideoMedia(p.videoUrl || '');
        const auto = generateAutoTimeline(12, p.title);
        const toolsLower = String(p.tools || '').toLowerCase();
        tl.items.push({
          id: `tl-pub-${slug}-${Date.now()}-${idx}`,
          slug,
          title: String(p.title || `Projeto ${idx + 1}`).slice(0, 90),
          description: String(p.description || '').slice(0, 320),
          client: 'Portfólio hi_kaleb',
          resolution: '3840 × 2160',
          fps: 24,
          tools: String(p.tools || 'Premiere Pro, After Effects').slice(0, 120),
          projectApp: toolsLower.includes('after effects') && !toolsLower.includes('premiere') ? 'aftereffects' : 'premiere',
          sourceType: m.youtubeId ? 'youtube' : 'mp4',
          videoUrl: String(p.videoUrl || '').slice(0, 400),
          posterUrl: String(p.thumb || '').slice(0, 400),
          excerptStartSec: 0,
          excerptEndSec: 12,
          category: String(p.category || 'Motion Design'),
          order: tl.items.length,
          active: true,
          showInHero: true,
          fadeDurationMs: tl.fadeDurationMs || 600,
          timelineCuts: auto.cuts,
          timelineMarkers: auto.markers,
          timelineKeyframes: auto.keyframes,
        });
        existingSlugs.add(slug.toLowerCase());
        added++;
      });
      if (!selectedId && tl.items[0]) selectedId = tl.items[0].id;
      showFeedback?.(
        getFeedbackEl?.(),
        added ? `${added} vídeo(s) importado(s) do catálogo para a Timeline.` : 'Todos os vídeos publicados já estão na Timeline.',
        false
      );
      if (added) {
        markDirty();
        render();
      }
      return;
    }

    if (e.target.closest('#adm-tl-add-btn')) {
      if (tl.items.length >= 40) return;
      const n = tl.items.length + 1;
      const id = `tl-${Date.now()}`;
      const auto = generateAutoTimeline(12, `Projeto ${n}`);
      tl.items.unshift({
        id,
        slug: `timeline-${n}`,
        title: `Novo Vídeo Timeline ${n}`,
        description: 'Trecho em destaque no monitor Premiere / After Effects.',
        client: 'Portfólio hi_kaleb',
        resolution: '3840 × 2160',
        fps: 24,
        tools: 'Premiere Pro, After Effects',
        projectApp: 'premiere',
        sourceType: 'mp4',
        videoUrl: '/media/prompt.mp4',
        posterUrl: '/assets/timeline/reel_automotive_commercial_1796065133760.jpg',
        excerptStartSec: 0,
        excerptEndSec: 12,
        category: 'Comercial',
        order: 0,
        active: true,
        showInHero: true,
        fadeDurationMs: 600,
        timelineCuts: auto.cuts,
        timelineMarkers: auto.markers,
        timelineKeyframes: auto.keyframes,
      });
      selectedId = id;
      activeSubtab = 'video';
      importBanner = null;
      markDirty();
      render();
      return;
    }

    const subtabBtn = e.target.closest('[data-tl-subtab]');
    if (subtabBtn) {
      activeSubtab = subtabBtn.dataset.tlSubtab || 'video';
      render();
      return;
    }

    const toggleIdxBtn = e.target.closest('[data-tl-toggle]');
    if (toggleIdxBtn) {
      const i = Number(toggleIdxBtn.dataset.tlToggle);
      if (tl.items[i]) {
        tl.items[i].active = tl.items[i].active === false;
        markDirty();
        render();
      }
      return;
    }

    const moveBtn = e.target.closest('[data-tl-move]');
    if (moveBtn) {
      const [iStr, dStr] = moveBtn.dataset.tlMove.split(':');
      const i = Number(iStr);
      const to = i + Number(dStr);
      if (to >= 0 && to < tl.items.length) {
        const [moved] = tl.items.splice(i, 1);
        tl.items.splice(to, 0, moved);
        markDirty();
        render();
      }
      return;
    }

    const delBtn = e.target.closest('[data-tl-del]');
    if (delBtn) {
      const i = Number(delBtn.dataset.tlDel);
      tl.items.splice(i, 1);
      if (!tl.items.some((it) => it.id === selectedId)) {
        selectedId = tl.items[0]?.id || null;
      }
      markDirty();
      render();
      return;
    }

    const selRow = e.target.closest('[data-tl-select]');
    if (selRow) {
      selectedId = selRow.dataset.tlSelect;
      importBanner = null;
      render();
      return;
    }

    if (!cur) return;

    const capBtn = e.target.closest('[data-tl-capture]');
    if (capBtn) {
      const vid = document.getElementById('adm-tl-trim-video');
      const nowSec = Number((vid?.currentTime || 0).toFixed(1));
      if (capBtn.dataset.tlCapture === 'start') {
        cur.excerptStartSec = nowSec;
        if (cur.excerptEndSec <= cur.excerptStartSec + 1) cur.excerptEndSec = cur.excerptStartSec + 8;
      } else {
        cur.excerptEndSec = Math.max((cur.excerptStartSec || 0) + 2, nowSec);
      }
      markDirty();
      render();
      return;
    }

    if (e.target.closest('#adm-tl-preview-loop')) {
      const vid = document.getElementById('adm-tl-trim-video');
      if (vid) {
        stopTrimmerLoop();
        vid.currentTime = cur.excerptStartSec || 0;
        vid.play().catch(() => {});
        trimmerLoopTimer = window.setInterval(() => {
          if (!vid.isConnected) {
            stopTrimmerLoop();
            return;
          }
          if (vid.currentTime >= (cur.excerptEndSec || 12)) {
            vid.currentTime = cur.excerptStartSec || 0;
          }
        }, 120);
      }
      return;
    }

    if (e.target.closest('#adm-tl-auto-gen')) {
      const auto = generateAutoTimeline(Math.max(4, (cur.excerptEndSec || 12) - (cur.excerptStartSec || 0)), cur.title);
      cur.timelineCuts = auto.cuts;
      cur.timelineMarkers = auto.markers;
      cur.timelineKeyframes = auto.keyframes;
      importBanner = { isError: false, text: 'Timeline automática gerada para a duração do trecho.' };
      markDirty();
      render();
      return;
    }

    if (e.target.closest('#adm-tl-add-cut')) {
      cur.timelineCuts = cur.timelineCuts || [];
      cur.timelineCuts.push({
        id: `cut-${Date.now()}`,
        track: 'V1',
        label: 'Novo Corte',
        startSec: 0,
        endSec: 4,
        color: 'blue',
        effects: ['Lumetri Color'],
      });
      markDirty();
      render();
      return;
    }

    const delCut = e.target.closest('[data-tl-del-cut]');
    if (delCut) {
      cur.timelineCuts?.splice(Number(delCut.dataset.tlDelCut), 1);
      markDirty();
      render();
      return;
    }

    if (e.target.closest('#adm-tl-add-marker')) {
      cur.timelineMarkers = cur.timelineMarkers || [];
      cur.timelineMarkers.push({
        id: `mk-${Date.now()}`,
        timeSec: 1.5,
        label: 'Novo Marcador',
        note: '',
      });
      markDirty();
      render();
      return;
    }

    const delMk = e.target.closest('[data-tl-del-mk]');
    if (delMk) {
      cur.timelineMarkers?.splice(Number(delMk.dataset.tlDelMk), 1);
      markDirty();
      render();
      return;
    }

    if (e.target.closest('#adm-tl-add-kf')) {
      cur.timelineKeyframes = cur.timelineKeyframes || [];
      cur.timelineKeyframes.push({
        id: `kf-${Date.now()}`,
        timeSec: 1,
        track: 'V1',
        param: 'Escala',
        value: 105,
      });
      markDirty();
      render();
      return;
    }

    const delKf = e.target.closest('[data-tl-del-kf]');
    if (delKf) {
      cur.timelineKeyframes?.splice(Number(delKf.dataset.tlDelKf), 1);
      markDirty();
      render();
    }
  });

  return {
    render,
    collectPayload: () => collectTimelinePayloadFromState(ensureTimelineState()),
  };
}
