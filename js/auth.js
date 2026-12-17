import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  sendSignInLinkToEmail,
  isSignInWithEmailLink,
  signInWithEmailLink,
  updateProfile,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  auth,
  db,
  googleProvider,
  OperationType,
  handleFirestoreError,
  translateAuthError,
  buildDefaultUserProfile,
  renderAvatarMarkup,
  escapeHtml,
} from './firebase.js';

const MAGIC_EMAIL_KEY = 'hikalebEmailForSignIn';
const REDIRECT_KEY = 'hikalebPostLoginRedirect';
const HEADER_HINT_KEY = 'hikalebHeaderHint';
export const OWNER_EMAILS = ['adsonkaleber@gmail.com', 'adsonkalebe@gmail.com'];

export function isOwnerEmail(email) {
  return OWNER_EMAILS.includes(String(email || '').trim().toLowerCase());
}

export function isVerifiedGoogleUserClient(user) {
  const isGoogle = Array.isArray(user?.providerData)
    && user.providerData.some((p) => p?.providerId === 'google.com');
  return Boolean(user?.uid && user?.emailVerified && isGoogle);
}

export function isVerifiedBootstrapAdmin(user) {
  return Boolean(isVerifiedGoogleUserClient(user) && isOwnerEmail(user?.email));
}

export function defaultRoleLabel(role) {
  if (role === 'dono') return 'Dono';
  if (role === 'admin') return 'Admin';
  if (role === 'moderador') return 'Moderador';
  return '';
}

let currentUser = null;
let currentProfile = null;
let currentRole = 'guest';
let currentRoleLabel = '';
let currentIsOwner = false;
let currentIsAdmin = false;
let currentIsModerator = false;
let currentIsStaff = false;
let adminChecked = false;
let lastAdminError = null;
let authResolved = false;
let unsubProfile = null;
let unsubAdmin = null;
let activeView = 'login';
let pendingMagicLinkConfirm = false;

const authWaiters = [];
const authListeners = new Set();

function buildAuthSnapshot() {
  return {
    user: currentUser,
    profile: currentProfile,
    role: currentRole,
    roleLabel: currentRoleLabel,
    isOwner: currentIsOwner,
    isAdmin: currentIsAdmin,
    isModerator: currentIsModerator,
    isStaff: currentIsStaff,
    adminChecked,
    adminError: lastAdminError,
  };
}

function notifyAuthState() {
  const snap = buildAuthSnapshot();
  authListeners.forEach((cb) => {
    try {
      cb(snap);
    } catch (err) {
      console.error(err);
    }
  });
}

export function onHiKalebAuth(callback) {
  authListeners.add(callback);
  if (authResolved) {
    callback(buildAuthSnapshot());
  }
  return () => authListeners.delete(callback);
}

export function waitForAuth() {
  if (authResolved) return Promise.resolve(currentUser);
  return new Promise((resolve) => authWaiters.push(resolve));
}

export function sanitizeRedirectTarget(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('//')) {
    return '';
  }
  const clean = trimmed.replace(/^\/+/, '');
  const parts = clean.split('?');
  const hashParts = parts[0].split('#');
  const base = hashParts[0].toLowerCase();
  const map = {
    '': '/',
    'index.html': '/',
    'perfil': '/perfil',
    'perfil.html': '/perfil',
    'admin': '/admin',
    'admin.html': '/admin',
    'projetos': '/projetos',
    'projetos.html': '/projetos',
    'servicos': '/servicos',
    'servicos.html': '/servicos',
    'downloads': '/downloads',
    'downloads.html': '/downloads',
    'comunidade': '/comunidade',
    'comunidade.html': '/comunidade',
    'contato': '/contato',
    'contato.html': '/contato',
  };
  if (map[base]) {
    return map[base] + (parts[1] ? `?${parts[1]}` : '') + (hashParts[1] ? `#${hashParts[1]}` : '');
  }
  if (/^projetos\/[a-z0-9_-]+$/i.test(hashParts[0])) {
    return '/' + hashParts[0] + (parts[1] ? `?${parts[1]}` : '') + (hashParts[1] ? `#${hashParts[1]}` : '');
  }
  return '';
}

export function setIntendedRedirect(target) {
  const safe = sanitizeRedirectTarget(target);
  if (safe) {
    sessionStorage.setItem(REDIRECT_KEY, safe);
  } else {
    sessionStorage.removeItem(REDIRECT_KEY);
  }
}

function consumeIntendedRedirect() {
  const fromUrl = sanitizeRedirectTarget(new URLSearchParams(location.search).get('redirect') || '');
  const fromStore = sanitizeRedirectTarget(sessionStorage.getItem(REDIRECT_KEY) || '');
  sessionStorage.removeItem(REDIRECT_KEY);
  return fromUrl || fromStore || '';
}

const ensureInFlight = new Map();

