import {
  collection,
  doc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  auth,
  db,
  OperationType,
  handleFirestoreError,
  renderAvatarMarkup,
  escapeHtml,
} from './firebase.js';
import {
  onHiKalebAuth,
  logoutUser,
  signInWithGoogle,
  OWNER_EMAILS,
  isOwnerEmail,
  isVerifiedGoogleUserClient,
  isVerifiedBootstrapAdmin,
  defaultRoleLabel,
} from './auth.js';
import {
  CONTENT_SECTION_IDS,
  CONTENT_DEFAULTS,
  PROJECT_CATEGORIES,
  DOWNLOAD_TYPES,
  cloneContentDefaults,
  normalizeProjectCategory,
  normalizeDownloadType,
  slugifyProject,
} from './content-defaults.js';
import { seedContentCollection } from './seed-content.js';
import { createTimelineAdminController } from './admin-timeline.js';

const PREVIEW_DRAFT_KEY = 'hikalebPreviewDraft';
const BRAND_THEME_KEY = 'hikalebBrandTheme';
const CONTENT_VERSION_KEY = 'hikalebContentVersion';

const loadingEl = document.getElementById('adm-loading');
const deniedEl = document.getElementById('adm-denied');
const deniedMetaEl = document.getElementById('adm-denied-meta');
const googleBtn = document.getElementById('adm-google-btn');
const retryBtn = document.getElementById('adm-retry-btn');
const shellEl = document.getElementById('adm-shell');

const sideAvatarEl = document.getElementById('adm-side-avatar');
const sideNameEl = document.getElementById('adm-side-name');
const sideRolePillEl = document.getElementById('adm-side-role-pill');
const sideEmailEl = document.getElementById('adm-side-email');
const logoutBtn = document.getElementById('adm-logout-btn');
const navEditorGroupEl = document.getElementById('adm-nav-editor-group');
const seedCardEl = document.getElementById('adm-seed-card');

const statUsersEl = document.getElementById('adm-stat-users');
const statRecentEl = document.getElementById('adm-stat-recent');
const statVideosEl = document.getElementById('adm-stat-videos');
const statSectionsEl = document.getElementById('adm-stat-sections');
const usersTbodyEl = document.getElementById('adm-users-tbody');
const seedStatusEl = document.getElementById('adm-seed-status');
const seedBtn = document.getElementById('adm-seed-btn');
const seedResetBtn = document.getElementById('adm-seed-reset-btn');
const seedFeedbackEl = document.getElementById('adm-seed-feedback');
const refreshOverviewBtn = document.getElementById('adm-refresh-overview');
const inviteCardEl = document.getElementById('adm-invite-card');
const inviteFormEl = document.getElementById('adm-invite-form');
const inviteEmailEl = document.getElementById('adm-invite-email');
const inviteRoleEl = document.getElementById('adm-invite-role');
const inviteTagEl = document.getElementById('adm-invite-tag');
const inviteNotaEl = document.getElementById('adm-invite-nota');
const inviteSubmitEl = document.getElementById('adm-invite-submit');
const inviteFeedbackEl = document.getElementById('adm-invite-feedback');
const invitesTbodyEl = document.getElementById('adm-invites-tbody');
const adminsTbodyEl = document.getElementById('adm-admins-tbody');

const navListEl = document.getElementById('adm-nav-list');
const navLivePreviewEl = document.getElementById('adm-nav-live-preview');
const navSummaryMetaEl = document.getElementById('adm-nav-summary-meta');
const addNavBtn = document.getElementById('adm-add-nav-btn');
const footerLinksListEl = document.getElementById('adm-footer-links-list');
const addFooterLinkBtn = document.getElementById('adm-add-footer-link-btn');

const heroSlidesListEl = document.getElementById('adm-hero-slides-list');
const addSlideBtn = document.getElementById('adm-add-slide-btn');

const seriesCatSelect = document.getElementById('series-cat-select');
const seriesCatTitleInput = document.getElementById('series-cat-title');
const lessonsListEl = document.getElementById('adm-lessons-list');
const lessonsCountEl = document.getElementById('adm-lessons-count');
const addLessonBtn = document.getElementById('adm-add-lesson-btn');
const seriesStatsListEl = document.getElementById('adm-series-stats-list');
const addStatBtn = document.getElementById('adm-add-stat-btn');

const projectsListEl = document.getElementById('adm-projects-list');
const addProjectBtn = document.getElementById('adm-add-project-btn');
const projCatFiltersEl = document.getElementById('adm-vid-cat-filters');
const projSearchInputEl = document.getElementById('adm-proj-search');

const servicesListEl = document.getElementById('adm-services-list');
const addServiceBtn = document.getElementById('adm-add-service-btn');

const pluginsListEl = document.getElementById('adm-plugins-list');
const addPluginBtn = document.getElementById('adm-add-plugin-btn');

const accentPickerEl = document.getElementById('brand-accent-picker');
const accentHexEl = document.getElementById('brand-accent-hex');

const previewModalEl = document.getElementById('adm-preview-modal');
const previewPageSelect = document.getElementById('adm-preview-page');
const previewIframe = document.getElementById('adm-preview-iframe');

const activeSectionTitleEl = document.getElementById('adm-active-section-title');
const activeSectionDescEl = document.getElementById('adm-active-section-desc');
const sectionSyncBadgeEl = document.getElementById('adm-section-sync-badge');
const sectionDirtyBadgeEl = document.getElementById('adm-section-dirty-badge');
const toggleCollapseAllBtn = document.getElementById('adm-toggle-collapse-all');
const resetSectionBtn = document.getElementById('adm-reset-section-btn');
const topbarPreviewBtn = document.getElementById('adm-topbar-preview-btn');
const topbarPublishBtn = document.getElementById('adm-topbar-publish-btn');

const SECTION_META = {
  brand: {
    title: 'Marca & SEO',
    desc: 'Identidade visual, paleta global de destaque, logos e metatags SEO.',
    firestoreId: 'brand',
    previewPage: '/',
    collapsible: false,
    formId: 'adm-form-brand',
    feedbackId: 'adm-feedback-brand',
  },
  navigation: {
    title: 'Barras de Navegação',
    desc: 'Links da barra em pílula superior, atalhos de página, busca global e botão CTA.',
    firestoreId: 'navigation',
    previewPage: '/',
    collapsible: true,
    formId: 'adm-form-navigation',
    feedbackId: 'adm-feedback-navigation',
  },
  footer: {
    title: 'Rodapé',
    desc: 'Linha de copyright, localização e links exibidos na base do portfólio.',
    firestoreId: 'brand',
    previewPage: '/',
    collapsible: false,
    formId: 'adm-form-footer',
    feedbackId: 'adm-feedback-footer',
  },
  projects: {
    title: 'Vídeos Publicados',
    desc: 'Gerencie todos os vídeos e projetos do portfólio organizados por categoria.',
    firestoreId: 'projects',
    previewPage: '/projetos',
    collapsible: true,
    formId: 'adm-form-projects',
    feedbackId: 'adm-feedback-projects',
  },
  timeline: {
    title: 'Timeline NLE (Showreel)',
    desc: 'Monitor interativo Premiere Pro / After Effects da Home: trechos, importador .prproj/.aep, cortes, marcadores e keyframes.',
    firestoreId: 'timeline',
    previewPage: '/',
    collapsible: false,
    formId: 'adm-form-timeline',
    feedbackId: 'adm-feedback-timeline',
  },
  hero: {
    title: 'Início (Hero)',
    desc: 'Slides em tela cheia, vídeos de fundo, CTAs e card lateral da Home.',
    firestoreId: 'hero',
    previewPage: '/',
    collapsible: true,
    formId: 'adm-form-hero',
    feedbackId: 'adm-feedback-hero',
  },
  series: {
    title: 'Vitrine Home',
    desc: 'Títulos das faixas da página inicial, estatísticas opcionais e cards.',
    firestoreId: 'series',
    previewPage: '/',
    collapsible: true,
    formId: 'adm-form-series',
    feedbackId: 'adm-feedback-series',
  },
  services: {
    title: 'Serviços',
    desc: 'Serviços de edição, motion e design com valores, itens e chamada final.',
    firestoreId: 'services',
    previewPage: '/servicos',
    collapsible: true,
    formId: 'adm-form-services',
    feedbackId: 'adm-feedback-services',
  },
  plugins: {
    title: 'Downloads & Packs',
    desc: 'Packs, presets, plugins, templates, overlays e histórico de versões.',
    firestoreId: 'plugins',
    previewPage: '/downloads',
    collapsible: true,
    formId: 'adm-form-plugins',
    feedbackId: 'adm-feedback-plugins',
  },
  planos: {
    title: 'Pacotes',
    desc: 'Pacotes comerciais e chamada da biblioteca de recursos na Home.',
    firestoreId: 'planos',
    previewPage: '/',
    collapsible: false,
    formId: 'adm-form-planos',
    feedbackId: 'adm-feedback-planos',
  },
  links: {
    title: 'Contato & Redes',
    desc: 'Discord, e-mail, redes sociais e endereço da comunidade.',
    firestoreId: 'links',
    previewPage: '/contato',
    collapsible: false,
    formId: 'adm-form-links',
    feedbackId: 'adm-feedback-links',
  },
};

let currentContentState = cloneContentDefaults();
let activeSeriesCategoryIdx = 0;
let activeContentTab = 'brand';
let remoteSectionSet = new Set();
let dirtySections = new Set();
let bootStartedForUid = null;
let resetConfirmArmed = false;
let sectionResetArmed = false;
let activeProjCatFilter = 'all';
let activeProjSearch = '';
let activeProjView = 'grid';
const expandedProjIds = new Set();
let currentAuthContext = {
  role: 'guest',
  roleLabel: '',
  isOwner: false,
  isAdmin: false,
  isModerator: false,
  isStaff: false,
  adminChecked: false,
};
let cachedInvitesRows = [];
let cachedAdminsRows = [];

function canEditSiteContent() {
  return Boolean(currentAuthContext.isOwner || currentAuthContext.isAdmin);
}

const timelineController = createTimelineAdminController({
  mountEl: document.getElementById('adm-timeline-editor-mount'),
  getContentState: () => currentContentState,
  onDirty: () => {
    updateAdminCounters();
    markSectionDirty('timeline');
  },
  uploadFile: (file) => uploadAdminFile(file),
  showFeedback: (...args) => showFeedback(...args),
  getFeedbackEl: () => document.getElementById('adm-feedback-timeline'),
});

function val(id) {
  return document.getElementById(id)?.value ?? '';
}

function setVal(id, v) {
  const el = document.getElementById(id);
  if (el) el.value = v ?? '';
}

function showFeedback(el, msg, isError = false) {
  if (!el) return;
  el.textContent = msg;
  el.className = `adm-feedback ${isError ? 'is-error' : 'is-success'}`;
  el.hidden = false;
}

function hideFeedback(el) {
  if (!el) return;
  el.hidden = true;
}

function setBtnBusy(btn, busy) {
  if (!btn) return;
  btn.disabled = busy;
  btn.classList.toggle('is-loading', busy);
}

