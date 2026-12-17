import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  initializeFirestore,
  getFirestore,
  doc,
  getDocFromServer,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const configRes = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
if (!configRes.ok) {
  throw new Error('Não foi possível carregar a configuração do Firebase.');
}
export const firebaseConfig = await configRes.json();

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
auth.languageCode = 'pt-BR';

const firestoreDbId = firebaseConfig.firestoreDatabaseId || undefined;
let firestoreInstance;
try {
  firestoreInstance = initializeFirestore(
    app,
    { experimentalForceLongPolling: true },
    firestoreDbId
  );
} catch {
  firestoreInstance = firestoreDbId ? getFirestore(app, firestoreDbId) : getFirestore(app);
}
export const db = firestoreInstance;

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
});

export function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo: (auth.currentUser?.providerData || []).map((provider) => ({
        providerId: provider.providerId ?? null,
        email: provider.email ?? null,
      })),
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Verifique a configuração do Firebase: cliente offline.');
    }
  }
}
testConnection();

export function translateAuthError(error) {
  const code = error?.code || '';
  const map = {
    'auth/email-already-in-use': 'Este e-mail já está em uso por outra conta.',
    'auth/invalid-email': 'Digite um endereço de e-mail válido.',
    'auth/weak-password': 'A senha é muito fraca. Use pelo menos 6 caracteres.',
    'auth/wrong-password': 'Senha incorreta. Tente novamente ou recupere sua senha.',
    'auth/user-not-found': 'Nenhuma conta encontrada com este e-mail.',
    'auth/invalid-credential': 'E-mail ou senha inválidos. Confira os dados e tente novamente.',
    'auth/too-many-requests': 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.',
    'auth/user-disabled': 'Esta conta foi desativada pelo administrador.',
    'auth/popup-closed-by-user': 'O login com Google foi cancelado antes da conclusão.',
    'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Permita pop-ups e tente novamente.',
    'auth/cancelled-popup-request': 'Outra janela de login já está aberta. Aguarde ou tente novamente.',
    'auth/operation-not-allowed': 'Este método de login ainda não foi ativado no console do Firebase.',
    'auth/unauthorized-domain': 'Este domínio ainda não está autorizado nas configurações do Firebase Auth.',
    'auth/network-request-failed': 'Falha de conexão. Verifique sua internet e tente novamente.',
    'auth/expired-action-code': 'Este link expirou. Solicite um novo link de acesso.',
    'auth/invalid-action-code': 'Este link de acesso é inválido ou já foi utilizado.',
    'auth/account-exists-with-different-credential': 'Já existe uma conta com este e-mail usando outro método de login.',
    'auth/requires-recent-login': 'Por segurança, entre novamente na sua conta para concluir esta ação.',
  };
  return map[code] || 'Não foi possível concluir a operação. Tente novamente em instantes.';
}

export const BANNER_PRESETS = [
  {
    id: 'banner-crimson',
    label: 'hi_kaleb Violet',
    style: 'radial-gradient(80% 110% at 85% 15%, rgba(139,92,246,.52) 0%, rgba(109,40,217,.26) 45%, rgba(12,12,18,1) 100%)',
    image: '',
  },
  {
    id: 'banner-studio',
    label: 'Studio Motion',
    style: 'linear-gradient(135deg, rgba(139,92,246,.32) 0%, rgba(16,12,24,.75) 55%, rgba(10,10,16,1) 100%)',
    image: '',
  },
  {
    id: 'banner-aurora',
    label: 'Nebula FX',
    style: 'radial-gradient(70% 100% at 15% 20%, rgba(139,92,246,.46) 0%, rgba(167,139,250,.26) 48%, rgba(11,12,18,1) 100%)',
    image: '',
  },
  {
    id: 'banner-cyber',
    label: 'Cyber Motion',
    style: 'radial-gradient(75% 100% at 80% 25%, rgba(6,182,212,.42) 0%, rgba(59,130,246,.22) 48%, rgba(11,13,20,1) 100%)',
    image: '',
  },
  {
    id: 'banner-planos',
    label: 'Dark Violet Mesh',
    style: 'radial-gradient(80% 100% at 50% 0%, rgba(139,92,246,.34) 0%, rgba(76,29,149,.22) 50%, rgba(10,10,16,1) 100%)',
    image: '',
  },
  {
    id: 'banner-gold',
    label: 'Cinema 35mm',
    style: 'radial-gradient(80% 100% at 22% 18%, rgba(245,158,11,.38) 0%, rgba(139,92,246,.22) 50%, rgba(13,11,14,1) 100%)',
    image: '',
  },
];