export async function ensureUserDocument(user, overrides = {}) {
  if (!user?.uid) return null;
  if (ensureInFlight.has(user.uid)) {
    return ensureInFlight.get(user.uid);
  }

  const task = (async () => {
    const path = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);
    let snap;
    try {
      snap = await getDoc(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    if (snap.exists()) {
      return snap.data();
    }

    const payload = buildDefaultUserProfile(user, overrides);
    try {
      await setDoc(ref, payload);
    } catch (error) {
      // Se outra chamada simultânea ou outra aba acabou de criar o documento, apenas retorna o existente
      try {
        const retrySnap = await getDoc(ref);
        if (retrySnap.exists()) {
          return retrySnap.data();
        }
      } catch {
        // segue para reportar o erro original
      }
      handleFirestoreError(error, OperationType.CREATE, path);
    }

    const freshSnap = await getDoc(ref);
    return freshSnap.exists() ? freshSnap.data() : payload;
  })().finally(() => {
    ensureInFlight.delete(user.uid);
  });

  ensureInFlight.set(user.uid, task);
  return task;
}

export async function resendVerificationEmail() {
  if (!auth.currentUser) throw new Error('Usuário não autenticado.');
  await sendEmailVerification(auth.currentUser);
}

/* ============ Modal Markup (2 colunas estilo Pinterest) ============ */
function buildLoginModalHtml() {
  return `
    <div class="af-modal-box af-auth-dialog" role="document">
      <button type="button" class="af-close af-auth-close" data-close-modal aria-label="Fechar modal">×</button>
      <div class="af-auth-grid">
        <div class="af-auth-left">
          <div class="af-auth-brand-row">
            <span class="af-auth-mark" aria-hidden="true">
              <svg viewBox="0 0 32 32" width="28" height="28" fill="none">
                <rect width="32" height="32" rx="9" fill="rgba(var(--accent-rgb, 139,92,246),.16)" stroke="var(--accent, #8B5CF6)" stroke-width="1.5"/>
                <path d="M9 8h4v6h6V8h4v16h-4v-6h-6v6H9z" fill="var(--accent, #8B5CF6)"/>
              </svg>
            </span>
            <span>hi_kaleb · ÁREA DO MEMBRO</span>
          </div>

          <div class="af-auth-head">
            <h2 id="login-modal-title">Bem-vindo de volta</h2>
            <p id="af-auth-subtitle">Entre na sua conta para acessar recursos, downloads e acompanhar projetos.</p>
          </div>

          <div class="af-auth-tabs" role="tablist" aria-label="Modo de acesso">
            <button type="button" class="af-auth-tab is-active" data-auth-tab="login" role="tab" aria-selected="true">Entrar</button>
            <button type="button" class="af-auth-tab" data-auth-tab="signup" role="tab" aria-selected="false">Criar conta</button>
            <button type="button" class="af-auth-tab" data-auth-tab="magic" role="tab" aria-selected="false">Link mágico</button>
          </div>

          <div class="af-auth-alert" id="af-auth-alert" role="alert" hidden></div>

          <!-- Painel: Entrar -->
          <form class="af-auth-form is-active" id="af-form-login" data-auth-panel="login" novalidate>
            <div class="af-pill-group af-stagger" style="--stagger:0">
              <label for="af-login-email">E-mail</label>
              <div class="af-pill-input-wrap">
                <input id="af-login-email" name="email" type="email" class="af-pill-input" autocomplete="email" required placeholder="seuemail@exemplo.com">
              </div>
            </div>

            <div class="af-pill-group af-stagger" style="--stagger:1">
              <div class="af-pill-label-row">
                <label for="af-login-password">Senha</label>
                <button type="button" class="af-auth-inline-link" data-switch-view="reset">Esqueci minha senha</button>
              </div>
              <div class="af-pill-input-wrap">
                <input id="af-login-password" name="password" type="password" class="af-pill-input has-eye" autocomplete="current-password" required placeholder="Sua senha">
                <button type="button" class="af-eye-btn" data-toggle-pass="af-login-password" aria-label="Mostrar senha" aria-pressed="false"></button>
              </div>
            </div>

            <button type="submit" class="af-auth-submit af-ripple af-stagger" style="--stagger:2">
              <span class="af-btn-label">Entrar na plataforma</span>
              <span class="af-btn-spinner" aria-hidden="true"></span>
            </button>

            <div class="af-auth-divider af-stagger" style="--stagger:3"><span>ou</span></div>

            <button type="button" class="af-google-btn af-ripple af-stagger" style="--stagger:4" data-google-auth>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.08H12z"/>
                <path fill="#34A853" d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A10.18 10.18 0 0 0 12 22z"/>
                <path fill="#4A90E2" d="M6.3 13.75A6.12 6.12 0 0 1 5.98 12c0-.61.11-1.2.32-1.75V7.61H2.89A10.18 10.18 0 0 0 1.8 12c0 1.64.39 3.19 1.09 4.39l3.41-2.64z"/>
                <path fill="#FBBC05" d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 3.01 14.74 2 12 2A10.18 10.18 0 0 0 2.89 7.61l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2z"/>
              </svg>
              <span>Continuar com Google</span>
            </button>

            <p class="af-auth-foot af-stagger" style="--stagger:5">
              Ainda não tem conta? <button type="button" class="af-auth-inline-link" data-switch-view="signup">Criar conta grátis</button>
            </p>
          </form>

          <!-- Painel: Criar conta -->
          <form class="af-auth-form" id="af-form-signup" data-auth-panel="signup" hidden novalidate>
            <div class="af-pill-group af-stagger" style="--stagger:0">
              <label for="af-signup-name">Nome completo</label>
              <div class="af-pill-input-wrap">
                <input id="af-signup-name" name="nome" type="text" class="af-pill-input" autocomplete="name" required maxlength="80" placeholder="Seu nome">
              </div>
            </div>

            <div class="af-pill-group af-stagger" style="--stagger:1">
              <label for="af-signup-email">E-mail</label>
              <div class="af-pill-input-wrap">
                <input id="af-signup-email" name="email" type="email" class="af-pill-input" autocomplete="email" required placeholder="seuemail@exemplo.com">
              </div>
            </div>

            <div class="af-auth-two-fields af-stagger" style="--stagger:2">
              <div class="af-pill-group">
                <label for="af-signup-password">Senha</label>
                <div class="af-pill-input-wrap">
                  <input id="af-signup-password" name="password" type="password" class="af-pill-input has-eye" autocomplete="new-password" required minlength="6" placeholder="Mín. 6 chars">
                  <button type="button" class="af-eye-btn" data-toggle-pass="af-signup-password" aria-label="Mostrar senha" aria-pressed="false"></button>
                </div>
              </div>
              <div class="af-pill-group">
                <label for="af-signup-confirm">Confirmar senha</label>
                <div class="af-pill-input-wrap">
                  <input id="af-signup-confirm" name="confirm" type="password" class="af-pill-input has-eye" autocomplete="new-password" required minlength="6" placeholder="Repita a senha">
                  <button type="button" class="af-eye-btn" data-toggle-pass="af-signup-confirm" aria-label="Mostrar confirmação de senha" aria-pressed="false"></button>
                </div>
              </div>
            </div>

            <button type="submit" class="af-auth-submit af-ripple af-stagger" style="--stagger:3">
              <span class="af-btn-label">Criar minha conta</span>
              <span class="af-btn-spinner" aria-hidden="true"></span>
            </button>

            <div class="af-auth-divider af-stagger" style="--stagger:4"><span>ou</span></div>

            <button type="button" class="af-google-btn af-ripple af-stagger" style="--stagger:5" data-google-auth>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.08H12z"/>
                <path fill="#34A853" d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64A10.18 10.18 0 0 0 12 22z"/>
                <path fill="#4A90E2" d="M6.3 13.75A6.12 6.12 0 0 1 5.98 12c0-.61.11-1.2.32-1.75V7.61H2.89A10.18 10.18 0 0 0 1.8 12c0 1.64.39 3.19 1.09 4.39l3.41-2.64z"/>
                <path fill="#FBBC05" d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 3.01 14.74 2 12 2A10.18 10.18 0 0 0 2.89 7.61l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2z"/>
              </svg>
              <span>Continuar com Google</span>
            </button>

            <p class="af-auth-foot af-stagger" style="--stagger:6">
              Já tem conta? <button type="button" class="af-auth-inline-link" data-switch-view="login">Entrar agora</button>
            </p>
          </form>

          <!-- Painel: Esqueci a senha -->
          <form class="af-auth-form" id="af-form-reset" data-auth-panel="reset" hidden novalidate>
            <div class="af-pill-group af-stagger" style="--stagger:0">
              <label for="af-reset-email">E-mail da conta</label>
              <div class="af-pill-input-wrap">
                <input id="af-reset-email" name="email" type="email" class="af-pill-input" autocomplete="email" required placeholder="seuemail@exemplo.com">
              </div>
            </div>

            <button type="submit" class="af-auth-submit af-ripple af-stagger" style="--stagger:1">
              <span class="af-btn-label">Enviar e-mail de redefinição</span>
              <span class="af-btn-spinner" aria-hidden="true"></span>
            </button>

            <p class="af-auth-foot af-stagger" style="--stagger:2">
              Lembrou da senha? <button type="button" class="af-auth-inline-link" data-switch-view="login">Voltar para Entrar</button>
            </p>
          </form>

          <!-- Painel: Link Mágico -->
          <form class="af-auth-form" id="af-form-magic" data-auth-panel="magic" hidden novalidate>
            <div class="af-pill-group af-stagger" style="--stagger:0">
              <label for="af-magic-email" id="af-magic-label">Seu e-mail para receber o link</label>
              <div class="af-pill-input-wrap">
                <input id="af-magic-email" name="email" type="email" class="af-pill-input" autocomplete="email" required placeholder="seuemail@exemplo.com">
              </div>
            </div>

            <button type="submit" class="af-auth-submit af-ripple af-stagger" style="--stagger:1">
              <span class="af-btn-label" id="af-magic-btn-label">Enviar link mágico de acesso</span>
              <span class="af-btn-spinner" aria-hidden="true"></span>
            </button>

            <p class="af-auth-foot af-stagger" style="--stagger:2">
              Prefere senha? <button type="button" class="af-auth-inline-link" data-switch-view="login">Voltar para Entrar</button>
            </p>
          </form>
        </div>

        <!-- Painel visual direito (desktop) -->
        <div class="af-auth-visual" aria-hidden="true">
          <video class="af-auth-video" src="/media/prompt.mp4" autoplay muted loop playsinline></video>
          <div class="af-auth-dots"></div>
          <div class="af-auth-visual-overlay">
            <span class="af-visual-badge">hi_kaleb · PORTFÓLIO</span>
            <h3>Edição, motion e design com personalidade.</h3>
            <p>Projetos de Adson Kalebe em Barreiras-BA · Vídeos, identidade visual e recursos criativos.</p>
          </div>
        </div>
      </div>
    </div>
  `;
}

const EYE_OPEN_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>`;
const EYE_OFF_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.5 18.5 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/></svg>`;

function initModalDom() {
  const modal = document.getElementById('login-modal');
  if (!modal) return null;
  modal.classList.add('af-auth-modal');
  modal.innerHTML = buildLoginModalHtml();
  modal.querySelectorAll('.af-eye-btn').forEach((btn) => {
    btn.innerHTML = EYE_OPEN_SVG;
  });
  return modal;
}

function showModalAlert(message, type = 'error', extraAction = null) {
  const alertBox = document.getElementById('af-auth-alert');
  if (!alertBox) return;
  if (!message) {
    alertBox.hidden = true;
    alertBox.innerHTML = '';
    return;
  }
  alertBox.className = `af-auth-alert is-${type}`;
  alertBox.innerHTML = `<span>${escapeHtml(message)}</span>`;
  if (extraAction?.label && typeof extraAction.onClick === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'af-auth-alert-btn';
    btn.textContent = extraAction.label;
    btn.addEventListener('click', extraAction.onClick);
    alertBox.appendChild(btn);
  }
  alertBox.hidden = false;
}

function triggerFormShake() {
  const left = document.querySelector('#login-modal .af-auth-left');
  if (!left) return;
  left.classList.remove('is-shaking');
  void left.offsetWidth;
  left.classList.add('is-shaking');
  setTimeout(() => left.classList.remove('is-shaking'), 460);
}

function setBtnLoading(btn, loading) {
  if (!btn) return;
  btn.disabled = loading;
  btn.classList.toggle('is-loading', loading);
}

function switchAuthView(view) {
  activeView = view;
  const modal = document.getElementById('login-modal');
  if (!modal) return;
  const titleEl = document.getElementById('login-modal-title');
  const subEl = document.getElementById('af-auth-subtitle');

  const meta = {
    login: {
      title: 'Bem-vindo de volta',
      sub: 'Entre na sua conta para acessar recursos, downloads e acompanhar projetos.',
    },
    signup: {
      title: 'Crie sua conta',
      sub: 'Monte seu perfil hi_kaleb e salve seus recursos favoritos.',
    },
    reset: {
      title: 'Recuperar senha',
      sub: 'Enviaremos um link seguro para você definir uma nova senha.',
    },
    magic: {
      title: pendingMagicLinkConfirm ? 'Confirmar e-mail' : 'Entrar com link mágico',
      sub: pendingMagicLinkConfirm
        ? 'Confirme o e-mail que recebeu o link mágico para finalizar o login.'
        : 'Receba um link de acesso instantâneo no seu e-mail sem precisar de senha.',
    },
  };

  const currentMeta = meta[view] || meta.login;
  if (titleEl) titleEl.textContent = currentMeta.title;
  if (subEl) subEl.textContent = currentMeta.sub;

  const magicBtnLabel = document.getElementById('af-magic-btn-label');
  if (magicBtnLabel) {
    magicBtnLabel.textContent = pendingMagicLinkConfirm ? 'Confirmar e entrar' : 'Enviar link mágico de acesso';
  }

  modal.querySelectorAll('[data-auth-tab]').forEach((tab) => {
    const selected = tab.dataset.authTab === view;
    tab.classList.toggle('is-active', selected);
    tab.setAttribute('aria-selected', String(selected));
  });

  modal.querySelectorAll('[data-auth-panel]').forEach((panel) => {
    const match = panel.dataset.authPanel === view;
    panel.hidden = !match;
    panel.classList.toggle('is-active', match);
  });

  showModalAlert('');
}

export function openAuthModal(view = 'login', noticeMessage = '', redirectTarget = '') {
  const modal = document.getElementById('login-modal');
  if (!modal) return;
  if (redirectTarget) setIntendedRedirect(redirectTarget);
  switchAuthView(view);
  if (noticeMessage) showModalAlert(noticeMessage, 'info');
  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  modal.classList.remove('is-entered');
  requestAnimationFrame(() => modal.classList.add('is-entered'));
  const firstInput = modal.querySelector('.af-auth-form:not([hidden]) input');
  setTimeout(() => firstInput?.focus(), 90);
}

export function closeAuthModal() {
  const modal = document.getElementById('login-modal');
  if (!modal) return;
  modal.hidden = true;
  modal.classList.remove('is-entered');
  if ([...document.querySelectorAll('.af-modal')].every((m) => m.hidden)) {
    document.body.style.overflow = '';
  }
}

async function handleSuccessNavigation(defaultTarget = '') {
  closeAuthModal();
  const target = consumeIntendedRedirect() || sanitizeRedirectTarget(defaultTarget);
  if (target && location.pathname !== target) {
    location.href = target;
  } else if (new URLSearchParams(location.search).has('login')) {
    const cleanUrl = new URL(location.href);
    cleanUrl.searchParams.delete('login');
    cleanUrl.searchParams.delete('redirect');
    history.replaceState({}, '', cleanUrl.toString());
  }
}

/* ============ Header Auth Menu ============ */
function ensureHeaderUserSlot() {
  const actions = document.querySelector('.header-actions');
  if (!actions) return null;
  let wrap = actions.querySelector('.af-user-menu-wrap');
  if (!wrap) {
    wrap = document.createElement('div');
    wrap.className = 'af-user-menu-wrap';
    wrap.hidden = true;
    wrap.innerHTML = `
      <button type="button" class="af-user-trigger" aria-haspopup="menu" aria-expanded="false">
        <span class="af-user-avatar" id="af-header-avatar"></span>
        <span class="af-user-name" id="af-header-name">Perfil</span>
        <span class="af-unverified-dot" id="af-header-unverified" title="E-mail não verificado" hidden></span>
        <svg class="af-user-caret" viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 7.5L10 12l4.5-4.5"/></svg>
      </button>
      <div class="af-user-dropdown" role="menu" hidden>
        <div class="af-user-drop-head">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <strong id="af-drop-name">Membro</strong>
            <span class="af-drop-role-pill" id="af-drop-role-pill" hidden></span>
          </div>
          <span id="af-drop-handle">@hikaleb</span>
          <div class="af-drop-verify" id="af-drop-verify" hidden>
            <span>E-mail não verificado</span>
            <button type="button" id="af-drop-resend">Reenviar e-mail</button>
          </div>
        </div>
        <a href="/perfil" class="af-drop-item" role="menuitem">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>
          <span>Meu Perfil</span>
        </a>
        <a href="/comunidade" class="af-drop-item" id="af-drop-comunidade" role="menuitem" hidden>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a3.5 3.5 0 0 1 0 6.74"/></svg>
          <span>Comunidade</span>
        </a>
        <a href="/admin" class="af-drop-item af-drop-admin" id="af-drop-admin" role="menuitem" hidden>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.4-7 10-4-1.6-7-5.5-7-10V6l7-3z"/><path d="M9.5 12.2l1.8 1.8 3.4-3.6"/></svg>
          <span>Painel Admin</span>
        </a>
        <a href="/downloads?meus=1" class="af-drop-item" id="af-drop-meus-downloads" role="menuitem" hidden>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m0 0l-4-4m4 4l4-4M4 19h16"/></svg>
          <span>Meus Downloads</span>
          <span class="af-drop-badge" id="af-drop-dl-badge" hidden>0</span>
        </a>
        <button type="button" class="af-drop-item af-drop-logout" id="af-header-logout" role="menuitem">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/></svg>
          <span>Sair</span>
        </button>
      </div>
    `;
    const burger = actions.querySelector('.burger');
    if (burger) actions.insertBefore(wrap, burger);
    else actions.appendChild(wrap);

    const trigger = wrap.querySelector('.af-user-trigger');
    const dropdown = wrap.querySelector('.af-user-dropdown');

    trigger?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = dropdown.hidden;
      dropdown.hidden = !willOpen;
      trigger.setAttribute('aria-expanded', String(willOpen));
      wrap.classList.toggle('is-open', willOpen);
    });

    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target) && !dropdown.hidden) {
        dropdown.hidden = true;
        trigger?.setAttribute('aria-expanded', 'false');
        wrap.classList.remove('is-open');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !dropdown.hidden) {
        dropdown.hidden = true;
        trigger?.setAttribute('aria-expanded', 'false');
        wrap.classList.remove('is-open');
      }
    });

    wrap.querySelector('#af-header-logout')?.addEventListener('click', async () => {
      dropdown.hidden = true;
      await logoutUser();
    });

    wrap.querySelector('#af-drop-resend')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = 'Enviando...';
      try {
        await resendVerificationEmail();
        btn.textContent = 'Enviado!';
      } catch (err) {
        btn.textContent = 'Tentar novamente';
        console.error(err);
      } finally {
        setTimeout(() => {
          btn.disabled = false;
          btn.textContent = 'Reenviar e-mail';
        }, 3500);
      }
    });
  }
  return wrap;
}