function formatDateBr(ts) {
  if (!ts) return '—';
  const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function toTimestampMs(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.toDate === 'function') return ts.toDate().getTime();
  const parsed = new Date(ts).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

function animateMetric(el, target) {
  if (!el) return;
  const num = Math.max(0, Number(target) || 0);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = String(num);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - start) / 650);
    el.textContent = String(Math.round(num * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function moveItem(arr, fromIdx, delta) {
  if (!Array.isArray(arr)) return;
  const toIdx = fromIdx + delta;
  if (toIdx < 0 || toIdx >= arr.length) return;
  const [item] = arr.splice(fromIdx, 1);
  arr.splice(toIdx, 0, item);
}

function normalizeHex(raw, fallback = '#8B5CF6') {
  const s = String(raw || '').trim();
  const m6 = s.match(/^#?([0-9a-f]{6})$/i);
  if (m6) return `#${m6[1].toUpperCase()}`;
  const m3 = s.match(/^#?([0-9a-f]{3})$/i);
  if (m3) {
    const [c1, c2, c3] = m3[1].toUpperCase().split('');
    return `#${c1}${c1}${c2}${c2}${c3}${c3}`;
  }
  return fallback;
}

function mixHexAdmin(r, g, b, tr, tg, tb, weight) {
  const mr = Math.round(r + (tr - r) * weight);
  const mg = Math.round(g + (tg - g) * weight);
  const mb = Math.round(b + (tb - b) * weight);
  const toHex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(mr)}${toHex(mg)}${toHex(mb)}`.toUpperCase();
}

function applyAccentToRoot(rootEl, tokens) {
  if (!rootEl || !tokens) return;
  rootEl.style.setProperty('--accent', tokens.accent);
  rootEl.style.setProperty('--accent-hi', tokens.hi);
  rootEl.style.setProperty('--accent-deep', tokens.deep);
  rootEl.style.setProperty('--accent-soft', tokens.soft);
  rootEl.style.setProperty('--accent-tint', tokens.tint);
  rootEl.style.setProperty('--accent-rgb', tokens.rgb);
}

function applyAccentLive(hex, { persist = false } = {}) {
  const valid = normalizeHex(hex, '');
  if (!valid) return;
  const clean = valid.slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const tokens = {
    accent: valid,
    hi: mixHexAdmin(r, g, b, 255, 255, 255, 0.22),
    deep: mixHexAdmin(r, g, b, 10, 8, 16, 0.45),
    soft: mixHexAdmin(r, g, b, 255, 255, 255, 0.14),
    tint: mixHexAdmin(r, g, b, 255, 255, 255, 0.62),
    rgb: `${r},${g},${b}`,
  };

  applyAccentToRoot(document.documentElement, tokens);

  if (previewModalEl && !previewModalEl.hidden && previewIframe?.contentDocument?.documentElement) {
    applyAccentToRoot(previewIframe.contentDocument.documentElement, tokens);
  }

  document.querySelectorAll('#adm-color-presets .adm-color-swatch').forEach((btn) => {
    const sw = normalizeHex(btn.dataset.accentPreset || btn.dataset.color, '');
    btn.classList.toggle('is-active', sw === valid);
  });

  if (persist) {
    try {
      localStorage.setItem(BRAND_THEME_KEY, JSON.stringify(tokens));
    } catch {
      // ignora restrição de storage
    }
  }
}

accentPickerEl?.addEventListener('input', () => {
  const hex = normalizeHex(accentPickerEl.value);
  if (accentHexEl) accentHexEl.value = hex;
  applyAccentLive(hex);
});

accentHexEl?.addEventListener('input', () => {
  const raw = accentHexEl.value.trim();
  const valid = /^#?[0-9a-f]{6}$/i.test(raw) ? normalizeHex(raw, '') : '';
  if (valid) {
    if (accentPickerEl) accentPickerEl.value = valid;
    applyAccentLive(valid);
  }
});

accentHexEl?.addEventListener('blur', () => {
  const valid = normalizeHex(accentHexEl.value, '');
  if (valid) {
    accentHexEl.value = valid;
    if (accentPickerEl) accentPickerEl.value = valid;
    applyAccentLive(valid);
  }
});

document.getElementById('adm-color-presets')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-accent-preset], [data-color]');
  if (!btn) return;
  const hex = normalizeHex(btn.dataset.accentPreset || btn.dataset.color, '#8B5CF6');
  if (accentPickerEl) accentPickerEl.value = hex;
  if (accentHexEl) accentHexEl.value = hex;
  applyAccentLive(hex);
  markSectionDirty('brand');
});

/* ============ Upload de Arquivos (/api/upload) ============ */
async function uploadAdminFile(file) {
  const user = auth.currentUser;
  if (!user || !isVerifiedGoogleUserClient(user) || !canEditSiteContent()) {
    throw new Error('Autentique-se com uma conta Dono ou Admin Google para enviar arquivos.');
  }
  const idToken = await user.getIdToken();
  const safeName = (file.name || 'arquivo.bin').replace(/[^\w.\-]/g, '_');
  const buf = await file.arrayBuffer();

  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'X-Filename': safeName,
      'Content-Type': 'application/octet-stream',
    },
    body: buf,
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.url) {
    throw new Error(json.error || `Falha no upload (HTTP ${res.status})`);
  }
  return json.url;
}

document.getElementById('adm-panel-content')?.addEventListener('change', async (e) => {
  const fileInput = e.target;
  if (!(fileInput instanceof HTMLInputElement) || fileInput.type !== 'file') return;
  const file = fileInput.files?.[0];
  if (!file) return;

  const targetId = fileInput.dataset.uploadTarget;
  const targetSelector = fileInput.dataset.uploadSelector;
  const previewImgId = fileInput.dataset.previewImg;
  const btnLabel = fileInput.closest('.adm-upload-btn');
  const originalText = btnLabel?.childNodes?.[0]?.textContent || 'Enviar';

  let targetInput = null;
  if (targetId) {
    targetInput = document.getElementById(targetId);
  } else if (targetSelector) {
    targetInput =
      fileInput.closest('.adm-upload-row')?.querySelector(targetSelector) ||
      fileInput.closest('.adm-item-card')?.querySelector(targetSelector);
  }

  if (btnLabel?.childNodes?.[0]) btnLabel.childNodes[0].textContent = 'Enviando...';
  try {
    const url = await uploadAdminFile(file);
    if (targetInput) {
      targetInput.value = url;
      targetInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (previewImgId) {
      const img = document.getElementById(previewImgId);
      if (img) img.src = url;
    }
    if (btnLabel?.childNodes?.[0]) {
      btnLabel.childNodes[0].textContent = 'Enviado ✓';
      setTimeout(() => {
        if (btnLabel?.childNodes?.[0]) btnLabel.childNodes[0].textContent = originalText;
      }, 2200);
    }
  } catch (err) {
    if (btnLabel?.childNodes?.[0]) btnLabel.childNodes[0].textContent = 'Erro';
    setTimeout(() => {
      if (btnLabel?.childNodes?.[0]) btnLabel.childNodes[0].textContent = originalText;
    }, 2200);
    const activePanel = fileInput.closest('.adm-form');
    const feedback = activePanel?.querySelector('.adm-feedback');
    showFeedback(feedback, err?.message || 'Erro ao enviar arquivo.', true);
  } finally {
    fileInput.value = '';
  }
});

document.getElementById('adm-panel-content')?.addEventListener('click', (e) => {
  const clearBtn = e.target.closest('[data-clear-target]');
  if (!clearBtn) return;
  const targetInput = document.getElementById(clearBtn.dataset.clearTarget);
  if (targetInput) {
    targetInput.value = '';
    targetInput.dispatchEvent(new Event('input', { bubbles: true }));
  }
});

/* ============ Contadores, Status & Navegação do Painel ============ */
function updateAdminCounters() {
  const navItems = currentContentState.navigation?.items || [];
  const visibleNavCount = navItems.filter((item) => item?.visible !== false).length;
  const footerCount = (currentContentState.brand?.footerLegalLinks || []).length;
  const projectsCount = (currentContentState.projects?.items || []).length;
  const timelineCount = (currentContentState.timeline?.items || []).length;
  const heroCount = (currentContentState.hero?.slides || []).length;
  const seriesCats = currentContentState.series?.categories || [];
  const seriesCardCount = seriesCats.reduce((acc, c) => acc + (c?.lessons?.length || 0), 0);
  const servicesCount = (currentContentState.services?.items || []).length;
  const pluginsCount = (currentContentState.plugins?.items || []).length;

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(text);
  };

  setText('adm-side-nav-count', visibleNavCount);
  setText('adm-side-videos-count', projectsCount);
  setText('adm-side-timeline-count', timelineCount);
  setText('adm-stat-videos', projectsCount);
  setText('adm-tab-count-navigation', navItems.length);
  setText('adm-tab-count-footer', footerCount);
  setText('adm-tab-count-projects', projectsCount);
  setText('adm-tab-count-timeline', timelineCount);
  setText('adm-tab-count-hero', heroCount);
  setText('adm-tab-count-series', seriesCardCount);
  setText('adm-tab-count-services', servicesCount);
  setText('adm-tab-count-plugins', pluginsCount);
}

function updateActiveTabControlsBar() {
  const meta = SECTION_META[activeContentTab] || SECTION_META.brand;
  if (activeSectionTitleEl) activeSectionTitleEl.textContent = meta.title;
  if (activeSectionDescEl) activeSectionDescEl.textContent = meta.desc;

  if (sectionSyncBadgeEl) {
    const isRemote = remoteSectionSet.has(meta.firestoreId);
    sectionSyncBadgeEl.textContent = isRemote ? 'Publicado no Firestore' : 'Usando padrão';
    sectionSyncBadgeEl.classList.toggle('is-live', isRemote);
  }

  if (sectionDirtyBadgeEl) {
    sectionDirtyBadgeEl.hidden = !dirtySections.has(activeContentTab);
  }

  if (toggleCollapseAllBtn) {
    toggleCollapseAllBtn.hidden = !meta.collapsible;
    if (meta.collapsible) {
      const activePanel = document.querySelector(`[data-content-panel="${activeContentTab}"]`);
      const cards = activePanel ? Array.from(activePanel.querySelectorAll('.adm-item-card')) : [];
      const anyExpanded = cards.some((c) => !c.classList.contains('is-collapsed'));
      toggleCollapseAllBtn.textContent = anyExpanded ? 'Recolher cartões' : 'Expandir cartões';
      toggleCollapseAllBtn.disabled = cards.length === 0;
    }
  }

  if (resetSectionBtn && !sectionResetArmed) {
    resetSectionBtn.textContent = 'Restaurar seção';
  }
}

function markSectionDirty(tabKey) {
  if (!tabKey) return;
  dirtySections.add(tabKey);
  if (tabKey === activeContentTab) updateActiveTabControlsBar();
}

function clearSectionDirty(tabKey) {
  dirtySections.delete(tabKey);
  if (tabKey === activeContentTab) updateActiveTabControlsBar();
}

function syncSidebarNavHighlight(mainTab, contentTab = activeContentTab) {
  document.querySelectorAll('.adm-sidebar [data-adm-tab], .adm-sidebar [data-adm-jump]').forEach((btn) => {
    let active = false;
    if (mainTab === 'content') {
      if (btn.dataset.admJump) {
        active = btn.dataset.admJump === contentTab;
      } else if (btn.dataset.admTab === 'content') {
        active = !['navigation', 'projects', 'timeline', 'footer'].includes(contentTab);
      }
    } else if (btn.dataset.admTab === mainTab) {
      active = true;
    }
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

function switchAdmTab(target) {
  document.querySelectorAll('[data-adm-panel]').forEach((panel) => {
    const match = panel.dataset.admPanel === target;
    panel.hidden = !match;
    panel.classList.toggle('is-active', match);
  });
  syncSidebarNavHighlight(target, activeContentTab);
}

function selectContentTab(target) {
  if (!SECTION_META[target]) return;
  activeContentTab = target;
  sectionResetArmed = false;

  document.querySelectorAll('[data-content-tab]').forEach((b) => {
    const active = b.dataset.contentTab === target;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('[data-content-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.contentPanel !== target;
  });

  syncSidebarNavHighlight('content', target);
  updateActiveTabControlsBar();
}

document.querySelectorAll('[data-adm-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    switchAdmTab(btn.dataset.admTab);
  });
});

document.querySelectorAll('[data-adm-jump]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.admJump;
    selectContentTab(target);
    switchAdmTab('content');
  });
});

document.querySelectorAll('[data-content-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectContentTab(btn.dataset.contentTab);
  });
});

document.getElementById('adm-panel-content')?.addEventListener('input', (e) => {
  if (e.target?.id === 'adm-proj-search') return;
  const form = e.target.closest('[data-content-panel]');
  if (form?.dataset.contentPanel) {
    markSectionDirty(form.dataset.contentPanel);
  }
});

document.getElementById('adm-panel-content')?.addEventListener('click', (e) => {
  const toggleBtn = e.target.closest('[data-toggle-card]');
  if (!toggleBtn) return;
  const card = toggleBtn.closest('.adm-item-card');
  if (!card) return;
  const collapsed = card.classList.toggle('is-collapsed');
  toggleBtn.textContent = collapsed ? 'Editar' : 'Recolher';
  toggleBtn.setAttribute('aria-expanded', String(!collapsed));
  updateActiveTabControlsBar();
});

toggleCollapseAllBtn?.addEventListener('click', () => {
  const activePanel = document.querySelector(`[data-content-panel="${activeContentTab}"]`);
  if (!activePanel) return;
  const cards = Array.from(activePanel.querySelectorAll('.adm-item-card'));
  if (!cards.length) return;
  const shouldCollapse = cards.some((c) => !c.classList.contains('is-collapsed'));
  if (activeContentTab === 'projects') {
    if (shouldCollapse) {
      expandedProjIds.clear();
    } else {
      (currentContentState.projects?.items || []).forEach((p, idx) => {
        expandedProjIds.add(p.id || `proj-${idx}`);
      });
    }
    renderProjectsEditor();
    updateActiveTabControlsBar();
    return;
  }
  cards.forEach((card) => {
    card.classList.toggle('is-collapsed', shouldCollapse);
    const btn = card.querySelector('[data-toggle-card]');
    if (btn) {
      btn.textContent = shouldCollapse ? 'Editar' : 'Recolher';
      btn.setAttribute('aria-expanded', String(!shouldCollapse));
    }
  });
  updateActiveTabControlsBar();
});

resetSectionBtn?.addEventListener('click', () => {
  const meta = SECTION_META[activeContentTab];
  if (!meta) return;
  if (!sectionResetArmed) {
    sectionResetArmed = true;
    resetSectionBtn.textContent = 'Confirmar restauração?';
    setTimeout(() => {
      sectionResetArmed = false;
      if (resetSectionBtn) resetSectionBtn.textContent = 'Restaurar seção';
    }, 3500);
    return;
  }
  sectionResetArmed = false;
  resetSectionBtn.textContent = 'Restaurar seção';
  const fresh = cloneContentDefaults();

  if (activeContentTab === 'footer') {
    currentContentState.brand.footerCopyright = fresh.brand.footerCopyright;
    currentContentState.brand.footerTagline = fresh.brand.footerTagline;
    currentContentState.brand.footerLegalLinks = fresh.brand.footerLegalLinks;
  } else if (activeContentTab === 'brand') {
    const keepFooter = {
      footerCopyright: currentContentState.brand.footerCopyright,
      footerTagline: currentContentState.brand.footerTagline,
      footerLegalLinks: currentContentState.brand.footerLegalLinks,
    };
    currentContentState.brand = { ...fresh.brand, ...keepFooter };
  } else if (fresh[activeContentTab]) {
    currentContentState[activeContentTab] = fresh[activeContentTab];
  }

  hydrateAllForms();
  markSectionDirty(activeContentTab);
  const fb = document.getElementById(meta.feedbackId);
  showFeedback(fb, 'Valores padrão restaurados no rascunho. Clique em Publicar para salvar no site.');
});

topbarPreviewBtn?.addEventListener('click', () => {
  const meta = SECTION_META[activeContentTab];
  if (previewPageSelect && meta?.previewPage) {
    previewPageSelect.value = meta.previewPage;
  }
  openPreviewModal();
});

topbarPublishBtn?.addEventListener('click', () => {
  const meta = SECTION_META[activeContentTab];
  const form = meta?.formId ? document.getElementById(meta.formId) : null;
  form?.requestSubmit();
});

logoutBtn?.addEventListener('click', () => logoutUser());

/* ============ Visão Geral & Contas ============ */
async function loadOverviewData() {
  let users = [];
  try {
    const snap = await getDocs(collection(db, 'users'));
    snap.forEach((d) => users.push({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentUsers = users.filter((u) => toTimestampMs(u.criadoEm) >= sevenDaysAgo);

  animateMetric(statUsersEl, users.length);
  animateMetric(statRecentEl, recentUsers.length);

  users.sort((a, b) => toTimestampMs(b.criadoEm) - toTimestampMs(a.criadoEm));
  const topUsers = users.slice(0, 12);

  if (usersTbodyEl) {
    if (!topUsers.length) {
      usersTbodyEl.innerHTML = '<tr><td colspan="4" class="adm-empty-cell">Nenhuma conta registrada ainda.</td></tr>';
    } else {
      usersTbodyEl.innerHTML = topUsers
        .map((u) => {
          const plano = u.plano || 'Gratuito';
          return `
            <tr>
              <td><strong>${escapeHtml(u.nome || 'Sem nome')}</strong></td>
              <td>${escapeHtml(u.email || '—')}</td>
              <td><span class="adm-plan-pill" data-plan="${escapeHtml(plano)}">${escapeHtml(plano)}</span></td>
              <td>${escapeHtml(formatDateBr(u.criadoEm))}</td>
            </tr>
          `;
        })
        .join('');
    }
  }
}

function renderSeedBadges() {
  if (statSectionsEl) {
    statSectionsEl.textContent = `${remoteSectionSet.size} / ${CONTENT_SECTION_IDS.length}`;
  }
  if (!seedStatusEl) return;
  seedStatusEl.innerHTML = CONTENT_SECTION_IDS.map((id) => {
    const published = remoteSectionSet.has(id);
    return `<span class="adm-seed-pill ${published ? 'is-live' : ''}">${escapeHtml(id)} · ${published ? 'No Firestore' : 'Padrão'}</span>`;
  }).join('');
}

/* ============ Carregamento de Conteúdo ============ */
async function loadContentSections() {
  const nextState = cloneContentDefaults();
  const nextRemote = new Set();

  try {
    const snap = await getDocs(collection(db, 'content'));
    snap.forEach((docSnap) => {
      if (CONTENT_SECTION_IDS.includes(docSnap.id)) {
        nextRemote.add(docSnap.id);
        nextState[docSnap.id] = { ...nextState[docSnap.id], ...docSnap.data() };
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'content');
  }

  if (Array.isArray(nextState.navigation?.items)) {
    nextState.navigation.items = nextState.navigation.items.filter((item) => {
      const id = String(item?.id || '').toLowerCase();
      const href = String(item?.href || '').toLowerCase();
      return id !== 'comunidade' && href !== '/comunidade' && href !== '/comunidade.html';
    });
  }

  currentContentState = nextState;
  remoteSectionSet = nextRemote;
  renderSeedBadges();
  hydrateAllForms();
}

function updateBrandPreviews() {
  const siteName = val('brand-site-name').trim() || CONTENT_DEFAULTS.brand.siteName || 'hi_kaleb';
  const logoUrl = val('brand-logo-url').trim();
  const markUrl = val('brand-mark-url').trim();

  const logoImg = document.getElementById('brand-logo-preview');
  const logoTxt = document.getElementById('brand-logo-text-preview');
  if (logoImg && logoTxt) {
    if (logoUrl) {
      logoImg.src = logoUrl;
      logoImg.hidden = false;
      logoTxt.hidden = true;
    } else {
      logoImg.hidden = true;
      logoImg.removeAttribute('src');
      logoTxt.textContent = siteName;
      logoTxt.hidden = false;
    }
  }

  const markImg = document.getElementById('brand-mark-preview');
  const markTxt = document.getElementById('brand-mark-text-preview');
  if (markImg && markTxt) {
    if (markUrl) {
      markImg.src = markUrl;
      markImg.hidden = false;
      markTxt.hidden = true;
    } else {
      markImg.hidden = true;
      markImg.removeAttribute('src');
      markTxt.textContent = siteName;
      markTxt.hidden = false;
    }
  }
}

function hydrateAllForms() {
  // 1. Marca & SEO
  const brand = currentContentState.brand;
  const accent = normalizeHex(brand.accentColor, '#8B5CF6');
  setVal('brand-site-name', brand.siteName || '');
  setVal('brand-owner-headline', brand.ownerHeadline || '');
  setVal('brand-owner-sub', brand.ownerSubtitle || '');
  if (accentPickerEl) accentPickerEl.value = accent;
  setVal('brand-accent-hex', accent);
  applyAccentLive(accent, { persist: true });

  const defaultMark = brand.customNoMark === true ? '' : (brand.logoMarkUrl || CONTENT_DEFAULTS.brand.logoMarkUrl || '');
  const defaultFav = brand.customNoFavicon === true ? '' : (brand.faviconUrl || defaultMark || CONTENT_DEFAULTS.brand.faviconUrl || '');
  setVal('brand-logo-url', brand.logoUrl || '');
  setVal('brand-mark-url', defaultMark);
  setVal('brand-favicon-url', defaultFav);
  updateBrandPreviews();

  setVal('brand-meta-title', brand.metaTitle || '');
  setVal('brand-og-image', brand.ogImage || '');
  setVal('brand-meta-desc', brand.metaDescription || '');

  setVal('brand-footer-copy', brand.footerCopyright || '');
  setVal('brand-footer-tag', brand.footerTagline || '');
  renderFooterLinksEditor();

  // 2. Menu
  const nav = currentContentState.navigation;
  setVal('nav-cta-label', nav.ctaLabel || '');
  setVal('nav-cta-href', nav.ctaHref || '');
  setVal('nav-search-ph', nav.searchPlaceholder || '');
  renderNavItemsEditor();

  // 3. Hero
  const hero = currentContentState.hero;
  renderHeroSlidesEditor();
  setVal('hero-cta1-label', hero.ctaPrimaryLabel || '');
  setVal('hero-cta1-href', hero.ctaPrimaryHref || '');
  setVal('hero-cta2-label', hero.ctaSecondaryLabel || '');
  setVal('hero-cta2-href', hero.ctaSecondaryHref || '');
  setVal('hero-spot-kicker', hero.spotlightKicker || '');
  setVal('hero-spot-title', hero.spotlightTitle || '');
  setVal('hero-spot-text', hero.spotlightText || '');
  setVal('hero-spot-cta', hero.spotlightCta || '');
  setVal('hero-spot-href', hero.spotlightHref || '');

  // 4. Vitrine Home
  const series = currentContentState.series;
  setVal('series-featured-title', series.featuredRowTitle || '');
  setVal('series-highlights-title', series.highlightsTitle || '');
  setVal('series-highlights-cta', series.highlightsCta || '');
  renderSeriesStatsEditor();
  renderSeriesCategoryOptions();
  renderSeriesLessonsEditor();

  // 5. Projetos & Timeline NLE
  const projects = currentContentState.projects;
  setVal('projects-hero-title', projects.heroTitle || '');
  setVal('projects-hero-sub', projects.heroSubtitle || '');
  timelineController.render();
  renderProjectsEditor();

  // 6. Serviços
  const services = currentContentState.services;
  setVal('services-hero-title', services.heroTitle || '');
  setVal('services-hero-sub', services.heroSubtitle || '');
  setVal('services-banner-head', services.bannerHeadline || '');
  setVal('services-banner-sub', services.bannerSub || '');
  setVal('services-banner-cta-label', services.bannerCtaLabel || '');
  setVal('services-banner-cta-href', services.bannerCtaHref || '');
  renderServicesEditor();

  // 7. Downloads / Plugins
  const plugins = currentContentState.plugins;
  setVal('plugins-modal-title', plugins.modalTitle || '');
  setVal('plugins-modal-cta', plugins.modalPrimaryCta || '');
  setVal('plugins-modal-href', plugins.modalPrimaryHref || '');
  setVal('plugins-modal-sub', plugins.modalSubtitle || '');
  setVal('plugins-card-badge', plugins.cardBadge || '');
  setVal('plugins-card-title', plugins.cardTitle || '');
  setVal('plugins-card-desc', plugins.cardDesc || '');
  renderPluginsEditor();

  // 8. Pacotes
  const planos = currentContentState.planos;
  setVal('planos-pack-sub', planos.packSubtitle || '');
  setVal('planos-pack-cta1', planos.packPrimaryCta || '');
  setVal('planos-pack-cta1-href', planos.packPrimaryHref || '');
  setVal('planos-pack-cta2', planos.packSecondaryCta || '');
  setVal('planos-pack-cta2-href', planos.packSecondaryHref || '');
  setVal('planos-pack-desc', planos.packDescription || '');
  setVal('planos-padrao-label', planos.padraoLabel || '');
  setVal('planos-padrao-price', planos.padraoPrice || planos.pixPrice || '');
  setVal('planos-premium-label', planos.premiumLabel || '');
  setVal('planos-premium-price', planos.premiumPrice || planos.normalPrice || '');
  setVal('planos-pix-tag', planos.pixTag || '');
  setVal('planos-normal-tag', planos.normalTag || '');
  setVal('planos-cta-label', planos.ctaLabel || '');
  setVal('planos-cta-href', planos.ctaHref || '');
  setVal('planos-bottom-head', planos.bottomHeadline || '');
  setVal('planos-bottom-cta', planos.bottomCtaLabel || '');

  // 9. Contatos
  const links = currentContentState.links;
  setVal('links-discord-handle', links.discordHandle || CONTENT_DEFAULTS.links.discordHandle);
  setVal('links-discord-url', links.discordUrl || CONTENT_DEFAULTS.links.discordUrl);
  setVal('links-email', links.email || '');
  setVal('links-insta-handle', links.instagramHandle || '');
  setVal('links-insta-url', links.instagramUrl || '');
  setVal('links-linkedin-handle', links.linkedinHandle || '');
  setVal('links-linkedin-url', links.linkedinUrl || '');
  setVal('links-github-handle', links.githubHandle || '');
  setVal('links-github-url', links.githubUrl || '');
  setVal('links-yt-url', links.youtubeUrl || '');
  setVal('links-ch-url', links.channelUrl || '');
  setVal('links-ch-title', links.channelTitle || '');
  setVal('links-ch-desc', links.channelDesc || '');

  updateAdminCounters();
  updateActiveTabControlsBar();
}

document.getElementById('brand-site-name')?.addEventListener('input', () => {
  updateBrandPreviews();
  renderNavLivePreview();
});
document.getElementById('brand-logo-url')?.addEventListener('input', updateBrandPreviews);
document.getElementById('brand-mark-url')?.addEventListener('input', updateBrandPreviews);

/* ============ Editor Dinâmico: Barras de Navegação (Separado) ============ */
const NAV_ROUTE_PRESETS = [
  ['/', 'Início (/)'],
  ['/projetos', 'Projetos (/projetos)'],
  ['/servicos', 'Serviços (/servicos)'],
  ['/downloads', 'Downloads (/downloads)'],
  ['/comunidade', 'Comunidade (/comunidade)'],
  ['/contato', 'Contato (/contato)'],
  ['/perfil', 'Meu Perfil (/perfil)'],
];

function renderNavLivePreview() {
  const items = currentContentState.navigation.items || [];
  const visibleItems = items.filter((it) => it?.visible !== false);
  const hiddenCount = items.length - visibleItems.length;

  if (navSummaryMetaEl) {
    navSummaryMetaEl.textContent = `${visibleItems.length} ${visibleItems.length === 1 ? 'link visível' : 'links visíveis'} · ${hiddenCount} ${hiddenCount === 1 ? 'oculto' : 'ocultos'}`;
  }

  if (!navLivePreviewEl) return;
  const siteName = val('brand-site-name').trim() || currentContentState.brand?.siteName || 'hi_kaleb';
  const ctaLabel = val('nav-cta-label').trim() || currentContentState.navigation?.ctaLabel || 'Contratar';
  const searchPh = val('nav-search-ph').trim() || currentContentState.navigation?.searchPlaceholder || 'Buscar...';

  const linksMarkup = visibleItems.length
    ? visibleItems
        .map(
          (item, i) =>
            `<span class="adm-nav-pv-link ${i === 0 ? 'is-active' : ''}" title="${escapeHtml(item.href || '/')}">${escapeHtml(item.label || 'Link')}</span>`
        )
        .join('')
    : '<span class="adm-nav-pv-empty">Nenhum link visível</span>';

  navLivePreviewEl.innerHTML = `
    <div class="adm-nav-pv-bar">
      <span class="adm-nav-pv-brand">${escapeHtml(siteName)}</span>
      <div class="adm-nav-pv-pill">${linksMarkup}</div>
      <div class="adm-nav-pv-actions">
        <span class="adm-nav-pv-search" title="${escapeHtml(searchPh)}">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        </span>
        <span class="adm-nav-pv-cta">${escapeHtml(ctaLabel)}</span>
      </div>
    </div>
  `;
}

function renderNavItemsEditor() {
  const items = currentContentState.navigation.items || [];
  if (!navListEl) return;
  navListEl.innerHTML = items
    .map((item, idx) => {
      const routeOpts = NAV_ROUTE_PRESETS.map(
        ([href, lbl]) => `<option value="${escapeHtml(href)}"${item.href === href ? ' selected' : ''}>${escapeHtml(lbl)}</option>`
      ).join('');
      return `
        <div class="adm-item-card" data-nav-idx="${idx}">
          <div class="adm-item-card-head">
            <div class="adm-item-head-copy">
              <strong class="adm-item-card-title">#${idx + 1} · ${escapeHtml(item.label || 'Link')}</strong>
              <span class="adm-item-submeta">${escapeHtml(item.href || '/')}</span>
            </div>
            <div class="adm-item-controls">
              <button type="button" class="adm-toggle-pill ${item.visible !== false ? 'is-on' : ''}" data-toggle-nav="${idx}">${item.visible !== false ? 'Visível' : 'Oculto'}</button>
              <button type="button" class="adm-order-btn" data-toggle-card aria-expanded="true">Recolher</button>
              <button type="button" class="adm-order-btn" data-move-nav="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Mover para cima">↑</button>
              <button type="button" class="adm-order-btn" data-move-nav="${idx}:1" ${idx === items.length - 1 ? 'disabled' : ''} aria-label="Mover para baixo">↓</button>
              <button type="button" class="adm-item-del" data-del-nav="${idx}" ${items.length <= 1 ? 'disabled' : ''} aria-label="Remover item">×</button>
            </div>
          </div>
          <div class="adm-item-body adm-grid-3">
            <div class="adm-field">
              <label>Rótulo no menu</label>
              <input type="text" class="adm-nav-label" maxlength="40" value="${escapeHtml(item.label || '')}" placeholder="Nome no menu">
            </div>
            <div class="adm-field">
              <label>Destino (rota ou URL)</label>
              <input type="text" class="adm-nav-href" maxlength="240" value="${escapeHtml(item.href || '')}" placeholder="/projetos">
            </div>
            <div class="adm-field">
              <label>Rota rápida</label>
              <select class="adm-nav-route-preset">
                <option value="">Personalizado</option>
                ${routeOpts}
              </select>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  renderNavLivePreview();
  updateAdminCounters();
}

document.getElementById('adm-nav-presets')?.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-nav-preset]');
  if (!chip) return;
  const [label, href] = String(chip.dataset.navPreset || '').split('|');
  if (!label || !href) return;
  const items = currentContentState.navigation.items;
  if (items.length >= 10) return;
  items.push({ id: `nav-${Date.now()}`, label, href, visible: true });
  renderNavItemsEditor();
  markSectionDirty('navigation');
});