export const AVATAR_PRESETS = [
  { id: 'avatar-crimson', label: 'Bolt Violet', bg: 'linear-gradient(135deg,#8B5CF6,#4C1D95)', accent: '#EDE9FE', kind: 'bolt' },
  { id: 'avatar-cyber', label: 'Cyber', bg: 'linear-gradient(135deg,#06b6d4,#1e3a8a)', accent: '#cffafe', kind: 'headphones' },
  { id: 'avatar-violet', label: 'VFX', bg: 'linear-gradient(135deg,#7c3aed,#2e1065)', accent: '#ede9fe', kind: 'glasses' },
  { id: 'avatar-gold', label: 'Director', bg: 'linear-gradient(135deg,#f59e0b,#78350f)', accent: '#fef3c7', kind: 'cap' },
  { id: 'avatar-emerald', label: 'Render', bg: 'linear-gradient(135deg,#10b981,#064e3b)', accent: '#d1fae5', kind: 'hoodie' },
  { id: 'avatar-rose', label: 'Pulse', bg: 'linear-gradient(135deg,#a78bfa,#5b21b6)', accent: '#f5f3ff', kind: 'spark' },
  { id: 'avatar-slate', label: 'Mono', bg: 'linear-gradient(135deg,#52525b,#18181b)', accent: '#f4f4f5', kind: 'camera' },
  { id: 'avatar-flame', label: 'Visor', bg: 'linear-gradient(135deg,#8B5CF6,#1e1b4b)', accent: '#ede9fe', kind: 'visor' },
  { id: 'avatar-indigo', label: 'Motion', bg: 'linear-gradient(135deg,#6366f1,#1e1b4b)', accent: '#e0e7ff', kind: 'prism' },
  { id: 'avatar-studio', label: 'hi_kaleb', bg: 'linear-gradient(135deg,#8B5CF6,#111827)', accent: '#ffffff', kind: 'hk' },
];