function readHeaderHint() {
  try {
    const raw = sessionStorage.getItem(HEADER_HINT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeHeaderHint(data) {
  try {
    if (data) {
      sessionStorage.setItem(HEADER_HINT_KEY, JSON.stringify(data));
      document.documentElement.classList.add('af-has-session-hint');
    } else {
      sessionStorage.removeItem(HEADER_HINT_KEY);
      document.documentElement.classList.remove('af-has-session-hint');
    }
  } catch {
    // ignore storage errors
  }
}

function populateHeaderChip(userWrap, info) {
  if (!userWrap || !info) return;
  const avEl = userWrap.querySelector('#af-header-avatar');
  const nameEl = userWrap.querySelector('#af-header-name');
  const dropName = userWrap.querySelector('#af-drop-name');
  const dropRolePill = userWrap.querySelector('#af-drop-role-pill');
  const dropHandle = userWrap.querySelector('#af-drop-handle');
  const unverifiedDot = userWrap.querySelector('#af-header-unverified');
  const dropVerify = userWrap.querySelector('#af-drop-verify');
  const adminLink = userWrap.querySelector('#af-drop-admin');
  const communityLink = userWrap.querySelector('#af-drop-comunidade');
  const downloadsLink = userWrap.querySelector('#af-drop-meus-downloads');

  const nome = info.nome || 'Membro';
  const firstName = nome.trim().split(/\s+/)[0] || 'Perfil';
  const canSeeStaff = Boolean(info.isStaff || info.isAdmin);
  if (avEl) avEl.innerHTML = renderAvatarMarkup(info.avatarId || 'avatar-crimson', info.photoUrl || '', nome);
  if (nameEl) nameEl.textContent = firstName;
  if (dropName) dropName.textContent = nome;
  if (dropRolePill) {
    const tag = canSeeStaff ? String(info.roleLabel || '').trim() : '';
    dropRolePill.textContent = tag;
    dropRolePill.hidden = !tag;
    dropRolePill.dataset.role = info.role || '';
  }
  if (dropHandle) dropHandle.textContent = info.handle || '';
  if (unverifiedDot) unverifiedDot.hidden = !info.needsVerify;
  if (dropVerify) dropVerify.hidden = !info.needsVerify;
  if (adminLink) adminLink.hidden = !canSeeStaff;
  if (communityLink) communityLink.hidden = false;
  if (downloadsLink) downloadsLink.hidden = !canSeeStaff;
}

function applyHeaderHintOnBoot() {
  const hint = readHeaderHint();
  if (!hint) return;
  const loginTriggerHeader = document.querySelector('.header-actions .header-login');
  const ctaHeader = document.querySelector('.header-actions .btn-header-cta');
  const userWrap = ensureHeaderUserSlot();
  if (loginTriggerHeader) loginTriggerHeader.hidden = true;
  if (ctaHeader) ctaHeader.hidden = true;
  if (userWrap) {
    userWrap.hidden = false;
    populateHeaderChip(userWrap, hint);
  }
}

function syncHeaderUI() {
  const loginTriggerHeader = document.querySelector('.header-actions .header-login');
  const ctaHeader = document.querySelector('.header-actions .btn-header-cta');
  const userWrap = ensureHeaderUserSlot();

  if (currentUser) {
    if (loginTriggerHeader) loginTriggerHeader.hidden = true;
    if (ctaHeader) ctaHeader.hidden = true;
    if (userWrap) {
      userWrap.hidden = false;
      const nome = currentProfile?.nome || currentUser.displayName || currentUser.email?.split('@')[0] || 'Membro';
      const avatarId = currentProfile?.avatar || (currentUser.photoURL ? 'google-photo' : 'avatar-crimson');
      const photoUrl = currentProfile?.foto || currentUser.photoURL || '';
      const handle = currentProfile?.username ? `@${currentProfile.username}` : currentUser.email || '';
      const needsVerify = !currentUser.emailVerified;
      const info = {
        nome,
        avatarId,
        photoUrl,
        handle,
        needsVerify,
        role: currentRole,
        roleLabel: currentRoleLabel,
        isAdmin: Boolean(currentIsAdmin),
        isStaff: Boolean(currentIsStaff),
      };
      populateHeaderChip(userWrap, info);
      writeHeaderHint(info);
    }
    document.documentElement.classList.remove('af-has-session-hint');
  } else {
    writeHeaderHint(null);
    if (loginTriggerHeader) loginTriggerHeader.hidden = false;
    if (ctaHeader) ctaHeader.hidden = false;
    if (userWrap) userWrap.hidden = true;
  }
}

export async function logoutUser() {
  await signOut(auth);
  if (document.body.dataset.protected === 'true') {
    location.href = '/';
  }
}

/* ============ Event Bindings inside Modal ============ */
function wireAuthModalEvents() {
  const modal = initModalDom();
  if (!modal) return;

  modal.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-auth-tab]');
    if (tab) {
      pendingMagicLinkConfirm = false;
      switchAuthView(tab.dataset.authTab);
      return;
    }
    const switcher = e.target.closest('[data-switch-view]');
    if (switcher) {
      pendingMagicLinkConfirm = false;
      switchAuthView(switcher.dataset.switchView);
      return;
    }
    const eyeBtn = e.target.closest('[data-toggle-pass]');
    if (eyeBtn) {
      const input = document.getElementById(eyeBtn.dataset.togglePass);
      if (!input) return;
      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      eyeBtn.setAttribute('aria-pressed', String(isPassword));
      eyeBtn.setAttribute('aria-label', isPassword ? 'Ocultar senha' : 'Mostrar senha');
      eyeBtn.innerHTML = isPassword ? EYE_OFF_SVG : EYE_OPEN_SVG;
      return;
    }
    if (e.target.closest('[data-google-auth]')) {
      handleGoogleSignIn(e.target.closest('[data-google-auth]'));
    }
  });

  // Ripple visual no clique dos botões principais
  modal.querySelectorAll('.af-ripple').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      const rect = btn.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      btn.style.setProperty('--rx', `${x}px`);
      btn.style.setProperty('--ry', `${y}px`);
      btn.classList.remove('is-rippling');
      void btn.offsetWidth;
      btn.classList.add('is-rippling');
    });
  });

  // Login com E-mail e Senha
  document.getElementById('af-form-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('.af-auth-submit');
    const email = form.email.value.trim();
    const password = form.password.value;

    if (!email || !password) {
      showModalAlert('Preencha seu e-mail e senha para entrar.');
      triggerFormShake();
      return;
    }

    setBtnLoading(submitBtn, true);
    showModalAlert('');
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await ensureUserDocument(cred.user);
      if (!cred.user.emailVerified) {
        showModalAlert(
          'Login realizado! Seu e-mail ainda não foi verificado.',
          'info',
          {
            label: 'Reenviar e-mail',
            onClick: async () => {
              await resendVerificationEmail();
              showModalAlert('E-mail de verificação reenviado! Confira sua caixa de entrada.', 'success');
            },
          }
        );
        setTimeout(() => handleSuccessNavigation(), 900);
      } else {
        await handleSuccessNavigation();
      }
    } catch (error) {
      showModalAlert(translateAuthError(error), 'error');
      triggerFormShake();
    } finally {
      setBtnLoading(submitBtn, false);
    }
  });

  // Criar Conta com E-mail e Senha
  document.getElementById('af-form-signup')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('.af-auth-submit');
    const nome = form.nome.value.trim();
    const email = form.email.value.trim();
    const password = form.password.value;
    const confirm = form.confirm.value;

    if (nome.length < 2) {
      showModalAlert('Informe seu nome completo.');
      triggerFormShake();
      return;
    }
    if (!email) {
      showModalAlert('Digite um endereço de e-mail válido.');
      triggerFormShake();
      return;
    }
    if (password.length < 6) {
      showModalAlert('A senha deve ter pelo menos 6 caracteres.');
      triggerFormShake();
      return;
    }
    if (password !== confirm) {
      showModalAlert('As senhas não conferem. Verifique e tente novamente.');
      triggerFormShake();
      return;
    }

    setBtnLoading(submitBtn, true);
    showModalAlert('');
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: nome });
      await ensureUserDocument(cred.user, { nome });
      let verifyNotice = 'Conta criada! Enviamos um e-mail de verificação para confirmar sua conta.';
      try {
        await sendEmailVerification(cred.user);
      } catch {
        verifyNotice = 'Conta criada com sucesso! Você pode verificar seu e-mail no perfil.';
      }
      showModalAlert(verifyNotice, 'success', {
        label: 'Reenviar e-mail',
        onClick: async () => {
          await resendVerificationEmail();
          showModalAlert('Novo e-mail de verificação enviado!', 'success');
        },
      });
      setTimeout(() => handleSuccessNavigation('/perfil'), 1100);
    } catch (error) {
      showModalAlert(translateAuthError(error), 'error');
      triggerFormShake();
    } finally {
      setBtnLoading(submitBtn, false);
    }
  });

  // Esqueci minha senha
  document.getElementById('af-form-reset')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('.af-auth-submit');
    const email = form.email.value.trim();
    if (!email) {
      showModalAlert('Informe o e-mail cadastrado para redefinir a senha.');
      triggerFormShake();
      return;
    }
    setBtnLoading(submitBtn, true);
    showModalAlert('');
    try {
      await sendPasswordResetEmail(auth, email);
      showModalAlert('Enviamos um link de redefinição para o seu e-mail. Confira a caixa de entrada e o spam.', 'success');
    } catch (error) {
      showModalAlert(translateAuthError(error), 'error');
      triggerFormShake();
    } finally {
      setBtnLoading(submitBtn, false);
    }
  });

  // Link Mágico
  document.getElementById('af-form-magic')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const submitBtn = form.querySelector('.af-auth-submit');
    const email = form.email.value.trim();
    if (!email) {
      showModalAlert('Digite um endereço de e-mail válido.');
      triggerFormShake();
      return;
    }

    setBtnLoading(submitBtn, true);
    showModalAlert('');
    try {
      if (pendingMagicLinkConfirm && isSignInWithEmailLink(auth, location.href)) {
        const result = await signInWithEmailLink(auth, email, location.href);
        localStorage.removeItem(MAGIC_EMAIL_KEY);
        pendingMagicLinkConfirm = false;
        await ensureUserDocument(result.user);
        cleanMagicLinkQuery();
        await handleSuccessNavigation('/perfil');
        return;
      }

      const continueUrl = `${location.origin}${location.pathname}`;
      await sendSignInLinkToEmail(auth, email, {
        url: continueUrl,
        handleCodeInApp: true,
      });
      localStorage.setItem(MAGIC_EMAIL_KEY, email);
      showModalAlert(`Link mágico enviado para ${email}! Abra o link no seu e-mail para entrar automaticamente.`, 'success');
    } catch (error) {
      showModalAlert(translateAuthError(error), 'error');
      triggerFormShake();
    } finally {
      setBtnLoading(submitBtn, false);
    }
  });
}

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  await ensureUserDocument(result.user);
  return result.user;
}