document.getElementById('adm-form-navigation')?.addEventListener('click', (e) => {
  const fillBtn = e.target.closest('[data-fill-input]');
  if (!fillBtn) return;
  const [targetId, fillVal] = String(fillBtn.dataset.fillInput || '').split(':');
  if (!targetId) return;
  setVal(targetId, fillVal);
  renderNavLivePreview();
  markSectionDirty('navigation');
});

document.getElementById('nav-cta-label')?.addEventListener('input', renderNavLivePreview);
document.getElementById('nav-cta-href')?.addEventListener('input', renderNavLivePreview);
document.getElementById('nav-search-ph')?.addEventListener('input', renderNavLivePreview);

addNavBtn?.addEventListener('click', () => {
  const items = currentContentState.navigation.items;
  if (items.length >= 10) return;
  items.push({ id: `nav-${Date.now()}`, label: 'Novo Link', href: '/projetos', visible: true });
  renderNavItemsEditor();
  markSectionDirty('navigation');
});

navListEl?.addEventListener('input', (e) => {
  const card = e.target.closest('[data-nav-idx]');
  if (!card) return;
  const idx = Number(card.dataset.navIdx);
  const item = currentContentState.navigation.items?.[idx];
  if (!item) return;
  if (e.target.classList.contains('adm-nav-label')) {
    item.label = e.target.value.slice(0, 40);
    const titleEl = card.querySelector('.adm-item-card-title');
    if (titleEl) titleEl.textContent = `#${idx + 1} · ${item.label || 'Link'}`;
  } else if (e.target.classList.contains('adm-nav-href')) {
    item.href = e.target.value.slice(0, 240);
    const subEl = card.querySelector('.adm-item-submeta');
    if (subEl) subEl.textContent = item.href || '/';
  }
  renderNavLivePreview();
});

navListEl?.addEventListener('change', (e) => {
  const card = e.target.closest('[data-nav-idx]');
  if (!card || !e.target.classList.contains('adm-nav-route-preset')) return;
  const chosen = e.target.value;
  if (!chosen) return;
  const idx = Number(card.dataset.navIdx);
  const item = currentContentState.navigation.items?.[idx];
  if (!item) return;
  item.href = chosen;
  const hrefInput = card.querySelector('.adm-nav-href');
  if (hrefInput) hrefInput.value = chosen;
  const subEl = card.querySelector('.adm-item-submeta');
  if (subEl) subEl.textContent = chosen;
  renderNavLivePreview();
  markSectionDirty('navigation');
});

navListEl?.addEventListener('click', (e) => {
  const toggleBtn = e.target.closest('[data-toggle-nav]');
  if (toggleBtn) {
    const idx = Number(toggleBtn.dataset.toggleNav);
    const item = currentContentState.navigation.items?.[idx];
    if (item) {
      item.visible = item.visible === false;
      renderNavItemsEditor();
      markSectionDirty('navigation');
    }
    return;
  }
  const moveBtn = e.target.closest('[data-move-nav]');
  if (moveBtn) {
    const [idxStr, deltaStr] = moveBtn.dataset.moveNav.split(':');
    moveItem(currentContentState.navigation.items, Number(idxStr), Number(deltaStr));
    renderNavItemsEditor();
    markSectionDirty('navigation');
    return;
  }
  const delBtn = e.target.closest('[data-del-nav]');
  if (delBtn) {
    const items = currentContentState.navigation.items;
    if (items.length <= 1) return;
    items.splice(Number(delBtn.dataset.delNav), 1);
    renderNavItemsEditor();
    markSectionDirty('navigation');
  }
});

/* ============ Editor Dinâmico: Rodapé (Separado) ============ */
function renderFooterLinksEditor() {
  const links = currentContentState.brand.footerLegalLinks || [];
  if (!footerLinksListEl) return;
  footerLinksListEl.innerHTML = links
    .map(
      (l, idx) => `
        <div class="adm-item-row adm-flink-row" data-flink-idx="${idx}">
          <input type="text" class="adm-flink-label" maxlength="60" value="${escapeHtml(l.label || '')}" placeholder="Texto do link">
          <input type="text" class="adm-flink-href" maxlength="240" value="${escapeHtml(l.href || '')}" placeholder="/contato">
          <button type="button" class="adm-order-btn" data-move-flink="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Subir link">↑</button>
          <button type="button" class="adm-order-btn" data-move-flink="${idx}:1" ${idx === links.length - 1 ? 'disabled' : ''} aria-label="Descer link">↓</button>
          <button type="button" class="adm-item-del" data-del-flink="${idx}" aria-label="Remover link">×</button>
        </div>
      `
    )
    .join('');
  updateAdminCounters();
}

addFooterLinkBtn?.addEventListener('click', () => {
  const links = currentContentState.brand.footerLegalLinks;
  if (!Array.isArray(links)) currentContentState.brand.footerLegalLinks = [];
  if (currentContentState.brand.footerLegalLinks.length >= 8) return;
  currentContentState.brand.footerLegalLinks.push({ label: 'Novo link', href: '/contato' });
  renderFooterLinksEditor();
  markSectionDirty('footer');
});

footerLinksListEl?.addEventListener('input', (e) => {
  const row = e.target.closest('[data-flink-idx]');
  if (!row) return;
  const idx = Number(row.dataset.flinkIdx);
  const item = currentContentState.brand.footerLegalLinks?.[idx];
  if (!item) return;
  if (e.target.classList.contains('adm-flink-label')) item.label = e.target.value.slice(0, 60);
  if (e.target.classList.contains('adm-flink-href')) item.href = e.target.value.slice(0, 240);
});

footerLinksListEl?.addEventListener('click', (e) => {
  const moveBtn = e.target.closest('[data-move-flink]');
  if (moveBtn) {
    const [i, d] = moveBtn.dataset.moveFlink.split(':');
    moveItem(currentContentState.brand.footerLegalLinks, Number(i), Number(d));
    renderFooterLinksEditor();
    markSectionDirty('footer');
    return;
  }
  const btn = e.target.closest('[data-del-flink]');
  if (!btn) return;
  currentContentState.brand.footerLegalLinks.splice(Number(btn.dataset.delFlink), 1);
  renderFooterLinksEditor();
  markSectionDirty('footer');
});

