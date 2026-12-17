import {
  updateProfile,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  doc,
  updateDoc,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  auth,
  db,
  OperationType,
  handleFirestoreError,
  BANNER_PRESETS,
  AVATAR_PRESETS,
  renderAvatarMarkup,
  sanitizeUsername,
  escapeHtml,
} from './firebase.js';
import {
  onHiKalebAuth,
  resendVerificationEmail,
  logoutUser,
  ensureUserDocument,
} from './auth.js';
import { subscribeDownloadVault } from './downloads-cart.js';

const skeletonEl = document.getElementById('pf-skeleton');
const cardEl = document.getElementById('pf-card');
const bannerEl = document.getElementById('pf-banner');
const avatarEl = document.getElementById('pf-avatar');
const nameEl = document.getElementById('pf-name');
const handleEl = document.getElementById('pf-handle');
const planBadgeEl = document.getElementById('pf-plan-badge');
const roleEl = document.getElementById('pf-role');
const bioEl = document.getElementById('pf-bio');
const uidValEl = document.getElementById('pf-uid-val');
const copyUidBtn = document.getElementById('pf-copy-uid');
const socialsEl = document.getElementById('pf-socials');
const verifyBarEl = document.getElementById('pf-verify-bar');
const verifyEmailSpan = document.getElementById('pf-verify-email');
const resendBtn = document.getElementById('pf-resend-btn');
const refreshVerifyBtn = document.getElementById('pf-check-verify-btn');
const verifyFeedbackEl = document.getElementById('pf-verify-feedback');

const viewPanelEl = document.getElementById('pf-view-panel');
const editPanelEl = document.getElementById('pf-edit-panel');
const editToggleBtn = document.getElementById('pf-edit-btn');
const logoutBtn = document.getElementById('pf-logout-btn');
const cancelEditBtn = document.getElementById('pf-cancel-btn');
const editForm = document.getElementById('pf-edit-form');
const saveBtn = document.getElementById('pf-save-btn');
const saveMsgEl = document.getElementById('pf-edit-msg');

const bannerPickerEl = document.getElementById('pf-banner-picker');
const avatarPickerEl = document.getElementById('pf-avatar-picker');

const inputNome = document.getElementById('pf-input-nome');
const inputUsername = document.getElementById('pf-input-username');
const inputCargo = document.getElementById('pf-input-cargo');
const inputDesc = document.getElementById('pf-input-desc');
const inputInsta = document.getElementById('pf-input-instagram');
const inputYt = document.getElementById('pf-input-youtube');
const inputBehance = document.getElementById('pf-input-behance');

const statAulasEl = document.getElementById('pf-stat-aulas');
const statProjetosEl = document.getElementById('pf-stat-projetos');
const statDiasEl = document.getElementById('pf-stat-dias');
const dlSummaryEl = document.getElementById('pf-dl-summary');
const dlRecentEl = document.getElementById('pf-dl-recent');
const downloadsBoxEl = document.getElementById('pf-downloads-box');
const footerActionsEl = document.getElementById('pf-footer-actions');

let activeUser = null;
let activeProfile = null;
let selectedBanner = 'banner-crimson';
let selectedAvatar = 'avatar-crimson';
let statsAnimatedOnce = false;
let ensureAttemptedForUid = null;

function applyBannerStyle(bannerId) {
  if (!bannerEl) return;
  const preset = BANNER_PRESETS.find((b) => b.id === bannerId) || BANNER_PRESETS[0];
  bannerEl.style.backgroundImage = preset.image
    ? `${preset.style}, url('${preset.image}')`
    : preset.style;
}