async function handleGoogleSignIn(btn) {
  setBtnLoading(btn, true);
  showModalAlert('');
  try {
    await signInWithGoogle();
    await handleSuccessNavigation();
  } catch (error) {
    showModalAlert(translateAuthError(error), 'error');
    triggerFormShake();
  } finally {
    setBtnLoading(btn, false);
  }
}

function cleanMagicLinkQuery() {
  const url = new URL(location.href);
  ['apiKey', 'oobCode', 'mode', 'lang', 'continueUrl'].forEach((k) => url.searchParams.delete(k));
  history.replaceState({}, '', url.toString());
}

async function checkMagicLinkOnLoad() {
  if (!isSignInWithEmailLink(auth, location.href)) return;
  const savedEmail = localStorage.getItem(MAGIC_EMAIL_KEY);
  if (!savedEmail) {
    pendingMagicLinkConfirm = true;
    openAuthModal('magic', 'Confirme seu e-mail para concluir o login via link mágico.');
    return;
  }
  try {
    const result = await signInWithEmailLink(auth, savedEmail, location.href);
    localStorage.removeItem(MAGIC_EMAIL_KEY);
    await ensureUserDocument(result.user);
    cleanMagicLinkQuery();
    const target = consumeIntendedRedirect();
    if (target) location.href = target;
  } catch (error) {
    pendingMagicLinkConfirm = true;
    openAuthModal('magic', translateAuthError(error));
  }
}