/* ============ Editor Dinâmico: Slides do Hero ============ */
function renderHeroSlidesEditor() {
  const slides = currentContentState.hero.slides || [];
  if (!heroSlidesListEl) return;
  heroSlidesListEl.innerHTML = slides
    .map(
      (slide, idx) => `
        <div class="adm-item-card" data-slide-idx="${idx}">
          <div class="adm-item-card-head">
            <strong class="adm-item-card-title">Slide ${idx + 1} · ${escapeHtml(slide.tabLabel || slide.title || 'Slide')}</strong>
            <div class="adm-item-controls">
              <button type="button" class="adm-order-btn" data-move-slide="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Subir slide">↑</button>
              <button type="button" class="adm-order-btn" data-move-slide="${idx}:1" ${idx === slides.length - 1 ? 'disabled' : ''} aria-label="Descer slide">↓</button>
              <button type="button" class="adm-item-del" data-del-slide="${idx}" ${slides.length <= 1 ? 'disabled' : ''} aria-label="Remover slide">×</button>
            </div>
          </div>
          <div class="adm-grid-3">
            <div class="adm-field"><label>Kicker</label><input type="text" class="adm-slide-kicker" maxlength="60" value="${escapeHtml(slide.kicker || '')}"></div>
            <div class="adm-field"><label>Rótulo da aba</label><input type="text" class="adm-slide-tab" maxlength="60" value="${escapeHtml(slide.tabLabel || '')}"></div>
            <div class="adm-field"><label>Destaque (selo)</label><input type="text" class="adm-slide-destaque" maxlength="60" value="${escapeHtml(slide.destaqueLabel || '')}"></div>
          </div>
          <div class="adm-grid-2">
            <div class="adm-field"><label>Título do slide</label><input type="text" class="adm-slide-title" maxlength="90" value="${escapeHtml(slide.title || '')}"></div>
            <div class="adm-field"><label>Tags (separadas por vírgula)</label><input type="text" class="adm-slide-meta" maxlength="180" value="${escapeHtml(Array.isArray(slide.meta) ? slide.meta.join(', ') : '')}"></div>
          </div>
          <div class="adm-field"><label>Descrição</label><textarea class="adm-slide-desc" maxlength="260">${escapeHtml(slide.desc || '')}</textarea></div>
          <div class="adm-grid-2">
            <div class="adm-field">
              <label>Vídeo de fundo (link ou upload)</label>
              <div class="adm-upload-row">
                <input type="text" class="adm-slide-video" maxlength="300" value="${escapeHtml(slide.videoSrc || '')}" placeholder="media/prompt.mp4">
                <label class="adm-ghost-btn adm-upload-btn">Enviar<input type="file" accept=".mp4,.webm,.mov" data-upload-selector=".adm-slide-video" hidden></label>
              </div>
            </div>
            <div class="adm-field">
              <label>Imagem de capa (link ou upload opcional)</label>
              <div class="adm-upload-row">
                <input type="text" class="adm-slide-image" maxlength="300" value="${escapeHtml(slide.imageSrc || '')}" placeholder="Opcional (usa vídeo de fundo)">
                <label class="adm-ghost-btn adm-upload-btn">Enviar<input type="file" accept=".png,.jpg,.jpeg,.webp" data-upload-selector=".adm-slide-image" hidden></label>
              </div>
            </div>
          </div>
          <div class="adm-grid-4">
            <div class="adm-field"><label>Botão 1 (texto)</label><input type="text" class="adm-slide-c1l" maxlength="60" value="${escapeHtml(slide.ctaPrimaryLabel || '')}" placeholder="Opcional"></div>
            <div class="adm-field"><label>Botão 1 (link)</label><input type="text" class="adm-slide-c1h" maxlength="240" value="${escapeHtml(slide.ctaPrimaryHref || '')}" placeholder="projetos.html"></div>
            <div class="adm-field"><label>Botão 2 (texto)</label><input type="text" class="adm-slide-c2l" maxlength="60" value="${escapeHtml(slide.ctaSecondaryLabel || '')}" placeholder="Opcional"></div>
            <div class="adm-field"><label>Botão 2 (link)</label><input type="text" class="adm-slide-c2h" maxlength="240" value="${escapeHtml(slide.ctaSecondaryHref || '')}" placeholder="contato.html"></div>
          </div>
        </div>
      `
    )
    .join('');
}

addSlideBtn?.addEventListener('click', () => {
  const slides = currentContentState.hero.slides;
  if (slides.length >= 8) return;
  slides.push({
    id: `slide-${Date.now()}`,
    kicker: 'NOVO DESTAQUE',
    title: 'Novo Slide do Portfólio',
    meta: ['Edição', 'Motion', 'Design'],
    destaqueLabel: '',
    desc: 'Descrição editável do slide exibido no topo da página inicial.',
    videoSrc: 'media/hero.mp4',
    imageSrc: '',
    tabLabel: `Slide ${slides.length + 1}`,
    ctaPrimaryLabel: 'Ver projetos',
    ctaPrimaryHref: 'projetos.html',
    ctaSecondaryLabel: 'Falar comigo',
    ctaSecondaryHref: 'contato.html',
  });
  renderHeroSlidesEditor();
});

heroSlidesListEl?.addEventListener('input', (e) => {
  const card = e.target.closest('[data-slide-idx]');
  if (!card) return;
  const idx = Number(card.dataset.slideIdx);
  const slide = currentContentState.hero.slides?.[idx];
  if (!slide) return;
  const t = e.target;
  if (t.classList.contains('adm-slide-kicker')) slide.kicker = t.value.slice(0, 60);
  else if (t.classList.contains('adm-slide-tab')) slide.tabLabel = t.value.slice(0, 60);
  else if (t.classList.contains('adm-slide-destaque')) slide.destaqueLabel = t.value.slice(0, 60);
  else if (t.classList.contains('adm-slide-title')) slide.title = t.value.slice(0, 90);
  else if (t.classList.contains('adm-slide-meta')) {
    slide.meta = t.value.split(',').map((m) => m.trim().slice(0, 40)).filter(Boolean).slice(0, 6);
  }
  else if (t.classList.contains('adm-slide-desc')) slide.desc = t.value.slice(0, 260);
  else if (t.classList.contains('adm-slide-video')) slide.videoSrc = t.value.slice(0, 300);
  else if (t.classList.contains('adm-slide-image')) slide.imageSrc = t.value.slice(0, 300);
  else if (t.classList.contains('adm-slide-c1l')) slide.ctaPrimaryLabel = t.value.slice(0, 60);
  else if (t.classList.contains('adm-slide-c1h')) slide.ctaPrimaryHref = t.value.slice(0, 240);
  else if (t.classList.contains('adm-slide-c2l')) slide.ctaSecondaryLabel = t.value.slice(0, 60);
  else if (t.classList.contains('adm-slide-c2h')) slide.ctaSecondaryHref = t.value.slice(0, 240);

  const headTitle = card.querySelector('.adm-item-card-title');
  if (headTitle) headTitle.textContent = `Slide ${idx + 1} · ${slide.tabLabel || slide.title || 'Slide'}`;
});

heroSlidesListEl?.addEventListener('click', (e) => {
  const moveBtn = e.target.closest('[data-move-slide]');
  if (moveBtn) {
    const [i, d] = moveBtn.dataset.moveSlide.split(':');
    moveItem(currentContentState.hero.slides, Number(i), Number(d));
    renderHeroSlidesEditor();
    return;
  }
  const delBtn = e.target.closest('[data-del-slide]');
  if (delBtn) {
    if (currentContentState.hero.slides.length <= 1) return;
    currentContentState.hero.slides.splice(Number(delBtn.dataset.delSlide), 1);
    renderHeroSlidesEditor();
  }
});

/* ============ Editor Dinâmico: Vitrine Home (Series) ============ */
function renderSeriesStatsEditor() {
  if (!Array.isArray(currentContentState.series.stats)) {
    currentContentState.series.stats = [];
  }
  const stats = currentContentState.series.stats;
  if (!seriesStatsListEl) return;
  if (!stats.length) {
    seriesStatsListEl.innerHTML = '<p class="adm-hint">Nenhum número adicionado. Quando vazio, esta barra fica oculta no site público.</p>';
    return;
  }
  seriesStatsListEl.innerHTML = stats
    .map(
      (st, idx) => `
        <div class="adm-item-row" data-stat-idx="${idx}">
          <input type="text" class="adm-stat-value" maxlength="40" value="${escapeHtml(st.value || '')}" placeholder="Ex: +40">
          <input type="text" class="adm-stat-label" maxlength="80" value="${escapeHtml(st.label || '')}" placeholder="Ex: Projetos entregues">
          <button type="button" class="adm-item-del" data-del-stat="${idx}" aria-label="Remover estatística">×</button>
        </div>
      `
    )
    .join('');
}

addStatBtn?.addEventListener('click', () => {
  if (!Array.isArray(currentContentState.series.stats)) {
    currentContentState.series.stats = [];
  }
  if (currentContentState.series.stats.length >= 8) return;
  currentContentState.series.stats.push({ value: '', label: '' });
  renderSeriesStatsEditor();
});

seriesStatsListEl?.addEventListener('input', (e) => {
  const row = e.target.closest('[data-stat-idx]');
  if (!row) return;
  const idx = Number(row.dataset.statIdx);
  const st = currentContentState.series.stats?.[idx];
  if (!st) return;
  if (e.target.classList.contains('adm-stat-value')) st.value = e.target.value.slice(0, 40);
  else if (e.target.classList.contains('adm-stat-label')) st.label = e.target.value.slice(0, 80);
});

seriesStatsListEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-del-stat]');
  if (!btn) return;
  currentContentState.series.stats.splice(Number(btn.dataset.delStat), 1);
  renderSeriesStatsEditor();
});

function renderSeriesCategoryOptions() {
  const cats = currentContentState.series.categories || [];
  if (!seriesCatSelect) return;
  if (activeSeriesCategoryIdx >= cats.length) activeSeriesCategoryIdx = 0;
  seriesCatSelect.innerHTML = cats
    .map((cat, idx) => `<option value="${idx}">${escapeHtml(cat.id || `cat-${idx}`)} · ${escapeHtml(cat.title || 'Categoria')}</option>`)
    .join('');
  seriesCatSelect.value = String(activeSeriesCategoryIdx);
}

function renderSeriesLessonsEditor() {
  const cats = currentContentState.series.categories || [];
  const cat = cats[activeSeriesCategoryIdx];
  if (!cat) return;
  if (seriesCatTitleInput) seriesCatTitleInput.value = cat.title || '';

  const lessons = cat.lessons || [];
  if (lessonsCountEl) {
    lessonsCountEl.textContent = `${lessons.length} ${lessons.length === 1 ? 'card nesta categoria' : 'cards nesta categoria'}`;
  }
  if (!lessonsListEl) return;

  lessonsListEl.innerHTML = lessons
    .map(
      (lesson, idx) => `
        <div class="adm-item-card" data-lesson-idx="${idx}">
          <div class="adm-item-card-head">
            <strong class="adm-item-card-title">#${idx + 1} · ${escapeHtml(lesson.title || 'Projeto')}</strong>
            <div class="adm-item-controls">
              <button type="button" class="adm-order-btn" data-move-lesson="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Subir card">↑</button>
              <button type="button" class="adm-order-btn" data-move-lesson="${idx}:1" ${idx === lessons.length - 1 ? 'disabled' : ''} aria-label="Descer card">↓</button>
              <button type="button" class="adm-item-del" data-del-lesson="${idx}" aria-label="Remover card">×</button>
            </div>
          </div>
          <div class="adm-grid-3">
            <input type="text" class="adm-lesson-title" maxlength="90" value="${escapeHtml(lesson.title || '')}" placeholder="Projeto 01">
            <input type="text" class="adm-lesson-desc" maxlength="160" value="${escapeHtml(lesson.desc || '')}" placeholder="Descrição do projeto">
            <div class="adm-upload-row">
              <input type="text" class="adm-lesson-img" maxlength="240" value="${escapeHtml(lesson.img || '')}" placeholder="Capa opcional (vazio = card padrão)">
              <label class="adm-ghost-btn adm-upload-btn">Enviar<input type="file" accept=".png,.jpg,.jpeg,.webp" data-upload-selector=".adm-lesson-img" hidden></label>
            </div>
          </div>
        </div>
      `
    )
    .join('');
}

seriesCatSelect?.addEventListener('change', () => {
  activeSeriesCategoryIdx = Number(seriesCatSelect.value) || 0;
  renderSeriesLessonsEditor();
});

seriesCatTitleInput?.addEventListener('input', () => {
  const cat = currentContentState.series.categories?.[activeSeriesCategoryIdx];
  if (!cat) return;
  cat.title = seriesCatTitleInput.value.slice(0, 80);
  const opt = seriesCatSelect?.options[activeSeriesCategoryIdx];
  if (opt) opt.textContent = `${cat.id || `cat-${activeSeriesCategoryIdx}`} · ${cat.title || 'Categoria'}`;
});

addLessonBtn?.addEventListener('click', () => {
  const cat = currentContentState.series.categories?.[activeSeriesCategoryIdx];
  if (!cat) return;
  if (!Array.isArray(cat.lessons)) cat.lessons = [];
  if (cat.lessons.length >= 40) return;
  const nextNum = String(cat.lessons.length + 1).padStart(2, '0');
  cat.lessons.push({ title: `Projeto ${nextNum}`, desc: 'Descrição do projeto', img: '' });
  renderSeriesLessonsEditor();
});

lessonsListEl?.addEventListener('input', (e) => {
  const row = e.target.closest('[data-lesson-idx]');
  if (!row) return;
  const idx = Number(row.dataset.lessonIdx);
  const lesson = currentContentState.series.categories?.[activeSeriesCategoryIdx]?.lessons?.[idx];
  if (!lesson) return;
  if (e.target.classList.contains('adm-lesson-title')) {
    lesson.title = e.target.value.slice(0, 90);
    const titleEl = row.querySelector('.adm-item-card-title');
    if (titleEl) titleEl.textContent = `#${idx + 1} · ${lesson.title || 'Projeto'}`;
  } else if (e.target.classList.contains('adm-lesson-desc')) {
    lesson.desc = e.target.value.slice(0, 160);
  } else if (e.target.classList.contains('adm-lesson-img')) {
    lesson.img = e.target.value.slice(0, 240);
  }
});

lessonsListEl?.addEventListener('click', (e) => {
  const moveBtn = e.target.closest('[data-move-lesson]');
  if (moveBtn) {
    const [i, d] = moveBtn.dataset.moveLesson.split(':');
    const lessons = currentContentState.series.categories?.[activeSeriesCategoryIdx]?.lessons;
    moveItem(lessons, Number(i), Number(d));
    renderSeriesLessonsEditor();
    return;
  }
  const btn = e.target.closest('[data-del-lesson]');
  if (!btn) return;
  const idx = Number(btn.dataset.delLesson);
  currentContentState.series.categories?.[activeSeriesCategoryIdx]?.lessons?.splice(idx, 1);
  renderSeriesLessonsEditor();
});

/* ============ Editor Dinâmico: Vídeos Publicados ============ */
function updateProjectsSummaryStats(items) {
  const total = items.length;
  const withVideo = items.filter((p) => String(p?.videoUrl || '').trim()).length;
  const withThumb = items.filter((p) => String(p?.thumb || '').trim()).length;
  const featured = Math.min(6, total);

  const setStat = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(v);
  };
  setStat('adm-vid-stat-total', total);
  setStat('adm-vid-stat-video', withVideo);
  setStat('adm-vid-stat-thumb', withThumb);
  setStat('adm-vid-stat-featured', featured);
}

function renderProjectsCategoryFilters(items) {
  if (!projCatFiltersEl) return;
  const counts = { all: items.length };
  PROJECT_CATEGORIES.forEach((c) => {
    counts[c.slug] = 0;
  });
  items.forEach((p) => {
    const cat = normalizeProjectCategory(p?.category);
    counts[cat] = (counts[cat] || 0) + 1;
  });

  const filters = [{ slug: 'all', label: 'Todos' }, ...PROJECT_CATEGORIES];
  projCatFiltersEl.innerHTML = filters
    .map(
      ({ slug, label }) => `
        <button type="button" class="adm-vid-cat-btn ${activeProjCatFilter === slug ? 'is-active' : ''}" data-proj-cat-filter="${slug}">
          <span>${escapeHtml(label)}</span>
          <span class="adm-vid-cat-count">${counts[slug] || 0}</span>
        </button>
      `
    )
    .join('');
}

function getProjCatLabel(slug) {
  const found = PROJECT_CATEGORIES.find((c) => c.slug === slug);
  return found ? found.label : 'Vídeo';
}