export function renderAvatarMarkup(avatarId, photoUrl = '', nome = 'K') {
  const safeUrl = typeof photoUrl === 'string' && /^https?:\/\//i.test(photoUrl) ? photoUrl : '';
  if (avatarId === 'google-photo' && safeUrl) {
    const initial = escapeHtml((nome || 'K').trim().charAt(0).toUpperCase());
    return `<img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(nome)}" referrerpolicy="no-referrer" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'af-av-fallback',textContent:'${initial}'}))">`;
  }
  const preset = AVATAR_PRESETS.find((p) => p.id === avatarId) || AVATAR_PRESETS[0];
  const glyphMap = {
    visor: '<circle cx="32" cy="25" r="11" fill="#11131a"/><rect x="20" y="21" width="24" height="7" rx="3.5" fill="currentColor"/><path d="M16 54c1.5-10 8-15 16-15s14.5 5 16 15" fill="#11131a"/>',
    headphones: '<path d="M18 32v-4a14 14 0 0 1 28 0v4" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><rect x="14" y="28" width="6" height="11" rx="3" fill="currentColor"/><rect x="44" y="28" width="6" height="11" rx="3" fill="currentColor"/><circle cx="32" cy="27" r="9.5" fill="#11131a"/><path d="M17 55c2-9.5 8-14 15-14s13 4.5 15 14" fill="#11131a"/>',
    glasses: '<circle cx="32" cy="25" r="10.5" fill="#11131a"/><circle cx="27" cy="25" r="4.2" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="37" cy="25" r="4.2" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M31.2 25h1.6" stroke="currentColor" stroke-width="2.2"/><path d="M17 55c2-10 8-14.5 15-14.5s13 4.5 15 14.5" fill="#11131a"/>',
    cap: '<path d="M20 23c1-7 6-11 12-11s11 4 12 11l7 2.5H19z" fill="currentColor"/><circle cx="32" cy="29" r="9" fill="#11131a"/><path d="M17 55c2-9 8-13.5 15-13.5s13 4.5 15 13.5" fill="#11131a"/>',
    hoodie: '<path d="M16 55c1.5-14 7-21 16-21s14.5 7 16 21z" fill="#11131a"/><circle cx="32" cy="26" r="10" fill="currentColor" opacity=".9"/><circle cx="28.5" cy="25.5" r="1.6" fill="#11131a"/><circle cx="35.5" cy="25.5" r="1.6" fill="#11131a"/>',
    spark: '<path d="M32 14l4.2 11.8L48 30l-11.8 4.2L32 46l-4.2-11.8L16 30l11.8-4.2z" fill="currentColor"/>',
    camera: '<rect x="16" y="22" width="32" height="22" rx="6" fill="#11131a"/><circle cx="32" cy="33" r="6.5" fill="none" stroke="currentColor" stroke-width="2.8"/><circle cx="42" cy="27" r="1.8" fill="currentColor"/>',
    bolt: '<path d="M35 13L20 34h11l-2 17 15-21H33z" fill="currentColor"/>',
    prism: '<polygon points="32,14 48,44 16,44" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><polygon points="32,23 41,40 23,40" fill="currentColor" opacity=".85"/>',
    hk: '<path d="M17 17h7.5v11.5h11V17H43v30h-7.5V35.5h-11V47H17V17zm17.5-4l-6 14h6.5l-4 14 9-16h-6.5l1-12z" fill="currentColor"/>',
  };
  const glyph = glyphMap[preset.kind] || glyphMap.hk;
  return `<span class="af-av-art" style="background:${preset.bg};color:${preset.accent}"><svg viewBox="0 0 64 64" aria-hidden="true">${glyph}</svg></span>`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function sanitizeUsername(raw, fallback = 'criador') {
  const cleaned = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 36);
  if (cleaned.length >= 2) return cleaned;
  return (fallback.replace(/[^a-z0-9._-]/gi, '').toLowerCase() || 'criador').padEnd(2, '0').slice(0, 36);
}

export function buildDefaultUserProfile(user, overrides = {}) {
  const email = (user?.email || overrides.email || '').slice(0, 120);
  const rawName = (overrides.nome || user?.displayName || email.split('@')[0] || 'Membro hi_kaleb').trim();
  const nome = (rawName || 'Membro hi_kaleb').slice(0, 80);
  const baseHandle = email.split('@')[0] || nome;
  const username = sanitizeUsername(overrides.username || baseHandle, 'hikaleb');
  const foto = (user?.photoURL || '').slice(0, 500);

  return {
    uid: user.uid,
    nome,
    email,
    username,
    foto,
    cargo: String(overrides.cargo || 'Editor de Vídeo & Designer').slice(0, 80),
    descricao: String(
      overrides.descricao || 'Acompanhando projetos, presets e recursos criativos no portfólio hi_kaleb.'
    ).slice(0, 320),
    banner: String(overrides.banner || 'banner-crimson').slice(0, 200),
    avatar: String(overrides.avatar || (foto ? 'google-photo' : 'avatar-crimson')).slice(0, 200),
    plano: 'Gratuito',
    aulasAssistidas: 0,
    projetos: 0,
    diasAtivo: 1,
    instagram: '',
    youtube: '',
    behance: '',
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp(),
  };
}