function animateCounter(el, targetValue, duration = 900) {
  if (!el) return;
  const target = Math.max(0, Number(targetValue) || 0);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    el.textContent = String(target);
    return;
  }
  const startTime = performance.now();
  const step = (now) => {
    const progress = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = String(Math.round(target * eased));
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderSocialLinks(profile) {
  if (!socialsEl) return;
  const links = [];

  const insta = (profile?.instagram || '').trim().replace(/^@/, '');
  if (insta) {
    links.push({
      label: 'Instagram',
      href: `https://instagram.com/${encodeURIComponent(insta)}`,
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="17.5" cy="6.5" r="1.2" fill="currentColor"/></svg>',
    });
  }

  const yt = (profile?.youtube || '').trim().replace(/^@/, '');
  if (yt) {
    links.push({
      label: 'YouTube',
      href: `https://youtube.com/@${encodeURIComponent(yt)}`,
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="M10 9.5l5 2.5-5 2.5z" fill="currentColor"/></svg>',
    });
  }

  const beh = (profile?.behance || '').trim().replace(/^@/, '');
  if (beh) {
    links.push({
      label: 'Behance',
      href: `https://behance.net/${encodeURIComponent(beh)}`,
      svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5.5a2.8 2.8 0 0 1 0 5.5H3V7zm0 5.5h6a3 3 0 0 1 0 6H3v-6zM15 9h6M14 15.5a3.5 3.5 0 1 1 7 0h-7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    });
  }

  if (!links.length) {
    socialsEl.innerHTML = `<span class="pf-social-empty">Adicione suas redes em <strong>Editar perfil</strong></span>`;
    return;
  }

  socialsEl.innerHTML = links
    .map(
      (item) =>
        `<a class="pf-social-btn" href="${escapeHtml(item.href)}" target="_blank" rel="noopener" aria-label="${escapeHtml(item.label)}" title="${escapeHtml(item.label)}">${item.svg}</a>`
    )
    .join('');
}

function renderPickers(user) {
  if (bannerPickerEl) {
    bannerPickerEl.innerHTML = BANNER_PRESETS.map((b) => {
      const bg = b.image ? `${b.style}, url('${b.image}')` : b.style;
      const isSelected = b.id === selectedBanner;
      return `
        <button type="button" class="pf-banner-choice ${isSelected ? 'is-selected' : ''}" data-pick-banner="${escapeHtml(b.id)}" style="background-image:${bg}" title="${escapeHtml(b.label)}" aria-label="Banner ${escapeHtml(b.label)}">
          <span>${escapeHtml(b.label)}</span>
        </button>
      `;
    }).join('');
  }

  if (avatarPickerEl) {
    const items = [...AVATAR_PRESETS];
    if (user?.photoURL) {
      items.unshift({ id: 'google-photo', label: 'Google' });
    }
    avatarPickerEl.innerHTML = items
      .map((item) => {
        const isSelected = item.id === selectedAvatar;
        const markup = renderAvatarMarkup(item.id, user?.photoURL || '', activeProfile?.nome || user?.displayName || 'A');
        return `
          <button type="button" class="pf-icon-choice ${isSelected ? 'is-selected' : ''}" data-pick-avatar="${escapeHtml(item.id)}" title="${escapeHtml(item.label)}" aria-label="Avatar ${escapeHtml(item.label)}">
            ${markup}
          </button>
        `;
      })
      .join('');
  }
}

function hydrateView(user, profile) {
  if (!user || !profile) return;

  if (skeletonEl) skeletonEl.hidden = true;
  if (cardEl) {
    cardEl.hidden = false;
    requestAnimationFrame(() => cardEl.classList.add('is-loaded'));
  }

  selectedBanner = profile.banner || 'banner-crimson';
  selectedAvatar = profile.avatar || (user.photoURL ? 'google-photo' : 'avatar-crimson');

  applyBannerStyle(selectedBanner);
  if (avatarEl) {
    avatarEl.innerHTML = renderAvatarMarkup(selectedAvatar, profile.foto || user.photoURL || '', profile.nome);
  }
  if (nameEl) nameEl.textContent = profile.nome || 'Membro hi_kaleb';
  if (handleEl) handleEl.textContent = `@${profile.username || 'hikaleb'}`;
  if (planBadgeEl) {
    const planLabel = profile.plano || 'Gratuito';
    planBadgeEl.textContent = `Perfil ${planLabel}`;
    planBadgeEl.dataset.plan = planLabel;
  }
  if (roleEl) roleEl.textContent = profile.cargo || 'Editor de Vídeo & Designer';
  if (bioEl) bioEl.textContent = profile.descricao || 'Acompanhando projetos, presets e recursos criativos no portfólio hi_kaleb.';
  if (uidValEl) uidValEl.textContent = user.uid;

  renderSocialLinks(profile);

  // Verificação de e-mail
  if (verifyBarEl) {
    verifyBarEl.hidden = Boolean(user.emailVerified);
    if (verifyEmailSpan) verifyEmailSpan.textContent = user.email || profile.email || '';
  }

  // Estatísticas com contagem animada
  if (!statsAnimatedOnce) {
    statsAnimatedOnce = true;
    animateCounter(statAulasEl, profile.aulasAssistidas ?? 0, 800);
    animateCounter(statProjetosEl, profile.projetos ?? 0, 850);
    animateCounter(statDiasEl, profile.diasAtivo ?? 1, 900);
  } else {
    if (statAulasEl) statAulasEl.textContent = String(profile.aulasAssistidas ?? 0);
    if (statProjetosEl) statProjetosEl.textContent = String(profile.projetos ?? 0);
    if (statDiasEl) statDiasEl.textContent = String(profile.diasAtivo ?? 1);
  }

  renderPickers(user);
}

function openEditMode() {
  if (!activeProfile) return;
  selectedBanner = activeProfile.banner || 'banner-crimson';
  selectedAvatar = activeProfile.avatar || (activeUser?.photoURL ? 'google-photo' : 'avatar-crimson');
  if (inputNome) inputNome.value = activeProfile.nome || '';
  if (inputUsername) inputUsername.value = activeProfile.username || '';
  if (inputCargo) inputCargo.value = activeProfile.cargo || '';
  if (inputDesc) inputDesc.value = activeProfile.descricao || '';
  if (inputInsta) inputInsta.value = activeProfile.instagram || '';
  if (inputYt) inputYt.value = activeProfile.youtube || '';
  if (inputBehance) inputBehance.value = activeProfile.behance || '';
  if (saveMsgEl) saveMsgEl.hidden = true;
  renderPickers(activeUser);

  if (viewPanelEl) viewPanelEl.hidden = true;
  if (editPanelEl) editPanelEl.hidden = false;
  if (editToggleBtn) editToggleBtn.hidden = true;
  inputNome?.focus();
}

function closeEditMode() {
  if (activeProfile) {
    applyBannerStyle(activeProfile.banner || 'banner-crimson');
    if (avatarEl) {
      avatarEl.innerHTML = renderAvatarMarkup(
        activeProfile.avatar || 'avatar-crimson',
        activeProfile.foto || activeUser?.photoURL || '',
        activeProfile.nome
      );
    }
  }
  if (editPanelEl) editPanelEl.hidden = true;
  if (viewPanelEl) viewPanelEl.hidden = false;
  if (editToggleBtn) editToggleBtn.hidden = false;
}

function showEditMsg(msg, isError = true) {
  if (!saveMsgEl) return;
  saveMsgEl.textContent = msg;
  saveMsgEl.className = `pf-edit-msg ${isError ? 'is-error' : 'is-success'}`;
  saveMsgEl.hidden = false;
}

/* ============ Eventos ============ */
bannerPickerEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pick-banner]');
  if (!btn) return;
  selectedBanner = btn.dataset.pickBanner;
  bannerPickerEl.querySelectorAll('.pf-banner-choice').forEach((el) => {
    el.classList.toggle('is-selected', el === btn);
  });
  applyBannerStyle(selectedBanner);
});