function renderProjectsEditor() {
  const items = currentContentState.projects.items || [];
  updateProjectsSummaryStats(items);
  renderProjectsCategoryFilters(items);
  updateAdminCounters();

  if (!projectsListEl) return;
  projectsListEl.classList.toggle('adm-vid-grid', activeProjView === 'grid');
  projectsListEl.classList.toggle('adm-vid-list', activeProjView === 'list');

  const query = activeProjSearch.trim().toLowerCase();
  const filtered = items
    .map((proj, idx) => ({ proj, idx }))
    .filter(({ proj }) => {
      const normCat = normalizeProjectCategory(proj.category);
      proj.category = normCat;
      if (activeProjCatFilter !== 'all' && normCat !== activeProjCatFilter) return false;
      if (!query) return true;
      const hay = `${proj.title || ''} ${proj.slug || ''} ${proj.tools || ''} ${proj.description || ''}`.toLowerCase();
      return hay.includes(query);
    });

  if (!filtered.length) {
    projectsListEl.innerHTML = `
      <div class="adm-vid-empty">
        <strong>Nenhum vídeo encontrado neste filtro</strong>
        <p>${items.length ? 'Tente outra categoria ou limpe a busca para visualizar todos os vídeos publicados.' : 'Ainda não há vídeos publicados no portfólio.'}</p>
        <div class="adm-seed-actions">
          ${items.length ? '<button type="button" class="adm-ghost-btn" id="adm-proj-clear-filters">Limpar filtros</button>' : ''}
          <button type="button" class="adm-btn-red adm-btn-sm" data-quick-add-proj>+ Publicar vídeo</button>
        </div>
      </div>
    `;
    return;
  }

  projectsListEl.innerHTML = filtered
    .map(({ proj, idx }) => {
      const normCat = normalizeProjectCategory(proj.category);
      const catLabel = getProjCatLabel(normCat);
      const catOpts = PROJECT_CATEGORIES.map(
        ({ slug, label }) => `<option value="${slug}"${normCat === slug ? ' selected' : ''}>${label}</option>`
      ).join('');
      const slugVal = proj.slug || slugifyProject(proj.title, `projeto-${idx + 1}`);
      const projKey = proj.id || `proj-${idx}`;
      const isExpanded = expandedProjIds.has(projKey);
      const hasVideo = Boolean(String(proj.videoUrl || '').trim());
      const hasThumb = Boolean(String(proj.thumb || '').trim());

      let mediaMarkup = `
        <div class="adm-vid-ph">
          <span>${escapeHtml(catLabel)}</span>
          <strong>${escapeHtml(proj.title || 'Sem título')}</strong>
        </div>
      `;
      if (hasThumb) {
        mediaMarkup = `<img src="${escapeHtml(proj.thumb)}" alt="${escapeHtml(proj.title || 'Miniatura')}" loading="lazy">`;
      } else if (hasVideo) {
        mediaMarkup = `<video src="${escapeHtml(proj.videoUrl)}#t=0.5" muted playsinline preload="metadata"></video>`;
      }

      const statusBits = [
        idx < 6 ? 'Destaque Home' : `Posição #${idx + 1}`,
        catLabel,
        hasVideo ? 'Com vídeo' : 'Sem vídeo',
        `/projetos/${slugVal}`,
      ];

      return `
        <div class="adm-item-card adm-vid-card ${isExpanded ? '' : 'is-collapsed'}" data-proj-idx="${idx}" data-proj-key="${escapeHtml(projKey)}">
          <div class="adm-vid-top">
            <div class="adm-vid-thumb">${mediaMarkup}</div>
            <div class="adm-vid-head-info">
              <strong class="adm-item-card-title">#${idx + 1} · ${escapeHtml(proj.title || 'Projeto')}</strong>
              <p class="adm-vid-meta-line">${statusBits.map((b) => escapeHtml(b)).join(' · ')}</p>
              ${proj.tools ? `<p class="adm-vid-tools">${escapeHtml(proj.tools)}</p>` : ''}
            </div>
          </div>

          <div class="adm-vid-actions-bar">
            <div class="adm-item-controls">
              <button type="button" class="adm-order-btn adm-btn-wide" data-toggle-proj="${escapeHtml(projKey)}" aria-expanded="${String(isExpanded)}">${isExpanded ? 'Fechar edição' : 'Editar'}</button>
              <button type="button" class="adm-order-btn adm-btn-wide" data-pin-proj="${idx}" ${idx === 0 ? 'disabled' : ''} title="Colocar como #1 nos destaques da Home">Topo #1</button>
              <a class="adm-order-btn adm-btn-wide" href="/projetos/${encodeURIComponent(slugVal)}" target="_blank" rel="noopener">Abrir ↗</a>
              <button type="button" class="adm-order-btn adm-btn-wide" data-dup-proj="${idx}">Duplicar</button>
            </div>
            <div class="adm-item-controls">
              <button type="button" class="adm-order-btn" data-move-proj="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Subir vídeo">↑</button>
              <button type="button" class="adm-order-btn" data-move-proj="${idx}:1" ${idx === items.length - 1 ? 'disabled' : ''} aria-label="Descer vídeo">↓</button>
              <button type="button" class="adm-item-del" data-del-proj="${idx}" aria-label="Excluir vídeo">×</button>
            </div>
          </div>

          <div class="adm-item-body adm-vid-fields">
            <div class="adm-grid-2">
              <div class="adm-field"><label>Título do vídeo / projeto</label><input type="text" class="adm-proj-title" maxlength="90" value="${escapeHtml(proj.title || '')}"></div>
              <div class="adm-field"><label>Endereço (slug)</label><input type="text" class="adm-proj-slug" maxlength="64" value="${escapeHtml(slugVal)}" placeholder="projeto-01"></div>
              <div class="adm-field"><label>Categoria</label><select class="adm-proj-cat">${catOpts}</select></div>
              <div class="adm-field"><label>Ferramentas</label><input type="text" class="adm-proj-tools" maxlength="120" value="${escapeHtml(proj.tools || '')}" placeholder="After Effects · Premiere Pro"></div>
            </div>
            <div class="adm-field"><label>Descrição</label><textarea class="adm-proj-desc" maxlength="260">${escapeHtml(proj.description || '')}</textarea></div>
            <div class="adm-grid-3">
              <div class="adm-field">
                <label>Thumbnail (capa opcional)</label>
                <div class="adm-upload-row">
                  <input type="text" class="adm-proj-thumb" maxlength="300" value="${escapeHtml(proj.thumb || '')}" placeholder="Opcional (/uploads/... ou URL)">
                  <label class="adm-ghost-btn adm-upload-btn">Enviar<input type="file" accept=".png,.jpg,.jpeg,.webp" data-upload-selector=".adm-proj-thumb" hidden></label>
                </div>
              </div>
              <div class="adm-field">
                <label>Vídeo preview (link ou upload .mp4)</label>
                <div class="adm-upload-row">
                  <input type="text" class="adm-proj-video" maxlength="300" value="${escapeHtml(proj.videoUrl || '')}" placeholder="/media/prompt.mp4">
                  <label class="adm-ghost-btn adm-upload-btn">Enviar<input type="file" accept=".mp4,.webm,.mov" data-upload-selector=".adm-proj-video" hidden></label>
                </div>
              </div>
              <div class="adm-field"><label>Link do botão de ação</label><input type="text" class="adm-proj-link" maxlength="300" value="${escapeHtml(proj.link || '/contato')}" placeholder="/contato ou https://..."></div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function addNewProjectItem() {
  const items = currentContentState.projects.items;
  if (items.length >= 40) return;
  const nextNum = String(items.length + 1).padStart(2, '0');
  const id = `proj-${Date.now()}`;
  const defaultCat = activeProjCatFilter !== 'all' ? activeProjCatFilter : 'motion';
  items.unshift({
    id,
    slug: `projeto-${nextNum}`,
    title: `Novo Vídeo ${nextNum}`,
    description: 'Descrição do projeto e detalhes da edição.',
    category: defaultCat,
    tools: 'After Effects · Premiere Pro',
    thumb: '',
    videoUrl: '',
    link: '/contato',
  });
  expandedProjIds.add(id);
  activeProjSearch = '';
  if (projSearchInputEl) projSearchInputEl.value = '';
  renderProjectsEditor();
  markSectionDirty('projects');
  updateActiveTabControlsBar();
}

addProjectBtn?.addEventListener('click', addNewProjectItem);

projCatFiltersEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-proj-cat-filter]');
  if (!btn) return;
  activeProjCatFilter = btn.dataset.projCatFilter || 'all';
  renderProjectsEditor();
});

projSearchInputEl?.addEventListener('input', () => {
  activeProjSearch = projSearchInputEl.value || '';
  renderProjectsEditor();
});

document.querySelectorAll('[data-proj-view]').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeProjView = btn.dataset.projView === 'list' ? 'list' : 'grid';
    document.querySelectorAll('[data-proj-view]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    renderProjectsEditor();
  });
});

projectsListEl?.addEventListener('input', (e) => {
  const card = e.target.closest('[data-proj-idx]');
  if (!card) return;
  const idx = Number(card.dataset.projIdx);
  const item = currentContentState.projects.items?.[idx];
  if (!item) return;
  const t = e.target;
  if (t.classList.contains('adm-proj-title')) item.title = t.value.slice(0, 90);
  else if (t.classList.contains('adm-proj-slug')) item.slug = slugifyProject(t.value, `projeto-${idx + 1}`);
  else if (t.classList.contains('adm-proj-cat')) item.category = t.value;
  else if (t.classList.contains('adm-proj-tools')) item.tools = t.value.slice(0, 120);
  else if (t.classList.contains('adm-proj-desc')) item.description = t.value.slice(0, 260);
  else if (t.classList.contains('adm-proj-thumb')) item.thumb = t.value.slice(0, 300);
  else if (t.classList.contains('adm-proj-video')) item.videoUrl = t.value.slice(0, 300);
  else if (t.classList.contains('adm-proj-link')) item.link = t.value.slice(0, 300);

  const titleEl = card.querySelector('.adm-item-card-title');
  if (titleEl) titleEl.textContent = `#${idx + 1} · ${item.title || 'Projeto'}`;
  const metaEl = card.querySelector('.adm-vid-meta-line');
  if (metaEl) {
    const slugVal = item.slug || slugifyProject(item.title, `projeto-${idx + 1}`);
    const catLabel = getProjCatLabel(normalizeProjectCategory(item.category));
    const hasVideo = Boolean(String(item.videoUrl || '').trim());
    metaEl.textContent = [idx < 6 ? 'Destaque Home' : `Posição #${idx + 1}`, catLabel, hasVideo ? 'Com vídeo' : 'Sem vídeo', `/projetos/${slugVal}`].join(' · ');
  }
  updateProjectsSummaryStats(currentContentState.projects.items || []);
});

projectsListEl?.addEventListener('change', (e) => {
  const card = e.target.closest('[data-proj-idx]');
  if (!card || !e.target.classList.contains('adm-proj-cat')) return;
  const idx = Number(card.dataset.projIdx);
  if (currentContentState.projects.items?.[idx]) {
    currentContentState.projects.items[idx].category = e.target.value;
    renderProjectsEditor();
    markSectionDirty('projects');
  }
});

projectsListEl?.addEventListener('click', (e) => {
  if (e.target.closest('#adm-proj-clear-filters')) {
    activeProjCatFilter = 'all';
    activeProjSearch = '';
    if (projSearchInputEl) projSearchInputEl.value = '';
    renderProjectsEditor();
    return;
  }
  if (e.target.closest('[data-quick-add-proj]')) {
    addNewProjectItem();
    return;
  }
  const toggleBtn = e.target.closest('[data-toggle-proj]');
  if (toggleBtn) {
    const key = toggleBtn.dataset.toggleProj;
    if (expandedProjIds.has(key)) expandedProjIds.delete(key);
    else expandedProjIds.add(key);
    renderProjectsEditor();
    updateActiveTabControlsBar();
    return;
  }
  const pinBtn = e.target.closest('[data-pin-proj]');
  if (pinBtn) {
    const idx = Number(pinBtn.dataset.pinProj);
    const items = currentContentState.projects.items;
    if (idx > 0 && idx < items.length) {
      const [item] = items.splice(idx, 1);
      items.unshift(item);
      renderProjectsEditor();
      markSectionDirty('projects');
    }
    return;
  }
  const dupBtn = e.target.closest('[data-dup-proj]');
  if (dupBtn) {
    const idx = Number(dupBtn.dataset.dupProj);
    const items = currentContentState.projects.items;
    if (items.length >= 40 || !items[idx]) return;
    const orig = items[idx];
    const copyId = `proj-${Date.now()}`;
    items.splice(idx + 1, 0, {
      ...orig,
      id: copyId,
      title: `${orig.title || 'Projeto'} (Cópia)`.slice(0, 90),
      slug: `${orig.slug || 'projeto'}-copia`.slice(0, 64),
    });
    expandedProjIds.add(copyId);
    renderProjectsEditor();
    markSectionDirty('projects');
    return;
  }
  const moveBtn = e.target.closest('[data-move-proj]');
  if (moveBtn) {
    const [i, d] = moveBtn.dataset.moveProj.split(':');
    moveItem(currentContentState.projects.items, Number(i), Number(d));
    renderProjectsEditor();
    markSectionDirty('projects');
    return;
  }
  const delBtn = e.target.closest('[data-del-proj]');
  if (delBtn) {
    currentContentState.projects.items.splice(Number(delBtn.dataset.delProj), 1);
    renderProjectsEditor();
    markSectionDirty('projects');
  }
});

/* ============ Editor Dinâmico: Serviços ============ */
const SERVICE_ICON_OPTIONS = [
  ['film', 'Filme / Edição (film)'],
  ['sparkles', 'Motion / Estrelas (sparkles)'],
  ['palette', 'Design / Paleta (palette)'],
  ['wand', 'Efeitos / VFX (wand)'],
  ['video', 'Câmera / Vídeo (video)'],
  ['layers', 'Camadas / Arte (layers)'],
];

function renderServicesEditor() {
  const items = currentContentState.services.items || [];
  if (!servicesListEl) return;
  servicesListEl.innerHTML = items
    .map((srv, idx) => {
      const iconOpts = SERVICE_ICON_OPTIONS.map(
        ([k, lbl]) => `<option value="${k}"${srv.icon === k ? ' selected' : ''}>${lbl}</option>`
      ).join('');
      return `
        <div class="adm-item-card" data-srv-idx="${idx}">
          <div class="adm-item-card-head">
            <strong class="adm-item-card-title">#${idx + 1} · ${escapeHtml(srv.title || 'Serviço')}</strong>
            <div class="adm-item-controls">
              <button type="button" class="adm-order-btn" data-move-srv="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Subir serviço">↑</button>
              <button type="button" class="adm-order-btn" data-move-srv="${idx}:1" ${idx === items.length - 1 ? 'disabled' : ''} aria-label="Descer serviço">↓</button>
              <button type="button" class="adm-item-del" data-del-srv="${idx}" aria-label="Excluir serviço">×</button>
            </div>
          </div>
          <div class="adm-grid-4">
            <div class="adm-field"><label>Título do serviço</label><input type="text" class="adm-srv-title" maxlength="80" value="${escapeHtml(srv.title || '')}"></div>
            <div class="adm-field"><label>Ícone</label><select class="adm-srv-icon">${iconOpts}</select></div>
            <div class="adm-field"><label>Preço opcional</label><input type="text" class="adm-srv-price" maxlength="50" value="${escapeHtml(srv.price || '')}" placeholder="Sob consulta"></div>
            <div class="adm-field"><label>Selo</label><input type="text" class="adm-srv-badge" maxlength="50" value="${escapeHtml(srv.badge || '')}" placeholder="ENTREGA RÁPIDA"></div>
          </div>
          <div class="adm-field"><label>Descrição</label><textarea class="adm-srv-desc" maxlength="240">${escapeHtml(srv.description || '')}</textarea></div>
          <div class="adm-grid-3">
            <div class="adm-field"><label>Itens inclusos (vírgula)</label><input type="text" class="adm-srv-feats" maxlength="220" value="${escapeHtml(Array.isArray(srv.features) ? srv.features.join(', ') : '')}"></div>
            <div class="adm-field"><label>Texto do botão</label><input type="text" class="adm-srv-cta" maxlength="50" value="${escapeHtml(srv.ctaLabel || 'Pedir orçamento')}"></div>
            <div class="adm-field"><label>Link do botão</label><input type="text" class="adm-srv-href" maxlength="240" value="${escapeHtml(srv.ctaHref || '/contato')}" placeholder="Deixe /contato para abrir Discord"></div>
          </div>
        </div>
      `;
    })
    .join('');
}

addServiceBtn?.addEventListener('click', () => {
  const items = currentContentState.services.items;
  if (items.length >= 24) return;
  items.push({
    id: `srv-${Date.now()}`,
    title: 'Novo Serviço',
    description: 'Descrição do serviço de edição ou design.',
    icon: 'film',
    price: 'Sob consulta',
    badge: 'PERSONALIZADO',
    features: ['Entrega em alta qualidade', 'Suporte direto'],
    ctaLabel: 'Pedir orçamento',
    ctaHref: '/contato',
  });
  renderServicesEditor();
});

servicesListEl?.addEventListener('input', (e) => {
  const card = e.target.closest('[data-srv-idx]');
  if (!card) return;
  const idx = Number(card.dataset.srvIdx);
  const srv = currentContentState.services.items?.[idx];
  if (!srv) return;
  const t = e.target;
  if (t.classList.contains('adm-srv-title')) srv.title = t.value.slice(0, 80);
  else if (t.classList.contains('adm-srv-icon')) srv.icon = t.value;
  else if (t.classList.contains('adm-srv-price')) srv.price = t.value.slice(0, 50);
  else if (t.classList.contains('adm-srv-badge')) srv.badge = t.value.slice(0, 50);
  else if (t.classList.contains('adm-srv-desc')) srv.description = t.value.slice(0, 240);
  else if (t.classList.contains('adm-srv-feats')) {
    srv.features = t.value.split(',').map((f) => f.trim().slice(0, 70)).filter(Boolean).slice(0, 6);
  }
  else if (t.classList.contains('adm-srv-cta')) srv.ctaLabel = t.value.slice(0, 50);
  else if (t.classList.contains('adm-srv-href')) srv.ctaHref = t.value.slice(0, 240);

  const titleEl = card.querySelector('.adm-item-card-title');
  if (titleEl) titleEl.textContent = `#${idx + 1} · ${srv.title || 'Serviço'}`;
});

servicesListEl?.addEventListener('change', (e) => {
  const card = e.target.closest('[data-srv-idx]');
  if (!card || !e.target.classList.contains('adm-srv-icon')) return;
  const idx = Number(card.dataset.srvIdx);
  if (currentContentState.services.items?.[idx]) {
    currentContentState.services.items[idx].icon = e.target.value;
  }
});

servicesListEl?.addEventListener('click', (e) => {
  const moveBtn = e.target.closest('[data-move-srv]');
  if (moveBtn) {
    const [i, d] = moveBtn.dataset.moveSrv.split(':');
    moveItem(currentContentState.services.items, Number(i), Number(d));
    renderServicesEditor();
    return;
  }
  const delBtn = e.target.closest('[data-del-srv]');
  if (delBtn) {
    currentContentState.services.items.splice(Number(delBtn.dataset.delSrv), 1);
    renderServicesEditor();
  }
});

/* ============ Editor Dinâmico: Downloads / Plugins ============ */
function renderPluginsEditor() {
  const items = currentContentState.plugins.items || [];
  if (!pluginsListEl) return;
  pluginsListEl.innerHTML = items
    .map((item, idx) => {
      const normType = normalizeDownloadType(item.type, item.badge);
      item.type = normType;
      const typeOpts = DOWNLOAD_TYPES.map(
        ({ slug, label }) => `<option value="${slug}"${normType === slug ? ' selected' : ''}>${label}</option>`
      ).join('');
      const versions = Array.isArray(item.versions) ? item.versions : [];
      const versionsHtml = versions
        .map(
          (ver, vIdx) => `
            <div class="adm-ver-row" data-ver-idx="${vIdx}">
              <input type="text" class="adm-ver-tag" maxlength="24" value="${escapeHtml(ver.version || '')}" placeholder="v1.0">
              <input type="date" class="adm-ver-date" value="${escapeHtml((ver.date || '').slice(0, 10))}">
              <input type="text" class="adm-ver-size" maxlength="24" value="${escapeHtml(ver.size || '')}" placeholder="12 MB">
              <input type="text" class="adm-ver-notes" maxlength="140" value="${escapeHtml(ver.notes || '')}" placeholder="Notas da versão">
              <div class="adm-upload-row">
                <input type="text" class="adm-ver-file" maxlength="300" value="${escapeHtml(ver.fileUrl || '')}" placeholder="/uploads/...">
                <label class="adm-ghost-btn adm-upload-btn">Enviar<input type="file" accept=".zip,.rar,.7z,.ffx,.aep,.mogrt,.pdf" data-upload-selector=".adm-ver-file" hidden></label>
              </div>
              <button type="button" class="adm-item-del" data-del-ver="${idx}:${vIdx}" aria-label="Remover versão">×</button>
            </div>
          `
        )
        .join('');

      return `
        <div class="adm-item-card" data-plugin-idx="${idx}">
          <div class="adm-item-card-head">
            <strong class="adm-item-card-title">#${idx + 1} · ${escapeHtml(item.name || 'Item')}</strong>
            <div class="adm-item-controls">
              <button type="button" class="adm-order-btn" data-move-plugin="${idx}:-1" ${idx === 0 ? 'disabled' : ''} aria-label="Subir item">↑</button>
              <button type="button" class="adm-order-btn" data-move-plugin="${idx}:1" ${idx === items.length - 1 ? 'disabled' : ''} aria-label="Descer item">↓</button>
              <button type="button" class="adm-item-del" data-del-plugin="${idx}" aria-label="Remover item">×</button>
            </div>
          </div>
          <div class="adm-grid-4">
            <div class="adm-field"><label>Nome do item</label><input type="text" class="adm-plugin-name" maxlength="80" value="${escapeHtml(item.name || '')}"></div>
            <div class="adm-field"><label>Categoria / Tipo</label><select class="adm-plugin-type">${typeOpts}</select></div>
            <div class="adm-field"><label>Programa / Compatibilidade</label><input type="text" class="adm-plugin-program" maxlength="60" value="${escapeHtml(item.program || '')}" placeholder="After Effects · Premiere"></div>
            <div class="adm-field"><label>Versão atual</label><input type="text" class="adm-plugin-ver" maxlength="30" value="${escapeHtml(item.version || 'v1.0')}" placeholder="v1.0"></div>
          </div>
          <div class="adm-grid-4">
            <div class="adm-field"><label>Tamanho</label><input type="text" class="adm-plugin-size" maxlength="30" value="${escapeHtml(item.size || '')}" placeholder="14.2 MB"></div>
            <div class="adm-field"><label>Data de lançamento</label><input type="date" class="adm-plugin-date" value="${escapeHtml((item.date || '').slice(0, 10))}"></div>
            <div class="adm-field"><label>Downloads base</label><input type="number" min="0" max="999999" class="adm-plugin-downloads" value="${Number(item.downloadsCount) || 0}"></div>
            <div class="adm-field"><label>Selo curto</label><input type="text" class="adm-plugin-badge" maxlength="40" value="${escapeHtml(item.badge || 'PACK')}" placeholder="PACK · AE"></div>
          </div>
          <div class="adm-grid-2">
            <div class="adm-field"><label>Descrição curta</label><input type="text" class="adm-plugin-desc" maxlength="160" value="${escapeHtml(item.desc || '')}"></div>
            <div class="adm-field">
              <label>Arquivo atual (link ou upload)</label>
              <div class="adm-upload-row">
                <input type="text" class="adm-plugin-file" maxlength="300" value="${escapeHtml(item.fileUrl || '/contato')}" placeholder="Link ou /uploads/...">
                <label class="adm-ghost-btn adm-upload-btn">Enviar<input type="file" accept=".zip,.rar,.7z,.ffx,.aep,.mogrt,.pdf" data-upload-selector=".adm-plugin-file" hidden></label>
              </div>
            </div>
          </div>
          <div class="adm-ver-box">
            <div class="adm-row-between">
              <span class="adm-field-note">Histórico de versões (${versions.length})</span>
              <button type="button" class="adm-ghost-btn" data-add-ver="${idx}">+ Adicionar versão</button>
            </div>
            <div class="adm-ver-list">${versionsHtml || '<span class="adm-field-note">Nenhuma versão anterior cadastrada.</span>'}</div>
          </div>
        </div>
      `;
    })
    .join('');
}

addPluginBtn?.addEventListener('click', () => {
  const items = currentContentState.plugins.items;
  if (items.length >= 30) return;
  const today = new Date().toISOString().slice(0, 10);
  items.push({
    id: `dl-${Date.now()}`,
    name: 'Novo Pack / Recurso',
    type: 'pack',
    program: 'After Effects',
    version: 'v1.0',
    size: '18 MB',
    date: today,
    downloadsCount: 0,
    badge: 'PACK',
    desc: 'Descrição do pack ou recurso disponível para download.',
    fileUrl: '/contato',
    versions: [{ version: 'v1.0', date: today, size: '18 MB', notes: 'Lançamento inicial', fileUrl: '/contato' }],
  });
  renderPluginsEditor();
});

pluginsListEl?.addEventListener('input', (e) => {
  const card = e.target.closest('[data-plugin-idx]');
  if (!card) return;
  const idx = Number(card.dataset.pluginIdx);
  const item = currentContentState.plugins.items?.[idx];
  if (!item) return;
  const t = e.target;

  const verRow = t.closest('[data-ver-idx]');
  if (verRow) {
    const vIdx = Number(verRow.dataset.verIdx);
    const ver = item.versions?.[vIdx];
    if (!ver) return;
    if (t.classList.contains('adm-ver-tag')) ver.version = t.value.slice(0, 24);
    else if (t.classList.contains('adm-ver-date')) ver.date = t.value.slice(0, 20);
    else if (t.classList.contains('adm-ver-size')) ver.size = t.value.slice(0, 24);
    else if (t.classList.contains('adm-ver-notes')) ver.notes = t.value.slice(0, 140);
    else if (t.classList.contains('adm-ver-file')) ver.fileUrl = t.value.slice(0, 300);
    return;
  }

  if (t.classList.contains('adm-plugin-name')) item.name = t.value.slice(0, 80);
  else if (t.classList.contains('adm-plugin-type')) item.type = t.value;
  else if (t.classList.contains('adm-plugin-program')) item.program = t.value.slice(0, 60);
  else if (t.classList.contains('adm-plugin-ver')) item.version = t.value.slice(0, 30);
  else if (t.classList.contains('adm-plugin-size')) item.size = t.value.slice(0, 30);
  else if (t.classList.contains('adm-plugin-date')) item.date = t.value.slice(0, 20);
  else if (t.classList.contains('adm-plugin-downloads')) item.downloadsCount = Math.max(0, Number(t.value) || 0);
  else if (t.classList.contains('adm-plugin-badge')) item.badge = t.value.slice(0, 40);
  else if (t.classList.contains('adm-plugin-desc')) item.desc = t.value.slice(0, 160);
  else if (t.classList.contains('adm-plugin-file')) item.fileUrl = t.value.slice(0, 300);

  const titleEl = card.querySelector('.adm-item-card-title');
  if (titleEl) titleEl.textContent = `#${idx + 1} · ${item.name || 'Item'}`;
});

pluginsListEl?.addEventListener('change', (e) => {
  const card = e.target.closest('[data-plugin-idx]');
  if (!card || !e.target.classList.contains('adm-plugin-type')) return;
  const idx = Number(card.dataset.pluginIdx);
  if (currentContentState.plugins.items?.[idx]) {
    currentContentState.plugins.items[idx].type = e.target.value;
  }
});

pluginsListEl?.addEventListener('click', (e) => {
  const addVerBtn = e.target.closest('[data-add-ver]');
  if (addVerBtn) {
    const idx = Number(addVerBtn.dataset.addVer);
    const item = currentContentState.plugins.items?.[idx];
    if (!item) return;
    if (!Array.isArray(item.versions)) item.versions = [];
    if (item.versions.length >= 12) return;
    item.versions.unshift({
      version: item.version || 'v1.0',
      date: new Date().toISOString().slice(0, 10),
      size: item.size || '',
      notes: '',
      fileUrl: item.fileUrl || '/contato',
    });
    renderPluginsEditor();
    return;
  }
  const delVerBtn = e.target.closest('[data-del-ver]');
  if (delVerBtn) {
    const [i, v] = delVerBtn.dataset.delVer.split(':');
    currentContentState.plugins.items?.[Number(i)]?.versions?.splice(Number(v), 1);
    renderPluginsEditor();
    return;
  }
  const moveBtn = e.target.closest('[data-move-plugin]');
  if (moveBtn) {
    const [i, d] = moveBtn.dataset.movePlugin.split(':');
    moveItem(currentContentState.plugins.items, Number(i), Number(d));
    renderPluginsEditor();
    return;
  }
  const btn = e.target.closest('[data-del-plugin]');
  if (!btn) return;
  currentContentState.plugins.items.splice(Number(btn.dataset.delPlugin), 1);
  renderPluginsEditor();
});

/* ============ Coletores de Payload (alinhados às firestore.rules) ============ */
function collectBrandPayload() {
  const cleanLinks = (currentContentState.brand.footerLegalLinks || [])
    .slice(0, 8)
    .map((l) => ({
      label: String(l.label || '').trim().slice(0, 60),
      href: String(l.href || 'contato.html').trim().slice(0, 240) || 'contato.html',
    }))
    .filter((l) => l.label);

  return {
    siteName: val('brand-site-name').trim().slice(0, 60) || CONTENT_DEFAULTS.brand.siteName,
    ownerHeadline: val('brand-owner-headline').trim().slice(0, 120) || CONTENT_DEFAULTS.brand.ownerHeadline,
    ownerSubtitle: val('brand-owner-sub').trim().slice(0, 160) || CONTENT_DEFAULTS.brand.ownerSubtitle,
    logoUrl: val('brand-logo-url').trim().slice(0, 2000),
    logoMarkUrl: val('brand-mark-url').trim().slice(0, 2000),
    faviconUrl: val('brand-favicon-url').trim().slice(0, 2000),
    customNoMark: !val('brand-mark-url').trim(),
    customNoFavicon: !val('brand-favicon-url').trim(),
    accentColor: normalizeHex(val('brand-accent-hex'), CONTENT_DEFAULTS.brand.accentColor),
    footerTagline: val('brand-footer-tag').trim().slice(0, 160),
    footerCopyright: val('brand-footer-copy').trim().slice(0, 160),
    footerLegalLinks: cleanLinks,
    metaTitle: val('brand-meta-title').trim().slice(0, 120),
    metaDescription: val('brand-meta-desc').trim().slice(0, 320),
    ogImage: val('brand-og-image').trim().slice(0, 2000),
  };
}

function collectNavigationPayload() {
  const cleanItems = (currentContentState.navigation.items || [])
    .slice(0, 10)
    .map((item, idx) => ({
      id: String(item.id || `nav-${idx}`).trim().slice(0, 40),
      label: String(item.label || '').trim().slice(0, 40),
      href: String(item.href || 'index.html').trim().slice(0, 240) || 'index.html',
      visible: item.visible !== false,
    }))
    .filter((item) => item.label);

  return {
    items: cleanItems.length ? cleanItems : cloneContentDefaults().navigation.items,
    ctaLabel: val('nav-cta-label').trim().slice(0, 60),
    ctaHref: val('nav-cta-href').trim().slice(0, 300),
    searchPlaceholder: val('nav-search-ph').trim().slice(0, 80),
  };
}

function collectHeroPayload() {
  const cleanSlides = (currentContentState.hero.slides || [])
    .slice(0, 8)
    .map((s, idx) => ({
      id: String(s.id || `slide-${idx}`).trim().slice(0, 40),
      kicker: String(s.kicker || '').trim().slice(0, 60),
      title: String(s.title || `Slide ${idx + 1}`).trim().slice(0, 90),
      meta: Array.isArray(s.meta) ? s.meta.map((m) => String(m || '').trim().slice(0, 40)).filter(Boolean).slice(0, 6) : [],
      destaqueLabel: String(s.destaqueLabel || '').trim().slice(0, 60),
      desc: String(s.desc || '').trim().slice(0, 260),
      videoSrc: String(s.videoSrc || '').trim().slice(0, 300),
      imageSrc: String(s.imageSrc || '').trim().slice(0, 300),
      tabLabel: String(s.tabLabel || s.title || `Slide ${idx + 1}`).trim().slice(0, 60),
      ctaPrimaryLabel: String(s.ctaPrimaryLabel || '').trim().slice(0, 60),
      ctaPrimaryHref: String(s.ctaPrimaryHref || '').trim().slice(0, 240),
      ctaSecondaryLabel: String(s.ctaSecondaryLabel || '').trim().slice(0, 60),
      ctaSecondaryHref: String(s.ctaSecondaryHref || '').trim().slice(0, 240),
    }));

  return {
    slides: cleanSlides.length ? cleanSlides : cloneContentDefaults().hero.slides,
    ctaPrimaryLabel: val('hero-cta1-label').trim().slice(0, 60),
    ctaPrimaryHref: val('hero-cta1-href').trim().slice(0, 300),
    ctaSecondaryLabel: val('hero-cta2-label').trim().slice(0, 60),
    ctaSecondaryHref: val('hero-cta2-href').trim().slice(0, 300),
    spotlightKicker: val('hero-spot-kicker').trim().slice(0, 40),
    spotlightTitle: val('hero-spot-title').trim().slice(0, 80),
    spotlightText: val('hero-spot-text').trim().slice(0, 240),
    spotlightCta: val('hero-spot-cta').trim().slice(0, 60),
    spotlightHref: val('hero-spot-href').trim().slice(0, 300),
  };
}

function collectSeriesPayload() {
  const cleanStats = (currentContentState.series.stats || [])
    .slice(0, 8)
    .map((st) => ({
      value: String(st?.value || '').trim().slice(0, 40),
      label: String(st?.label || '').trim().slice(0, 80),
    }))
    .filter((st) => st.value || st.label);

  const cats = (currentContentState.series.categories || [])
    .slice(0, 20)
    .map((cat, idx) => ({
      id: String(cat.id || `cat-${idx}`).trim().slice(0, 40) || `cat-${idx}`,
      title: String(cat.title || 'Categoria').trim().slice(0, 80) || 'Categoria',
      lessons: (cat.lessons || [])
        .slice(0, 40)
        .map((lesson, lIdx) => ({
          title: String(lesson.title || `Projeto ${String(lIdx + 1).padStart(2, '0')}`).trim().slice(0, 90),
          desc: String(lesson.desc || 'Descrição do projeto').trim().slice(0, 160),
          img: String(lesson.img || '').trim().slice(0, 240),
        })),
    }));

  return {
    featuredRowTitle: val('series-featured-title').trim().slice(0, 60),
    highlightsTitle: val('series-highlights-title').trim().slice(0, 60),
    highlightsCta: val('series-highlights-cta').trim().slice(0, 60),
    stats: cleanStats,
    categories: cats.length ? cats : cloneContentDefaults().series.categories,
  };
}

function collectProjectsPayload() {
  const cleanItems = (currentContentState.projects.items || [])
    .slice(0, 40)
    .map((proj, idx) => {
      const title = String(proj.title || '').trim().slice(0, 90);
      return {
        id: String(proj.id || `proj-${idx}`).trim().slice(0, 40),
        slug: slugifyProject(proj.slug || title, `projeto-${idx + 1}`),
        title,
        description: String(proj.description || '').trim().slice(0, 260),
        category: normalizeProjectCategory(proj.category),
        tools: String(proj.tools || '').trim().slice(0, 120),
        thumb: String(proj.thumb || '').trim().slice(0, 300),
        videoUrl: String(proj.videoUrl || '').trim().slice(0, 300),
        link: String(proj.link || '/contato').trim().slice(0, 300),
      };
    })
    .filter((proj) => proj.title);

  return {
    heroTitle: val('projects-hero-title').trim().slice(0, 120),
    heroSubtitle: val('projects-hero-sub').trim().slice(0, 320),
    items: cleanItems,
  };
}

function collectServicesPayload() {
  const cleanItems = (currentContentState.services.items || [])
    .slice(0, 24)
    .map((srv, idx) => ({
      id: String(srv.id || `srv-${idx}`).trim().slice(0, 40),
      title: String(srv.title || '').trim().slice(0, 80),
      description: String(srv.description || '').trim().slice(0, 240),
      icon: String(srv.icon || 'film').trim().slice(0, 30),
      price: String(srv.price || '').trim().slice(0, 50),
      badge: String(srv.badge || '').trim().slice(0, 50),
      features: Array.isArray(srv.features) ? srv.features.map((f) => String(f || '').trim().slice(0, 70)).filter(Boolean).slice(0, 6) : [],
      ctaLabel: String(srv.ctaLabel || 'Pedir orçamento').trim().slice(0, 50),
      ctaHref: String(srv.ctaHref || '').trim().slice(0, 240),
    }))
    .filter((srv) => srv.title);

  return {
    heroTitle: val('services-hero-title').trim().slice(0, 120),
    heroSubtitle: val('services-hero-sub').trim().slice(0, 320),
    bannerHeadline: val('services-banner-head').trim().slice(0, 160),
    bannerSub: val('services-banner-sub').trim().slice(0, 260),
    bannerCtaLabel: val('services-banner-cta-label').trim().slice(0, 60),
    bannerCtaHref: val('services-banner-cta-href').trim().slice(0, 300),
    items: cleanItems,
  };
}

function collectPluginsPayload() {
  const cleanItems = (currentContentState.plugins.items || [])
    .slice(0, 30)
    .map((item, idx) => ({
      id: String(item.id || `dl-${idx}`).trim().slice(0, 40),
      name: String(item.name || '').trim().slice(0, 80),
      type: normalizeDownloadType(item.type, item.badge),
      program: String(item.program || 'Qualquer editor').trim().slice(0, 60),
      version: String(item.version || 'v1.0').trim().slice(0, 30),
      size: String(item.size || '').trim().slice(0, 30),
      date: String(item.date || '').trim().slice(0, 20),
      downloadsCount: Math.max(0, Number(item.downloadsCount) || 0),
      badge: String(item.badge || 'PACK').trim().slice(0, 40),
      desc: String(item.desc || '').trim().slice(0, 160),
      fileUrl: String(item.fileUrl || '/contato').trim().slice(0, 300),
      versions: (Array.isArray(item.versions) ? item.versions : [])
        .slice(0, 12)
        .map((v) => ({
          version: String(v?.version || '').trim().slice(0, 24),
          date: String(v?.date || '').trim().slice(0, 20),
          size: String(v?.size || '').trim().slice(0, 24),
          notes: String(v?.notes || '').trim().slice(0, 140),
          fileUrl: String(v?.fileUrl || item.fileUrl || '/contato').trim().slice(0, 300),
        }))
        .filter((v) => v.version),
    }))
    .filter((item) => item.name);

  return {
    modalTitle: val('plugins-modal-title').trim().slice(0, 120),
    modalSubtitle: val('plugins-modal-sub').trim().slice(0, 300),
    modalPrimaryCta: val('plugins-modal-cta').trim().slice(0, 80),
    modalPrimaryHref: val('plugins-modal-href').trim().slice(0, 300),
    cardBadge: val('plugins-card-badge').trim().slice(0, 60),
    cardTitle: val('plugins-card-title').trim().slice(0, 100),
    cardDesc: val('plugins-card-desc').trim().slice(0, 300),
    items: cleanItems,
  };
}

function collectPlanosPayload() {
  const padraoPrice = val('planos-padrao-price').trim().slice(0, 40);
  const premiumPrice = val('planos-premium-price').trim().slice(0, 40);
  return {
    packSubtitle: val('planos-pack-sub').trim().slice(0, 80),
    packDescription: val('planos-pack-desc').trim().slice(0, 320),
    packPrimaryCta: val('planos-pack-cta1').trim().slice(0, 60),
    packPrimaryHref: val('planos-pack-cta1-href').trim().slice(0, 300),
    packSecondaryCta: val('planos-pack-cta2').trim().slice(0, 60),
    packSecondaryHref: val('planos-pack-cta2-href').trim().slice(0, 300),
    padraoLabel: val('planos-padrao-label').trim().slice(0, 60),
    padraoPrice,
    premiumLabel: val('planos-premium-label').trim().slice(0, 60),
    premiumPrice,
    normalPrice: premiumPrice,
    normalTag: val('planos-normal-tag').trim().slice(0, 80),
    pixPrice: padraoPrice,
    pixTag: val('planos-pix-tag').trim().slice(0, 80),
    ctaLabel: val('planos-cta-label').trim().slice(0, 60),
    ctaHref: val('planos-cta-href').trim().slice(0, 300),
    bottomHeadline: val('planos-bottom-head').trim().slice(0, 120),
    bottomCtaLabel: val('planos-bottom-cta').trim().slice(0, 60),
  };
}

function collectLinksPayload() {
  return {
    discordUrl: val('links-discord-url').trim().slice(0, 300),
    discordHandle: val('links-discord-handle').trim().slice(0, 80),
    instagramUrl: val('links-insta-url').trim().slice(0, 300),
    instagramHandle: val('links-insta-handle').trim().slice(0, 80),
    linkedinUrl: val('links-linkedin-url').trim().slice(0, 300),
    linkedinHandle: val('links-linkedin-handle').trim().slice(0, 80),
    githubUrl: val('links-github-url').trim().slice(0, 300),
    githubHandle: val('links-github-handle').trim().slice(0, 80),
    youtubeUrl: val('links-yt-url').trim().slice(0, 300),
    email: val('links-email').trim().slice(0, 120),
    channelUrl: val('links-ch-url').trim().slice(0, 300),
    channelTitle: val('links-ch-title').trim().slice(0, 80),
    channelDesc: val('links-ch-desc').trim().slice(0, 240),
  };
}

function collectAllDrafts() {
  return {
    brand: { section: 'brand', ...collectBrandPayload() },
    navigation: { section: 'navigation', ...collectNavigationPayload() },
    hero: { section: 'hero', ...collectHeroPayload() },
    series: { section: 'series', ...collectSeriesPayload() },
    timeline: { section: 'timeline', ...timelineController.collectPayload() },
    projects: { section: 'projects', ...collectProjectsPayload() },
    services: { section: 'services', ...collectServicesPayload() },
    plugins: { section: 'plugins', ...collectPluginsPayload() },
    planos: { section: 'planos', ...collectPlanosPayload() },
    links: { section: 'links', ...collectLinksPayload() },
  };
}

/* ============ Pré-visualização antes de publicar ============ */
function loadPreviewIframe(page) {
  if (!previewIframe) return;
  const safePage = ['/', '/projetos', '/servicos', '/downloads', '/comunidade', '/contato'].includes(page)
    ? page
    : '/';
  previewIframe.src = `${safePage}?preview=1&_t=${Date.now()}`;
}

function openPreviewModal() {
  try {
    const draft = collectAllDrafts();
    localStorage.setItem(PREVIEW_DRAFT_KEY, JSON.stringify(draft));
  } catch (err) {
    console.warn('Não foi possível salvar rascunho no localStorage:', err);
  }
  if (!previewModalEl) return;
  previewModalEl.hidden = false;
  document.body.style.overflow = 'hidden';
  loadPreviewIframe(previewPageSelect?.value || '/');
}

function closePreviewModal() {
  if (!previewModalEl) return;
  previewModalEl.hidden = true;
  if (previewIframe) previewIframe.src = 'about:blank';
  document.body.style.overflow = '';
}

document.getElementById('adm-preview-btn')?.addEventListener('click', openPreviewModal);
document.querySelectorAll('[data-trigger-preview]').forEach((btn) => {
  btn.addEventListener('click', openPreviewModal);
});

previewPageSelect?.addEventListener('change', () => {
  loadPreviewIframe(previewPageSelect.value);
});

document.querySelectorAll('[data-preview-device]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const isMob = btn.dataset.previewDevice === 'mobile';
    document.querySelectorAll('[data-preview-device]').forEach((b) => {
      b.classList.toggle('is-active', b === btn);
    });
    previewIframe?.classList.toggle('is-mobile', isMob);
  });
});