/* ============ Triggers e Proteção de Rotas ============ */
function bindGlobalAuthTriggers() {
  document.addEventListener('click', (e) => {
    if (!(e.target instanceof Element)) return;
    const trigger = e.target.closest('.login-trigger, [data-requires-auth]');
    if (!trigger) return;

    const intended = trigger.dataset.redirect || trigger.getAttribute('href') || '';
    if (!currentUser) {
      e.preventDefault();
      e.stopImmediatePropagation();
      const notice = trigger.dataset.authNotice || '';
      openAuthModal('login', notice, intended.startsWith('#') ? '' : intended);
      return;
    }

    if (trigger.classList.contains('login-trigger') && !trigger.dataset.requiresAuth) {
      e.preventDefault();
      location.href = '/perfil';
    }
  }, true);
}

window.HiKalebAuth = {
  openModal: openAuthModal,
  closeModal: closeAuthModal,
  logout: logoutUser,
  signInWithGoogle,
  onAuthChange: onHiKalebAuth,
  waitForAuth,
  getCurrentUser: () => currentUser,
  getRole: () => currentRole,
  getRoleLabel: () => currentRoleLabel,
  isOwner: () => currentIsOwner,
  isAdmin: () => currentIsAdmin,
  isModerator: () => currentIsModerator,
  hasStaffAccess: () => currentIsStaff,
};