avatarPickerEl?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pick-avatar]');
  if (!btn) return;
  selectedAvatar = btn.dataset.pickAvatar;
  avatarPickerEl.querySelectorAll('.pf-icon-choice').forEach((el) => {
    el.classList.toggle('is-selected', el === btn);
  });
  if (avatarEl) {
    avatarEl.innerHTML = renderAvatarMarkup(
      selectedAvatar,
      activeProfile?.foto || activeUser?.photoURL || '',
      inputNome?.value || activeProfile?.nome || 'A'
    );
  }
});

editToggleBtn?.addEventListener('click', openEditMode);
cancelEditBtn?.addEventListener('click', closeEditMode);
logoutBtn?.addEventListener('click', () => logoutUser());
copyUidBtn?.addEventListener('click', async () => {
  if (!activeUser?.uid || !uidValEl) return;
  try {
    await navigator.clipboard.writeText(activeUser.uid);
    const original = activeUser.uid;
    uidValEl.textContent = 'Copiado!';
    setTimeout(() => {
      if (uidValEl) uidValEl.textContent = original;
    }, 1500);
  } catch {
    // fallback silencioso
  }
});

resendBtn?.addEventListener('click', async () => {
  resendBtn.disabled = true;
  resendBtn.textContent = 'Enviando...';
  if (verifyFeedbackEl) verifyFeedbackEl.hidden = true;
  try {
    await resendVerificationEmail();
    if (verifyFeedbackEl) {
      verifyFeedbackEl.textContent = 'E-mail de verificação enviado! Confira sua caixa de entrada e spam.';
      verifyFeedbackEl.hidden = false;
    }
  } catch (err) {
    if (verifyFeedbackEl) {
      verifyFeedbackEl.textContent = 'Aguarde alguns instantes antes de reenviar novamente.';
      verifyFeedbackEl.hidden = false;
    }
    console.error(err);
  } finally {
    resendBtn.disabled = false;
    resendBtn.textContent = 'Reenviar e-mail';
  }
});