previewModalEl?.addEventListener('click', (e) => {
  if (e.target === previewModalEl || e.target.closest('[data-close-modal]')) {
    closePreviewModal();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && previewModalEl && !previewModalEl.hidden) {
    closePreviewModal();
  }
});

/* ============ Persistência no Firestore ============ */
async function saveSectionDoc(sectionId, payload, btn, feedbackEl, tabKey = activeContentTab) {
  const user = auth.currentUser;
  if (!user?.uid || !isVerifiedGoogleUserClient(user) || !canEditSiteContent()) {
    showFeedback(feedbackEl, 'Acesso negado: apenas contas Dono ou Admin podem editar o site.', true);
    return false;
  }
  setBtnBusy(btn, true);
  setBtnBusy(topbarPublishBtn, true);
  hideFeedback(feedbackEl);

  const docData = {
    ...payload,
    section: sectionId,
    atualizadoEm: serverTimestamp(),
    atualizadoPor: user.uid,
  };

  const path = `content/${sectionId}`;
  try {
    await setDoc(doc(db, 'content', sectionId), docData);
    remoteSectionSet.add(sectionId);
    renderSeedBadges();
    clearSectionDirty(tabKey);
    if (sectionId === 'brand' && payload?.accentColor) {
      applyAccentLive(payload.accentColor, { persist: true });
    }
    updateAdminCounters();
    updateActiveTabControlsBar();
    try {
      localStorage.setItem(CONTENT_VERSION_KEY, String(Date.now()));
    } catch {
      // ignora restrição de storage
    }
    showFeedback(feedbackEl, `Seção "${SECTION_META[tabKey]?.title || sectionId}" publicada com sucesso!`);
    return true;
  } catch (error) {
    showFeedback(feedbackEl, 'Erro ao publicar no Firestore. Confira as regras e sua conta Google.', true);
    handleFirestoreError(error, OperationType.WRITE, path);
    return false;
  } finally {
    setBtnBusy(btn, false);
    setBtnBusy(topbarPublishBtn, false);
  }
}