async function findActiveInviteForUser(user) {
  if (!isVerifiedGoogleUserClient(user)) return null;
  const emailLower = String(user.email || '').trim().toLowerCase();
  if (!emailLower || isOwnerEmail(emailLower)) return null;
  try {
    const q = query(
      collection(db, 'team_invites'),
      where('email', '==', emailLower),
      limit(5)
    );
    const snap = await getDocs(q);
    let chosen = null;
    snap.forEach((d) => {
      const data = d.data() || {};
      if (data.active === true && ['admin', 'moderador'].includes(data.role)) {
        if (!chosen || data.role === 'admin') {
          chosen = { inviteId: d.id, ...data };
        }
      }
    });
    return chosen;
  } catch {
    return null;
  }
}

/* ============ Bootstrap ============ */
applyHeaderHintOnBoot();
wireAuthModalEvents();
bindGlobalAuthTriggers();
checkMagicLinkOnLoad();

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  if (unsubProfile) {
    unsubProfile();
    unsubProfile = null;
  }
  if (unsubAdmin) {
    unsubAdmin();
    unsubAdmin = null;
  }

  if (user) {
    currentRole = 'membro';
    currentRoleLabel = '';
    currentIsOwner = false;
    currentIsAdmin = false;
    currentIsModerator = false;
    currentIsStaff = false;
    adminChecked = false;
    lastAdminError = null;
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    ensureUserDocument(user).catch((err) => console.error(err));
    unsubProfile = onSnapshot(
      userRef,
      (snap) => {
        currentProfile = snap.exists() ? snap.data() : null;
        syncHeaderUI();
        notifyAuthState();
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, userPath);
      }
    );

    const adminPath = `admins/${user.uid}`;
    const adminRef = doc(db, 'admins', user.uid);
    const isGoogleVerified = isVerifiedGoogleUserClient(user);
    const isOwnerAccount = isVerifiedBootstrapAdmin(user);
    const emailLower = String(user.email || '').trim().toLowerCase();
    let syncAttempted = false;

    const applyResolvedStaffState = (role, roleLabel) => {
      currentRole = role || 'membro';
      currentRoleLabel = roleLabel || defaultRoleLabel(role);
      currentIsOwner = role === 'dono';
      currentIsAdmin = role === 'dono' || role === 'admin';
      currentIsModerator = role === 'moderador' || currentIsAdmin;
      currentIsStaff = currentIsAdmin || currentIsModerator;
    };

    const evaluateStaffAccess = async (adminSnap) => {
      lastAdminError = null;
      const existingData = adminSnap.exists() ? (adminSnap.data() || {}) : null;

      if (isOwnerAccount) {
        applyResolvedStaffState('dono', 'Dono');
        if (!syncAttempted) {
          syncAttempted = true;
          if (!existingData) {
            setDoc(adminRef, {
              uid: user.uid,
              email: emailLower.slice(0, 120),
              role: 'dono',
              roleLabel: 'Dono',
              inviteId: '',
              active: true,
              nota: 'Dono (Google)',
              criadoEm: serverTimestamp(),
              criadoPor: user.uid,
              atualizadoEm: serverTimestamp(),
            }).catch((err) => console.error('Erro ao registrar dono:', err));
          } else if (existingData.role !== 'dono' || existingData.active !== true || existingData.roleLabel !== 'Dono') {
            updateDoc(adminRef, {
              email: emailLower.slice(0, 120),
              role: 'dono',
              roleLabel: 'Dono',
              inviteId: '',
              active: true,
              atualizadoEm: serverTimestamp(),
            }).catch(() => {});
          }
        }
        adminChecked = true;
        syncHeaderUI();
        notifyAuthState();
        return;
      }

      if (isGoogleVerified) {
        const invite = await findActiveInviteForUser(user);
        if (invite) {
          const role = invite.role === 'admin' ? 'admin' : 'moderador';
          const label = String(invite.roleLabel || defaultRoleLabel(role)).trim().slice(0, 40) || defaultRoleLabel(role);
          applyResolvedStaffState(role, label);

          if (!syncAttempted) {
            syncAttempted = true;
            if (!existingData) {
              setDoc(adminRef, {
                uid: user.uid,
                email: emailLower.slice(0, 120),
                role,
                roleLabel: label,
                inviteId: invite.inviteId,
                active: true,
                nota: String(invite.nota || 'Cargo via convite Google').slice(0, 160),
                criadoEm: serverTimestamp(),
                criadoPor: user.uid,
                atualizadoEm: serverTimestamp(),
              }).catch((err) => console.error('Erro ao ativar convite de equipe:', err));
            } else if (
              existingData.role !== role ||
              existingData.roleLabel !== label ||
              existingData.inviteId !== invite.inviteId ||
              existingData.active !== true
            ) {
              updateDoc(adminRef, {
                email: emailLower.slice(0, 120),
                role,
                roleLabel: label,
                inviteId: invite.inviteId,
                active: true,
                nota: String(invite.nota || existingData.nota || 'Cargo via convite Google').slice(0, 160),
                atualizadoEm: serverTimestamp(),
              }).catch(() => {});
            }
          }
          adminChecked = true;
          syncHeaderUI();
          notifyAuthState();
          return;
        }

        if (
          existingData &&
          existingData.active === true &&
          !existingData.inviteId &&
          ['admin', 'moderador'].includes(existingData.role) &&
          String(existingData.email || '').trim().toLowerCase() === emailLower
        ) {
          applyResolvedStaffState(existingData.role, existingData.roleLabel || defaultRoleLabel(existingData.role));
          adminChecked = true;
          syncHeaderUI();
          notifyAuthState();
          return;
        }
      }

      applyResolvedStaffState('membro', '');
      adminChecked = true;
      syncHeaderUI();
      notifyAuthState();
    };

    unsubAdmin = onSnapshot(
      adminRef,
      (snap) => {
        evaluateStaffAccess(snap);
      },
      (error) => {
        lastAdminError = error;
        applyResolvedStaffState('membro', '');
        adminChecked = true;
        syncHeaderUI();
        notifyAuthState();
        handleFirestoreError(error, OperationType.GET, adminPath);
      }
    );
  } else {
    currentProfile = null;
    currentRole = 'guest';
    currentRoleLabel = '';
    currentIsOwner = false;
    currentIsAdmin = false;
    currentIsModerator = false;
    currentIsStaff = false;
    lastAdminError = null;
    adminChecked = true;
  }

  syncHeaderUI();
  authResolved = true;
  while (authWaiters.length) {
    authWaiters.shift()(currentUser);
  }
  notifyAuthState();

  // Proteção de rotas privadas (/perfil, /admin e áreas protegidas)
  if (document.body.dataset.protected === 'true' && !user) {
    const pageName = location.pathname.replace(/^\/+/, '') || 'perfil';
    const safeTarget = sanitizeRedirectTarget(pageName) || '/perfil';
    location.replace(`/?login=1&redirect=${encodeURIComponent(safeTarget)}`);
    return;
  }

  // Se caiu na home redirecionado por rota protegida (?login=1), abre o modal automaticamente
  const params = new URLSearchParams(location.search);
  if (!user && params.get('login') === '1') {
    const redirectParam = params.get('redirect') || '';
    const notice = redirectParam
      ? 'Faça login para continuar para a área solicitada.'
      : 'Entre ou crie sua conta hi_kaleb.';
    openAuthModal('login', notice, redirectParam);
  }
});