refreshVerifyBtn?.addEventListener('click', async () => {
  if (!auth.currentUser) return;
  refreshVerifyBtn.disabled = true;
  refreshVerifyBtn.textContent = 'Verificando...';
  try {
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified && verifyBarEl) {
      verifyBarEl.hidden = true;
    } else if (verifyFeedbackEl) {
      verifyFeedbackEl.textContent = 'Ainda não confirmado. Clique no link enviado ao seu e-mail.';
      verifyFeedbackEl.hidden = false;
    }
  } finally {
    refreshVerifyBtn.disabled = false;
    refreshVerifyBtn.textContent = 'Já verifiquei';
  }
});

editForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!activeUser) return;

  const nome = (inputNome?.value || '').trim().slice(0, 80);
  const username = sanitizeUsername(inputUsername?.value || '', activeProfile?.username || 'editor');
  const cargo = (inputCargo?.value || '').trim().slice(0, 80);
  const descricao = (inputDesc?.value || '').trim().slice(0, 320);
  const instagram = (inputInsta?.value || '').trim().replace(/^@/, '').slice(0, 80);
  const youtube = (inputYt?.value || '').trim().replace(/^@/, '').slice(0, 80);
  const behance = (inputBehance?.value || '').trim().replace(/^@/, '').slice(0, 80);

  if (nome.length < 1) {
    showEditMsg('O nome completo não pode ficar vazio.', true);
    return;
  }

  saveBtn.disabled = true;
  saveBtn.classList.remove('is-saved');
  saveBtn.classList.add('is-loading');
  if (saveMsgEl) saveMsgEl.hidden = true;

  const path = `users/${activeUser.uid}`;
  try {
    await updateDoc(doc(db, 'users', activeUser.uid), {
      nome,
      username,
      foto: (activeUser.photoURL || activeProfile?.foto || '').slice(0, 500),
      cargo,
      descricao,
      banner: selectedBanner.slice(0, 200),
      avatar: selectedAvatar.slice(0, 200),
      instagram,
      youtube,
      behance,
      atualizadoEm: serverTimestamp(),
    });

    if (auth.currentUser && auth.currentUser.displayName !== nome) {
      await updateProfile(auth.currentUser, { displayName: nome }).catch(() => {});
    }

    saveBtn.classList.remove('is-loading');
    saveBtn.classList.add('is-saved');
    setTimeout(() => {
      saveBtn.classList.remove('is-saved');
      saveBtn.disabled = false;
      closeEditMode();
    }, 900);
  } catch (error) {
    saveBtn.classList.remove('is-loading');
    saveBtn.disabled = false;
    showEditMsg('Não foi possível salvar as alterações no Firestore.', true);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
});

/* ============ Auth Subscription ============ */
onHiKalebAuth(async ({ user, profile, isStaff }) => {
  activeUser = user;
  const allowDevSections = Boolean(isStaff);
  if (downloadsBoxEl) downloadsBoxEl.hidden = !allowDevSections;
  const meusDlBtn = document.getElementById('pf-meus-dl-btn');
  if (meusDlBtn) meusDlBtn.hidden = !allowDevSections;
  if (footerActionsEl) footerActionsEl.hidden = !user;
  if (!user) return;
  if (profile) {
    activeProfile = profile;
    hydrateView(user, profile);
  } else if (ensureAttemptedForUid !== user.uid) {
    ensureAttemptedForUid = user.uid;
    const created = await ensureUserDocument(user);
    if (created) {
      activeProfile = created;
      hydrateView(user, created);
    }
  }
});

subscribeDownloadVault(({ cart, history }) => {
  if (dlSummaryEl) {
    dlSummaryEl.textContent = `${cart.length} no carrinho · ${history.length} no histórico`;
  }
  if (!dlRecentEl) return;
  const recent = history.slice(0, 3);
  if (!recent.length) {
    dlRecentEl.innerHTML = '<li class="pf-dl-empty">Nenhum download recente registrado ainda.</li>';
    return;
  }
  dlRecentEl.innerHTML = recent
    .map((entry) => {
      const dateStr = new Date(entry.downloadedAtMs || Date.now()).toLocaleDateString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
      });
      return `
        <li>
          <div>
            <strong>${escapeHtml(entry.name)}</strong>
            <span>${escapeHtml(entry.typeLabel)} · ${escapeHtml(entry.version)} · ${escapeHtml(dateStr)}</span>
          </div>
          <a href="/downloads?meus=1&tab=historico">Abrir ›</a>
        </li>
      `;
    })
    .join('');
});