document.getElementById('adm-form-brand')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = collectBrandPayload();
  currentContentState.brand = { ...currentContentState.brand, ...payload };
  await saveSectionDoc(
    'brand',
    payload,
    document.getElementById('adm-save-brand'),
    document.getElementById('adm-feedback-brand'),
    'brand'
  );
});

document.getElementById('adm-form-navigation')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const navPayload = collectNavigationPayload();
  currentContentState.navigation = { ...currentContentState.navigation, ...navPayload };

  await saveSectionDoc(
    'navigation',
    navPayload,
    document.getElementById('adm-save-navigation'),
    document.getElementById('adm-feedback-navigation'),
    'navigation'
  );
});

document.getElementById('adm-form-footer')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const brandPayload = collectBrandPayload();
  currentContentState.brand = { ...currentContentState.brand, ...brandPayload };

  await saveSectionDoc(
    'brand',
    brandPayload,
    document.getElementById('adm-save-footer'),
    document.getElementById('adm-feedback-footer'),
    'footer'
  );
});

document.getElementById('adm-form-hero')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = collectHeroPayload();
  currentContentState.hero = { ...currentContentState.hero, ...payload };
  await saveSectionDoc(
    'hero',
    payload,
    document.getElementById('adm-save-hero'),
    document.getElementById('adm-feedback-hero'),
    'hero'
  );
});

document.getElementById('adm-form-series')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = collectSeriesPayload();
  currentContentState.series = { ...currentContentState.series, ...payload };
  await saveSectionDoc(
    'series',
    payload,
    document.getElementById('adm-save-series'),
    document.getElementById('adm-feedback-series'),
    'series'
  );
});

document.getElementById('adm-form-projects')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = collectProjectsPayload();
  currentContentState.projects = { ...currentContentState.projects, ...payload };
  await saveSectionDoc(
    'projects',
    payload,
    document.getElementById('adm-save-projects'),
    document.getElementById('adm-feedback-projects'),
    'projects'
  );
});

document.getElementById('adm-form-timeline')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = timelineController.collectPayload();
  currentContentState.timeline = { ...currentContentState.timeline, ...payload };
  await saveSectionDoc(
    'timeline',
    payload,
    document.getElementById('adm-save-timeline'),
    document.getElementById('adm-feedback-timeline'),
    'timeline'
  );
});

document.getElementById('adm-form-services')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = collectServicesPayload();
  currentContentState.services = { ...currentContentState.services, ...payload };
  await saveSectionDoc(
    'services',
    payload,
    document.getElementById('adm-save-services'),
    document.getElementById('adm-feedback-services'),
    'services'
  );
});

document.getElementById('adm-form-plugins')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = collectPluginsPayload();
  currentContentState.plugins = { ...currentContentState.plugins, ...payload };
  await saveSectionDoc(
    'plugins',
    payload,
    document.getElementById('adm-save-plugins'),
    document.getElementById('adm-feedback-plugins'),
    'plugins'
  );
});

document.getElementById('adm-form-planos')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = collectPlanosPayload();
  currentContentState.planos = { ...currentContentState.planos, ...payload };
  await saveSectionDoc(
    'planos',
    payload,
    document.getElementById('adm-save-planos'),
    document.getElementById('adm-feedback-planos'),
    'planos'
  );
});

document.getElementById('adm-form-links')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = collectLinksPayload();
  currentContentState.links = { ...currentContentState.links, ...payload };
  await saveSectionDoc(
    'links',
    payload,
    document.getElementById('adm-save-links'),
    document.getElementById('adm-feedback-links'),
    'links'
  );
});

/* ============ Seed Handlers ============ */
seedBtn?.addEventListener('click', async () => {
  setBtnBusy(seedBtn, true);
  hideFeedback(seedFeedbackEl);
  try {
    const res = await seedContentCollection({ overwrite: false });
    await loadContentSections();
    if (res.created.length) {
      showFeedback(seedFeedbackEl, `Seed concluído! Seções criadas: ${res.created.join(', ')}.`);
    } else {
      showFeedback(seedFeedbackEl, `Todas as ${CONTENT_SECTION_IDS.length} seções já estavam populadas no Firestore.`);
    }
  } catch (err) {
    showFeedback(seedFeedbackEl, err?.message || 'Erro ao executar o seed.', true);
  } finally {
    setBtnBusy(seedBtn, false);
  }
});

seedResetBtn?.addEventListener('click', async () => {
  if (!resetConfirmArmed) {
    resetConfirmArmed = true;
    seedResetBtn.textContent = 'Confirmar restauração?';
    setTimeout(() => {
      resetConfirmArmed = false;
      seedResetBtn.textContent = 'Restaurar padrões';
    }, 4000);
    return;
  }
  resetConfirmArmed = false;
  seedResetBtn.textContent = 'Restaurar padrões';
  setBtnBusy(seedResetBtn, true);
  hideFeedback(seedFeedbackEl);
  try {
    await seedContentCollection({ overwrite: true });
    await loadContentSections();
    showFeedback(seedFeedbackEl, `Conteúdo padrão hi_kaleb restaurado em todas as ${CONTENT_SECTION_IDS.length} seções.`);
  } catch (err) {
    showFeedback(seedFeedbackEl, err?.message || 'Erro ao restaurar padrões.', true);
  } finally {
    setBtnBusy(seedResetBtn, false);
  }
});

refreshOverviewBtn?.addEventListener('click', async () => {
  refreshOverviewBtn.disabled = true;
  try {
    await Promise.all([loadOverviewData(), loadContentSections()]);
  } finally {
    refreshOverviewBtn.disabled = false;
  }
});

/* ============ Equipe, Convites por Gmail & Administradores ============ */
function makeInviteId(email) {
  const clean = String(email || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 90);
  return `inv_${clean || Date.now()}`;
}

function applyRoleUiPermissions() {
  const canEdit = canEditSiteContent();
  if (navEditorGroupEl) navEditorGroupEl.hidden = !canEdit;
  if (seedCardEl) seedCardEl.hidden = !canEdit;
  if (inviteCardEl) inviteCardEl.hidden = !currentAuthContext.isOwner;
  document.querySelectorAll('#adm-panel-overview [data-adm-jump]').forEach((btn) => {
    btn.hidden = !canEdit;
  });
  if (!canEdit) {
    const activePanel = document.querySelector('[data-adm-panel="content"]');
    if (activePanel && !activePanel.hidden) {
      switchAdmTab('overview');
    }
  }
}

function renderInvitesTable() {
  if (!invitesTbodyEl) return;
  if (!currentAuthContext.isOwner) {
    invitesTbodyEl.innerHTML = '<tr><td colspan="6" class="adm-empty-cell">Somente contas Dono podem visualizar e gerenciar convites da equipe.</td></tr>';
    return;
  }
  if (!cachedInvitesRows.length) {
    invitesTbodyEl.innerHTML = '<tr><td colspan="6" class="adm-empty-cell">Nenhum Gmail convidado ainda. Use o formulário acima para autorizar alguém.</td></tr>';
    return;
  }

  invitesTbodyEl.innerHTML = cachedInvitesRows
    .map((inv) => {
      const role = inv.role === 'admin' ? 'admin' : 'moderador';
      const active = inv.active !== false;
      const tag = inv.roleLabel || defaultRoleLabel(role);
      return `
        <tr data-invite-id="${escapeHtml(inv.id)}">
          <td><strong>${escapeHtml(inv.email || '—')}</strong></td>
          <td>
            <select class="adm-inv-role" aria-label="Cargo de ${escapeHtml(inv.email || '')}">
              <option value="moderador"${role === 'moderador' ? ' selected' : ''}>Moderador</option>
              <option value="admin"${role === 'admin' ? ' selected' : ''}>Admin</option>
            </select>
          </td>
          <td>
            <input type="text" class="adm-inv-tag" maxlength="40" value="${escapeHtml(tag)}" placeholder="${escapeHtml(defaultRoleLabel(role))}" aria-label="Tag de ${escapeHtml(inv.email || '')}">
          </td>
          <td>
            <input type="text" class="adm-inv-nota" maxlength="160" value="${escapeHtml(inv.nota || '')}" placeholder="Observação" aria-label="Nota de ${escapeHtml(inv.email || '')}">
          </td>
          <td>
            <button type="button" class="adm-toggle-pill ${active ? 'is-on' : ''}" data-inv-toggle="${escapeHtml(inv.id)}">${active ? 'Ativo' : 'Pausado'}</button>
          </td>
          <td>
            <div class="adm-inv-actions">
              <button type="button" class="adm-ghost-btn adm-btn-sm" data-inv-save="${escapeHtml(inv.id)}">Salvar</button>
              <button type="button" class="adm-danger-btn is-sm" data-inv-del="${escapeHtml(inv.id)}">Remover</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderAdminsTable() {
  if (!adminsTbodyEl) return;
  const selfUid = auth.currentUser?.uid;
  if (!cachedAdminsRows.length) {
    adminsTbodyEl.innerHTML = '<tr><td colspan="5" class="adm-empty-cell">Nenhum membro da equipe conectado ainda.</td></tr>';
    return;
  }

  const invitesById = new Map(cachedInvitesRows.map((i) => [i.id, i]));

  adminsTbodyEl.innerHTML = cachedAdminsRows
    .map((item) => {
      const emailLower = String(item.email || '').trim().toLowerCase();
      const ownerMatch = isOwnerEmail(emailLower);
      const role = ownerMatch
        ? 'dono'
        : ['admin', 'moderador'].includes(item.role)
          ? item.role
          : 'membro';
      const inviteRef = item.inviteId ? invitesById.get(item.inviteId) : null;
      const effectiveActive = ownerMatch || (
        item.active === true &&
        role !== 'membro' &&
        (!item.inviteId || !inviteRef || (inviteRef.active === true && inviteRef.role === role))
      );
      const roleTag = ownerMatch
        ? 'Dono'
        : String(item.roleLabel || defaultRoleLabel(role) || 'Sem cargo').trim();
      const isSelf = item.id === selfUid;
      const statusBadge = effectiveActive
        ? `<span class="adm-plan-pill" data-plan="Premium">${isSelf ? 'Você (Ativo)' : 'Ativo'}</span>`
        : '<span class="adm-plan-pill">Revogado / Inativo</span>';

      return `
        <tr>
          <td><code>${escapeHtml(item.id)}</code></td>
          <td>${escapeHtml(item.email || '—')}</td>
          <td><span class="adm-role-pill" data-role="${escapeHtml(role)}">${escapeHtml(roleTag)}</span></td>
          <td>${escapeHtml(item.nota || '—')}</td>
          <td>${statusBadge}</td>
        </tr>
      `;
    })
    .join('');
}

async function loadTeamManagement() {
  const adminsList = [];
  const invitesList = [];
  try {
    const snap = await getDocs(collection(db, 'admins'));
    snap.forEach((d) => adminsList.push({ id: d.id, ...d.data() }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }

  if (currentAuthContext.isOwner) {
    try {
      const invSnap = await getDocs(collection(db, 'team_invites'));
      invSnap.forEach((d) => invitesList.push({ id: d.id, ...d.data() }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'team_invites');
    }
  }

  invitesList.sort((a, b) => toTimestampMs(b.atualizadoEm || b.criadoEm) - toTimestampMs(a.atualizadoEm || a.criadoEm));
  adminsList.sort((a, b) => {
    const aOwner = isOwnerEmail(a.email) ? 1 : 0;
    const bOwner = isOwnerEmail(b.email) ? 1 : 0;
    if (aOwner !== bOwner) return bOwner - aOwner;
    return toTimestampMs(b.atualizadoEm || b.criadoEm) - toTimestampMs(a.atualizadoEm || a.criadoEm);
  });

  cachedInvitesRows = invitesList;
  cachedAdminsRows = adminsList;
  renderInvitesTable();
  renderAdminsTable();
}

async function syncLinkedAdminsForInvite(inviteId, emailLower, patch) {
  const linked = cachedAdminsRows.filter(
    (a) => a.inviteId === inviteId || String(a.email || '').trim().toLowerCase() === emailLower
  );
  for (const adm of linked) {
    if (isOwnerEmail(adm.email)) continue;
    try {
      await updateDoc(doc(db, 'admins', adm.id), {
        ...patch,
        atualizadoEm: serverTimestamp(),
      });
    } catch {
      // ignora se o documento estiver protegido ou já removido
    }
  }
}

inviteRoleEl?.addEventListener('change', () => {
  if (!inviteTagEl) return;
  const role = inviteRoleEl.value === 'admin' ? 'admin' : 'moderador';
  const curVal = inviteTagEl.value.trim();
  if (!curVal || curVal === 'Moderador' || curVal === 'Admin') {
    inviteTagEl.value = defaultRoleLabel(role);
  }
  inviteTagEl.placeholder = defaultRoleLabel(role);
});

inviteFormEl?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentAuthContext.isOwner || !auth.currentUser) return;
  hideFeedback(inviteFeedbackEl);

  const email = (inviteEmailEl?.value || '').trim().toLowerCase().slice(0, 120);
  const role = inviteRoleEl?.value === 'admin' ? 'admin' : 'moderador';
  const roleLabel = (inviteTagEl?.value || '').trim().slice(0, 40) || defaultRoleLabel(role);
  const nota = (inviteNotaEl?.value || '').trim().slice(0, 160);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showFeedback(inviteFeedbackEl, 'Informe um endereço Gmail ou e-mail Google válido.', true);
    return;
  }
  if (OWNER_EMAILS.includes(email)) {
    showFeedback(inviteFeedbackEl, 'Esse e-mail já é Dono permanente da plataforma.', true);
    return;
  }

  const inviteId = makeInviteId(email);
  const existingInv = cachedInvitesRows.find((r) => r.id === inviteId);
  setBtnBusy(inviteSubmitEl, true);

  try {
    if (existingInv) {
      await updateDoc(doc(db, 'team_invites', inviteId), {
        inviteId,
        email,
        role,
        roleLabel,
        active: true,
        nota,
        atualizadoEm: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'team_invites', inviteId), {
        inviteId,
        email,
        role,
        roleLabel,
        active: true,
        nota,
        criadoEm: serverTimestamp(),
        criadoPor: auth.currentUser.uid,
        atualizadoEm: serverTimestamp(),
      });
    }

    await syncLinkedAdminsForInvite(inviteId, email, {
      role,
      roleLabel,
      inviteId,
      active: true,
      nota: nota || 'Cargo via convite Google',
    });

    if (inviteEmailEl) inviteEmailEl.value = '';
    if (inviteTagEl) inviteTagEl.value = '';
    if (inviteNotaEl) inviteNotaEl.value = '';
    await loadTeamManagement();
    showFeedback(inviteFeedbackEl, `${email} autorizado como ${roleLabel}. Basta entrar com o Google!`);
  } catch (error) {
    showFeedback(inviteFeedbackEl, 'Não foi possível salvar o convite no Firestore.', true);
    handleFirestoreError(error, OperationType.WRITE, `team_invites/${inviteId}`);
  } finally {
    setBtnBusy(inviteSubmitEl, false);
  }
});

invitesTbodyEl?.addEventListener('click', async (e) => {
  if (!currentAuthContext.isOwner || !auth.currentUser) return;
  const target = e.target instanceof Element ? e.target : null;
  if (!target) return;

  const toggleBtn = target.closest('[data-inv-toggle]');
  if (toggleBtn) {
    const inviteId = toggleBtn.dataset.invToggle;
    const inv = cachedInvitesRows.find((r) => r.id === inviteId);
    if (!inv) return;
    const nextActive = inv.active === false;
    toggleBtn.disabled = true;
    try {
      await updateDoc(doc(db, 'team_invites', inviteId), {
        inviteId,
        email: inv.email,
        role: inv.role === 'admin' ? 'admin' : 'moderador',
        roleLabel: String(inv.roleLabel || defaultRoleLabel(inv.role)).slice(0, 40),
        active: nextActive,
        nota: String(inv.nota || '').slice(0, 160),
        atualizadoEm: serverTimestamp(),
      });
      await syncLinkedAdminsForInvite(inviteId, inv.email, { active: nextActive });
      await loadTeamManagement();
    } catch (error) {
      toggleBtn.disabled = false;
      handleFirestoreError(error, OperationType.UPDATE, `team_invites/${inviteId}`);
    }
    return;
  }

  const saveBtn = target.closest('[data-inv-save]');
  if (saveBtn) {
    const inviteId = saveBtn.dataset.invSave;
    const inv = cachedInvitesRows.find((r) => r.id === inviteId);
    const row = saveBtn.closest('tr');
    if (!inv || !row) return;
    const role = row.querySelector('.adm-inv-role')?.value === 'admin' ? 'admin' : 'moderador';
    const roleLabel = (row.querySelector('.adm-inv-tag')?.value || '').trim().slice(0, 40) || defaultRoleLabel(role);
    const nota = (row.querySelector('.adm-inv-nota')?.value || '').trim().slice(0, 160);
    saveBtn.disabled = true;
    saveBtn.textContent = '...';
    try {
      await updateDoc(doc(db, 'team_invites', inviteId), {
        inviteId,
        email: inv.email,
        role,
        roleLabel,
        active: inv.active !== false,
        nota,
        atualizadoEm: serverTimestamp(),
      });
      await syncLinkedAdminsForInvite(inviteId, inv.email, {
        role,
        roleLabel,
        inviteId,
        active: inv.active !== false,
        nota: nota || 'Cargo via convite Google',
      });
      await loadTeamManagement();
      showFeedback(inviteFeedbackEl, `Permissões de ${inv.email} atualizadas para ${roleLabel}.`);
    } catch (error) {
      saveBtn.disabled = false;
      saveBtn.textContent = 'Salvar';
      handleFirestoreError(error, OperationType.UPDATE, `team_invites/${inviteId}`);
    }
    return;
  }

  const delBtn = target.closest('[data-inv-del]');
  if (delBtn) {
    const inviteId = delBtn.dataset.invDel;
    const inv = cachedInvitesRows.find((r) => r.id === inviteId);
    if (!inv) return;
    if (delBtn.dataset.armed !== '1') {
      delBtn.dataset.armed = '1';
      delBtn.textContent = 'Confirmar?';
      setTimeout(() => {
        if (delBtn.isConnected) {
          delBtn.dataset.armed = '';
          delBtn.textContent = 'Remover';
        }
      }, 3500);
      return;
    }
    delBtn.disabled = true;
    try {
      await deleteDoc(doc(db, 'team_invites', inviteId));
      await syncLinkedAdminsForInvite(inviteId, inv.email, { active: false, inviteId: '' });
      await loadTeamManagement();
      showFeedback(inviteFeedbackEl, `Convite de ${inv.email} removido.`);
    } catch (error) {
      delBtn.disabled = false;
      handleFirestoreError(error, OperationType.DELETE, `team_invites/${inviteId}`);
    }
  }
});

/* ============ Gate de Equipe Google (Dono, Admin, Moderador) ============ */
let checkingAdmin = false;

function showDenied(user, reasonMsg = '') {
  if (loadingEl) loadingEl.hidden = true;
  if (shellEl) shellEl.hidden = true;
  if (deniedEl) deniedEl.hidden = false;

  const isGoogle = Array.isArray(user?.providerData)
    && user.providerData.some((p) => p?.providerId === 'google.com');

  let msg = reasonMsg;
  if (!msg) {
    if (!user) {
      msg = 'Nenhuma conta conectada. Faça login com uma conta Google da equipe.';
    } else if (!isGoogle) {
      msg = `A conta atual (${escapeHtml(user.email || '—')}) não usou login com Google.`;
    } else if (!user.emailVerified) {
      msg = `O e-mail ${escapeHtml(user.email || '')} precisa estar verificado no Google.`;
    } else {
      msg = `A conta ${escapeHtml(user.email || '—')} ainda não foi autorizada pela equipe do hi_kaleb.`;
    }
  }

  if (deniedMetaEl) {
    deniedMetaEl.innerHTML = msg;
  }
}

async function verifyAndEnterAdmin({ user, profile, forceRefresh = false }) {
  if (checkingAdmin) return;
  checkingAdmin = true;

  try {
    if (!user) {
      showDenied(null);
      return;
    }

    if (forceRefresh) {
      try {
        await user.getIdToken(true);
      } catch {
        // segue validação
      }
    }

    let allowed = Boolean(currentAuthContext.isStaff || isVerifiedBootstrapAdmin(user));
    if (!allowed && isVerifiedGoogleUserClient(user)) {
      try {
        const snap = await getDocFromServer(doc(db, 'admins', user.uid));
        if (snap.exists() && snap.data()?.active === true && ['dono', 'admin', 'moderador'].includes(snap.data()?.role)) {
          const data = snap.data();
          currentAuthContext = {
            ...currentAuthContext,
            role: data.role,
            roleLabel: data.roleLabel || defaultRoleLabel(data.role),
            isOwner: isOwnerEmail(user.email),
            isAdmin: data.role === 'admin' || isOwnerEmail(user.email),
            isModerator: true,
            isStaff: true,
            adminChecked: true,
          };
          allowed = true;
        }
      } catch {
        // segue validação
      }
    }

    if (!allowed) {
      showDenied(user);
      return;
    }

    if (loadingEl) loadingEl.hidden = true;
    if (deniedEl) deniedEl.hidden = true;
    if (shellEl) shellEl.hidden = false;

    const nome = profile?.nome || user.displayName || 'Equipe hi_kaleb';
    const avId = profile?.avatar || (user.photoURL ? 'google-photo' : 'avatar-crimson');
    if (sideAvatarEl) sideAvatarEl.innerHTML = renderAvatarMarkup(avId, profile?.foto || user.photoURL || '', nome);
    if (sideNameEl) sideNameEl.textContent = nome;
    if (sideEmailEl) sideEmailEl.textContent = user.email || '';
    if (sideRolePillEl) {
      const label = currentAuthContext.roleLabel || (isOwnerEmail(user.email) ? 'Dono' : defaultRoleLabel(currentAuthContext.role));
      sideRolePillEl.textContent = label || 'Equipe';
      sideRolePillEl.dataset.role = currentAuthContext.role || (isOwnerEmail(user.email) ? 'dono' : 'moderador');
      sideRolePillEl.hidden = !label;
    }

    applyRoleUiPermissions();

    if (bootStartedForUid !== `${user.uid}:${currentAuthContext.role}`) {
      bootStartedForUid = `${user.uid}:${currentAuthContext.role}`;
      const tasks = [loadOverviewData(), loadTeamManagement()];
      if (canEditSiteContent()) {
        tasks.push(loadContentSections());
      }
      await Promise.all(tasks);
    }
  } finally {
    checkingAdmin = false;
  }
}

googleBtn?.addEventListener('click', async () => {
  googleBtn.disabled = true;
  googleBtn.textContent = 'Conectando...';
  try {
    const user = await signInWithGoogle();
    await verifyAndEnterAdmin({ user, profile: null, forceRefresh: true });
  } catch (err) {
    showDenied(auth.currentUser, escapeHtml(err?.message || 'Falha ao conectar com o Google.'));
  } finally {
    googleBtn.disabled = false;
    googleBtn.textContent = 'Entrar com Google';
  }
});

retryBtn?.addEventListener('click', async () => {
  const user = auth.currentUser;
  if (!user) {
    showDenied(null);
    return;
  }
  retryBtn.disabled = true;
  retryBtn.textContent = 'Verificando...';
  try {
    await verifyAndEnterAdmin({ user, profile: null, forceRefresh: true });
  } finally {
    retryBtn.disabled = false;
    retryBtn.textContent = 'Verificar novamente';
  }
});

onHiKalebAuth(async (authSnap) => {
  const { user, profile, adminChecked, role, roleLabel, isOwner, isAdmin, isModerator, isStaff } = authSnap;
  currentAuthContext = { role, roleLabel, isOwner, isAdmin, isModerator, isStaff, adminChecked };
  if (!user) {
    showDenied(null);
    return;
  }
  if (!adminChecked) return;
  await verifyAndEnterAdmin({ user, profile });
});
