import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  orderBy,
  limit,
  increment,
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
  isVerifiedBootstrapAdmin,
  resendVerificationEmail,
} from './auth.js';
import {
  CONTENT_DEFAULTS,
  COMMUNITY_TOPICS,
  getCommunityTopicLabel,
} from './content-defaults.js';

let activeAuthUnsub = null;
let currentTopicFilter = 'all';
let currentSortOrder = 'recent';

function sanitizeExternalUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (val.startsWith('/uploads/') || val.startsWith('/img/') || val.startsWith('/assets/')) {
    return val;
  }
  if (/^https?:\/\//i.test(val)) {
    return val;
  }
  return '';
}

function isImageUrl(url) {
  if (!url) return false;
  return /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(url);
}

function formatCommunityTime(ts) {
  if (!ts) return 'agora';
  const date = typeof ts?.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return 'agora';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'agora';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `há ${diffHr} h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `há ${diffDays} d`;
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function getTimeMillis(ts) {
  if (!ts) return 0;
  if (typeof ts?.toMillis === 'function') return ts.toMillis();
  const d = new Date(ts).getTime();
  return Number.isNaN(d) ? 0 : d;
}

export function cleanupCommunityView() {
  if (activeAuthUnsub) {
    activeAuthUnsub();
    activeAuthUnsub = null;
  }
}

export function renderCommunityView(root, content) {
  cleanupCommunityView();

  const dLinks = CONTENT_DEFAULTS.links;
  const links = { ...dLinks, ...(content?.links || {}) };
  const channelTitle = String(links.channelTitle || dLinks.channelTitle).trim();
  const channelDesc = String(links.channelDesc || dLinks.channelDesc).trim();
  const rawChUrl = String(links.channelUrl || '').trim();
  const channelUrl = /^https?:\/\//i.test(rawChUrl) && !/wa\.me|whatsapp\.com/i.test(rawChUrl)
    ? rawChUrl
    : (links.discordUrl || dLinks.channelUrl);

  const topicButtonsHtml = [
    `<button type="button" class="pj-filter${currentTopicFilter === 'all' ? ' is-active' : ''}" data-cm-topic="all" aria-pressed="${currentTopicFilter === 'all'}">Todos</button>`,
    ...COMMUNITY_TOPICS.map(
      (t) =>
        `<button type="button" class="pj-filter${currentTopicFilter === t.slug ? ' is-active' : ''}" data-cm-topic="${escapeHtml(t.slug)}" aria-pressed="${currentTopicFilter === t.slug}">${escapeHtml(t.label)} <span class="pj-chip-count" data-cm-count="${escapeHtml(t.slug)}">0</span></button>`
    ),
  ].join('');

  root.innerHTML = `
    <div class="ct-page cm-page">
      <div class="ct-bg" aria-hidden="true"></div>
      <section class="ct-shell cm-shell">
        <div class="cm-header-grid">
          <div class="cm-hero-copy">
            <p class="ct-kicker">COMUNIDADE · hi_kaleb</p>
            <h1>Comunidade &amp; <span>Bastidores</span></h1>
            <p class="ct-sub cm-sub">${escapeHtml(channelDesc)}</p>
          </div>
          <aside class="cm-channel-card">
            <div class="cm-channel-top">
              <span class="cm-channel-kicker">CANAL EXTERNO</span>
              <h2>${escapeHtml(channelTitle)}</h2>
              <p>Avisos rápidos, prévias de edição e links diretos fora do site.</p>
            </div>
            <a class="ct-btn ct-btn-discord" href="${escapeHtml(channelUrl)}" target="_blank" rel="noopener">Abrir grupo / canal</a>
          </aside>
        </div>

        <section class="cm-composer-wrap" id="cm-composer-wrap" aria-label="Nova publicação"></section>

        <div class="dl-toolbar cm-toolbar">
          <div class="pj-filters dl-filters" id="cm-topic-filters" role="group" aria-label="Filtrar publicações por tópico">
            ${topicButtonsHtml}
          </div>
          <label class="dl-sort-wrap">
            <span>Ordenar:</span>
            <select id="cm-sort-select" aria-label="Ordenar publicações da comunidade">
              <option value="recent"${currentSortOrder === 'recent' ? ' selected' : ''}>Mais recentes</option>
              <option value="popular"${currentSortOrder === 'popular' ? ' selected' : ''}>Mais curtidos</option>
            </select>
          </label>
        </div>

        <div class="cm-feed" id="cm-feed" aria-live="polite">
          <div class="cm-loading-card">Carregando publicações da comunidade...</div>
        </div>
      </section>
    </div>
  `;

  const composerWrap = document.getElementById('cm-composer-wrap');
  const filtersEl = document.getElementById('cm-topic-filters');
  const sortEl = document.getElementById('cm-sort-select');
  const feedEl = document.getElementById('cm-feed');

  let authState = {
    user: auth.currentUser,
    profile: null,
    isAdmin: false,
    isModerator: false,
    isStaff: false,
    role: 'guest',
    roleLabel: '',
  };
  let posts = [];
  let userLikesSet = new Set();
  const openCommentsMap = new Map();
  let loadingPosts = true;
  let feedError = '';
  let composerExpanded = false;

  const updateTopicCounts = () => {
    const counts = new Map(COMMUNITY_TOPICS.map((t) => [t.slug, 0]));
    posts.forEach((p) => {
      const k = counts.has(p.topic) ? p.topic : 'novidades';
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    filtersEl?.querySelectorAll('[data-cm-count]').forEach((el) => {
      const slug = el.dataset.cmCount;
      el.textContent = String(counts.get(slug) || 0);
    });
  };

  const renderComposer = () => {
    if (!composerWrap) return;
    const user = authState.user;
    const profile = authState.profile;

    if (!user) {
      composerWrap.innerHTML = `
        <div class="cm-gate-bar">
          <div class="cm-gate-copy">
            <strong>Participe da comunidade hi_kaleb</strong>
            <span>Entre com sua conta para publicar feedbacks, mostrar renders, tirar dúvidas e curtir posts.</span>
          </div>
          <button type="button" class="btn btn-red btn-sm" id="cm-open-login">Entrar para publicar</button>
        </div>
      `;
      document.getElementById('cm-open-login')?.addEventListener('click', () => {
        window.HiKalebAuth?.openModal?.('login', 'Entre para publicar e interagir na comunidade.');
      });
      return;
    }

    if (!user.emailVerified) {
      composerWrap.innerHTML = `
        <div class="cm-gate-bar is-warn">
          <div class="cm-gate-copy">
            <strong>Verifique seu e-mail para publicar e comentar</strong>
            <span>Confirme o link enviado para <b>${escapeHtml(user.email || '')}</b> e clique em atualizar.</span>
          </div>
          <div class="cm-gate-actions">
            <button type="button" class="btn btn-glass btn-sm" id="cm-resend-verify">Reenviar e-mail</button>
            <a class="btn btn-white btn-sm" href="/perfil">Ir para perfil</a>
          </div>
        </div>
      `;
      const resendBtn = document.getElementById('cm-resend-verify');
      resendBtn?.addEventListener('click', async () => {
        resendBtn.disabled = true;
        resendBtn.textContent = 'Enviando...';
        try {
          await resendVerificationEmail();
          resendBtn.textContent = 'E-mail enviado';
        } catch {
          resendBtn.textContent = 'Tente em instantes';
        }
      });
      return;
    }

    const displayName = profile?.nome || user.displayName || 'Membro hi_kaleb';
    const avatarId = profile?.avatar || (user.photoURL ? 'google-photo' : 'avatar-crimson');
    const photoUrl = profile?.foto || user.photoURL || '';
    const isStaff = Boolean(
      authState.isStaff || authState.isAdmin || authState.isModerator || isVerifiedBootstrapAdmin(user)
    );

    composerWrap.innerHTML = `
      <form class="cm-composer" id="cm-post-form" novalidate>
        <div class="cm-composer-head">
          <div class="cm-author-mini">
            <span class="cm-avatar">${renderAvatarMarkup(avatarId, photoUrl, displayName)}</span>
            <div>
              <strong>${escapeHtml(displayName)}</strong>
              <span>@${escapeHtml(profile?.username || 'hikaleb')}</span>
            </div>
          </div>
          <button type="button" class="cm-toggle-composer" id="cm-toggle-composer" aria-expanded="${composerExpanded}">
            ${composerExpanded ? 'Recolher editor' : '+ Nova publicação'}
          </button>
        </div>

        <div class="cm-composer-fields" id="cm-composer-fields"${composerExpanded ? '' : ' hidden'}>
          <div class="cm-composer-row">
            <label class="cm-field">
              <span>Tópico</span>
              <select id="cm-post-topic" name="topic">
                ${COMMUNITY_TOPICS.map(
                  (t) => `<option value="${escapeHtml(t.slug)}">${escapeHtml(t.label)}</option>`
                ).join('')}
              </select>
            </label>
            <label class="cm-field cm-field-grow">
              <span>Título da publicação</span>
              <input id="cm-post-title" name="title" type="text" required minlength="2" maxlength="120" placeholder="Ex: Breakdown da transição em After Effects ou dúvida de color">
            </label>
          </div>

          <label class="cm-field">
            <span>Mensagem</span>
            <textarea id="cm-post-body" name="body" required minlength="2" maxlength="1500" placeholder="Compartilhe bastidores, links de referência, feedbacks ou perguntas com a comunidade..."></textarea>
          </label>

          <label class="cm-field">
            <span>Link de referência ou imagem (opcional)</span>
            <input id="cm-post-media" name="mediaUrl" type="url" maxlength="500" placeholder="https://... (YouTube, Behance, imagem ou /uploads/...)">
          </label>

          ${
            isStaff
              ? `<label class="cm-pin-check"><input type="checkbox" id="cm-post-pin"><span>Fixar esta publicação no topo</span></label>`
              : ''
          }

          <p class="adm-feedback" id="cm-post-feedback" hidden></p>

          <div class="cm-composer-foot">
            <button type="button" class="btn btn-glass btn-sm" id="cm-cancel-post">Cancelar</button>
            <button type="submit" class="btn btn-red btn-sm" id="cm-submit-post">Publicar na comunidade</button>
          </div>
        </div>
      </form>
    `;

    const fieldsEl = document.getElementById('cm-composer-fields');
    const toggleBtn = document.getElementById('cm-toggle-composer');
    const cancelBtn = document.getElementById('cm-cancel-post');
    const postForm = document.getElementById('cm-post-form');
    const submitBtn = document.getElementById('cm-submit-post');
    const fbEl = document.getElementById('cm-post-feedback');

    const setExpanded = (next) => {
      composerExpanded = Boolean(next);
      if (fieldsEl) fieldsEl.hidden = !composerExpanded;
      if (toggleBtn) {
        toggleBtn.setAttribute('aria-expanded', String(composerExpanded));
        toggleBtn.textContent = composerExpanded ? 'Recolher editor' : '+ Nova publicação';
      }
      if (composerExpanded) {
        document.getElementById('cm-post-title')?.focus();
      }
    };

    toggleBtn?.addEventListener('click', () => setExpanded(!composerExpanded));
    cancelBtn?.addEventListener('click', () => setExpanded(false));

    postForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!auth.currentUser || !auth.currentUser.emailVerified) return;

      const topic = document.getElementById('cm-post-topic')?.value || 'novidades';
      const title = (document.getElementById('cm-post-title')?.value || '').trim().slice(0, 120);
      const body = (document.getElementById('cm-post-body')?.value || '').trim().slice(0, 1500);
      const rawMedia = (document.getElementById('cm-post-media')?.value || '').trim();
      const mediaUrl = sanitizeExternalUrl(rawMedia).slice(0, 500);
      const pinned = Boolean(isStaff && document.getElementById('cm-post-pin')?.checked);

      const showFormErr = (msg) => {
        if (!fbEl) return;
        fbEl.textContent = msg;
        fbEl.className = 'adm-feedback is-error';
        fbEl.hidden = false;
      };

      if (title.length < 2) {
        showFormErr('Escreva um título com pelo menos 2 caracteres.');
        return;
      }
      if (body.length < 2) {
        showFormErr('Escreva a mensagem da publicação.');
        return;
      }
      if (rawMedia && !mediaUrl) {
        showFormErr('O link de mídia deve começar com https:// ou http://.');
        return;
      }

      if (fbEl) fbEl.hidden = true;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Publicando...';

      const newRef = doc(collection(db, 'community_posts'));
      const username = String(profile?.username || user.email?.split('@')[0] || 'membro')
        .replace(/[^a-z0-9._-]/gi, '')
        .toLowerCase()
        .slice(0, 40) || 'membro';

      const payload = {
        authorUid: user.uid,
        authorName: String(displayName).slice(0, 80),
        authorUsername: username,
        authorAvatar: String(avatarId).slice(0, 200),
        authorPhoto: String(photoUrl).slice(0, 500),
        isAdminAuthor: isStaff,
        authorRoleTag: isStaff ? String(authState.roleLabel || 'Dono').slice(0, 40) : '',
        topic,
        title,
        body,
        mediaUrl,
        pinned,
        likesCount: 0,
        commentsCount: 0,
        criadoEm: serverTimestamp(),
        atualizadoEm: serverTimestamp(),
      };

      try {
        await setDoc(newRef, payload);
        composerExpanded = false;
        await loadCommunityFeed();
      } catch (err) {
        showFormErr('Não foi possível publicar no momento.');
        submitBtn.disabled = false;
        submitBtn.textContent = 'Publicar na comunidade';
        handleFirestoreError(err, OperationType.CREATE, `community_posts/${newRef.id}`);
      }
    });
  };

  const renderCommentsListHtml = (postId, commentsList) => {
    const user = authState.user;
    const isStaff = Boolean(
      authState.isStaff || authState.isAdmin || authState.isModerator || isVerifiedBootstrapAdmin(user)
    );
    const itemsHtml = commentsList.length
      ? commentsList
          .map((c) => {
            const canDelete = Boolean(isStaff || (user?.uid && user.emailVerified && c.authorUid === user.uid));
            const commentRoleTag = String(c.authorRoleTag || (c.isAdminAuthor ? 'Dono' : '')).trim();
            return `
              <li class="cm-comment-item" data-comment-id="${escapeHtml(c.id)}">
                <span class="cm-comment-avatar">${renderAvatarMarkup(c.authorAvatar || 'avatar-crimson', c.authorPhoto || '', c.authorName)}</span>
                <div class="cm-comment-body">
                  <div class="cm-comment-meta">
                    <strong>${escapeHtml(c.authorName)}</strong>
                    ${commentRoleTag ? `<span class="cm-role-tag">${escapeHtml(commentRoleTag)}</span>` : ''}
                    <small>@${escapeHtml(c.authorUsername)} · ${escapeHtml(formatCommunityTime(c.criadoEm))}</small>
                    ${
                      canDelete
                        ? `<button type="button" class="cm-comment-del" data-cm-del-comment="${escapeHtml(postId)}:${escapeHtml(c.id)}" aria-label="Excluir comentário">Excluir</button>`
                        : ''
                    }
                  </div>
                  <p>${escapeHtml(c.body)}</p>
                </div>
              </li>
            `;
          })
          .join('')
      : '<li class="cm-comment-empty">Nenhum comentário ainda. Participe abaixo!</li>';

    const formHtml =
      user && user.emailVerified
        ? `
          <form class="cm-comment-form" data-cm-comment-form="${escapeHtml(postId)}">
            <input type="text" class="cm-comment-input" maxlength="600" required placeholder="Escreva um comentário...">
            <button type="submit" class="btn btn-red btn-sm">Enviar</button>
          </form>
        `
        : `<p class="cm-comment-signin"><button type="button" class="cm-inline-auth" data-cm-trigger-auth>Entre com uma conta verificada</button> para comentar.</p>`;

    return `<ul class="cm-comment-list">${itemsHtml}</ul>${formHtml}`;
  };

  const renderFeed = () => {
    if (!feedEl) return;
    updateTopicCounts();

    if (loadingPosts) {
      feedEl.innerHTML = '<div class="cm-loading-card">Carregando publicações da comunidade...</div>';
      return;
    }

    if (feedError) {
      feedEl.innerHTML = `
        <div class="hk-empty-state">
          <h2>Erro ao carregar comunidade</h2>
          <p>${escapeHtml(feedError)}</p>
          <button type="button" class="btn btn-glass btn-sm" id="cm-retry-load">Tentar novamente</button>
        </div>
      `;
      document.getElementById('cm-retry-load')?.addEventListener('click', () => loadCommunityFeed());
      return;
    }

    const filtered = posts.filter((p) => currentTopicFilter === 'all' || p.topic === currentTopicFilter);
    const sorted = [...filtered].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      if (currentSortOrder === 'popular') {
        return (b.likesCount || 0) - (a.likesCount || 0) || getTimeMillis(b.criadoEm) - getTimeMillis(a.criadoEm);
      }
      return getTimeMillis(b.criadoEm) - getTimeMillis(a.criadoEm);
    });

    if (!sorted.length) {
      feedEl.innerHTML = `
        <div class="hk-empty-state">
          <span class="hk-empty-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg></span>
          <h2>Nenhuma publicação neste tópico ainda</h2>
          <p>Seja o primeiro a compartilhar um render, bastidor, dúvida ou feedback na comunidade hi_kaleb.</p>
          ${currentTopicFilter !== 'all' ? '<button type="button" class="btn btn-glass btn-sm" id="cm-reset-filter">Ver todos os tópicos</button>' : ''}
        </div>
      `;
      document.getElementById('cm-reset-filter')?.addEventListener('click', () => {
        currentTopicFilter = 'all';
        filtersEl?.querySelectorAll('button[data-cm-topic]').forEach((b) => {
          const act = b.dataset.cmTopic === 'all';
          b.classList.toggle('is-active', act);
          b.setAttribute('aria-pressed', String(act));
        });
        renderFeed();
      });
      return;
    }

    const user = authState.user;
    const isStaff = Boolean(
      authState.isStaff || authState.isAdmin || authState.isModerator || isVerifiedBootstrapAdmin(user)
    );

    feedEl.innerHTML = sorted
      .map((post) => {
        const liked = userLikesSet.has(post.id);
        const canModify = Boolean(isStaff || (user?.uid && user.emailVerified && post.authorUid === user.uid));
        const postRoleTag = String(post.authorRoleTag || (post.isAdminAuthor ? 'Dono' : '')).trim();
        const safeMedia = sanitizeExternalUrl(post.mediaUrl);
        const mediaHtml = safeMedia
          ? isImageUrl(safeMedia)
            ? `<div class="cm-post-media"><img src="${escapeHtml(safeMedia)}" alt="Anexo de ${escapeHtml(post.title)}" loading="lazy" decoding="async"></div>`
            : `<a class="cm-post-link" href="${escapeHtml(safeMedia)}" target="_blank" rel="noopener"><span>Referência anexa</span><small>${escapeHtml(safeMedia)}</small></a>`
          : '';

        const commentsState = openCommentsMap.get(post.id);
        const commentsOpen = Boolean(commentsState?.open);

        return `
          <article class="cm-post-card${post.pinned ? ' is-pinned' : ''}" data-post-id="${escapeHtml(post.id)}">
            <header class="cm-post-head">
              <div class="cm-post-author">
                <span class="cm-avatar">${renderAvatarMarkup(post.authorAvatar || 'avatar-crimson', post.authorPhoto || '', post.authorName)}</span>
                <div class="cm-author-meta">
                  <div class="cm-author-line">
                    <strong>${escapeHtml(post.authorName)}</strong>
                    ${postRoleTag ? `<span class="cm-role-tag">${escapeHtml(postRoleTag)}</span>` : ''}
                    ${post.pinned ? '<span class="cm-pin-tag">Fixado</span>' : ''}
                  </div>
                  <span>@${escapeHtml(post.authorUsername)} · ${escapeHtml(formatCommunityTime(post.criadoEm))}</span>
                </div>
              </div>
              <span class="cm-topic-tag">${escapeHtml(getCommunityTopicLabel(post.topic))}</span>
            </header>

            <div class="cm-post-content">
              <h2>${escapeHtml(post.title)}</h2>
              <p class="cm-post-body">${escapeHtml(post.body)}</p>
              ${mediaHtml}
            </div>

            <footer class="cm-post-actions">
              <button type="button" class="cm-action-btn${liked ? ' is-liked' : ''}" data-cm-like="${escapeHtml(post.id)}" aria-pressed="${liked}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.5-9.2-8.7C1 8.9 3 5 6.8 5c2 0 3.7 1 5.2 2.9C13.5 6 15.2 5 17.2 5 21 5 23 8.9 21.2 12.3 19 16.5 12 21 12 21z"/></svg>
                <span>${Number(post.likesCount) || 0}</span>
              </button>

              <button type="button" class="cm-action-btn${commentsOpen ? ' is-open' : ''}" data-cm-toggle-comments="${escapeHtml(post.id)}" aria-expanded="${commentsOpen}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                <span>${Number(post.commentsCount) || 0} comentários</span>
              </button>

              <div class="cm-mod-actions">
                ${
                  isStaff
                    ? `<button type="button" class="cm-mod-btn" data-cm-pin="${escapeHtml(post.id)}">${post.pinned ? 'Desafixar' : 'Fixar'}</button>`
                    : ''
                }
                ${
                  canModify
                    ? `<button type="button" class="cm-mod-btn is-danger" data-cm-del-post="${escapeHtml(post.id)}">Excluir</button>`
                    : ''
                }
              </div>
            </footer>

            <div class="cm-comments-drawer" id="cm-comments-${escapeHtml(post.id)}"${commentsOpen ? '' : ' hidden'}>
              ${
                commentsOpen
                  ? commentsState.loading
                    ? '<p class="cm-comment-empty">Carregando comentários...</p>'
                    : renderCommentsListHtml(post.id, commentsState.items || [])
                  : ''
              }
            </div>
          </article>
        `;
      })
      .join('');
  };

  const syncUserLikes = async () => {
    const uid = authState.user?.uid;
    if (!uid || !posts.length) {
      userLikesSet = new Set();
      return;
    }
    try {
      const checks = await Promise.all(
        posts.map(async (p) => {
          try {
            const snap = await getDoc(doc(db, 'community_posts', p.id, 'likes', uid));
            return snap.exists() ? p.id : null;
          } catch {
            return null;
          }
        })
      );
      userLikesSet = new Set(checks.filter(Boolean));
    } catch {
      userLikesSet = new Set();
    }
  };

  async function loadCommunityFeed() {
    loadingPosts = true;
    feedError = '';
    renderFeed();

    try {
      const q = query(collection(db, 'community_posts'), orderBy('criadoEm', 'desc'), limit(40));
      const snap = await getDocs(q);
      const list = [];
      snap.forEach((docSnap) => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });
      posts = list;
      await syncUserLikes();
      loadingPosts = false;
      renderFeed();
    } catch (error) {
      loadingPosts = false;
      feedError = 'Não foi possível carregar as publicações agora.';
      renderFeed();
      handleFirestoreError(error, OperationType.LIST, 'community_posts');
    }
  }

  async function loadCommentsForPost(postId) {
    const entry = openCommentsMap.get(postId) || { open: true, loading: true, items: [] };
    entry.open = true;
    entry.loading = true;
    openCommentsMap.set(postId, entry);
    renderFeed();

    const path = `community_posts/${postId}/comments`;
    try {
      const q = query(collection(db, 'community_posts', postId, 'comments'), orderBy('criadoEm', 'asc'), limit(50));
      const snap = await getDocs(q);
      const items = [];
      snap.forEach((d) => items.push({ id: d.id, ...d.data() }));
      openCommentsMap.set(postId, { open: true, loading: false, items });
      renderFeed();
    } catch (error) {
      openCommentsMap.set(postId, { open: true, loading: false, items: [] });
      renderFeed();
      handleFirestoreError(error, OperationType.LIST, path);
    }
  }

  filtersEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-cm-topic]');
    if (!btn) return;
    currentTopicFilter = btn.dataset.cmTopic || 'all';
    filtersEl.querySelectorAll('button[data-cm-topic]').forEach((b) => {
      const act = b === btn;
      b.classList.toggle('is-active', act);
      b.setAttribute('aria-pressed', String(act));
    });
    renderFeed();
  });

  sortEl?.addEventListener('change', () => {
    currentSortOrder = sortEl.value || 'recent';
    renderFeed();
  });

  feedEl?.addEventListener('click', async (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;

    if (target.closest('[data-cm-trigger-auth]')) {
      window.HiKalebAuth?.openModal?.('login', 'Entre para comentar na comunidade.');
      return;
    }

    const likeBtn = target.closest('[data-cm-like]');
    if (likeBtn) {
      const postId = likeBtn.dataset.cmLike;
      const user = auth.currentUser;
      if (!user) {
        window.HiKalebAuth?.openModal?.('login', 'Entre para curtir publicações da comunidade.');
        return;
      }
      if (!user.emailVerified) {
        composerWrap?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      const post = posts.find((p) => p.id === postId);
      if (!post) return;

      likeBtn.disabled = true;
      const alreadyLiked = userLikesSet.has(postId);
      const batch = writeBatch(db);
      const postRef = doc(db, 'community_posts', postId);
      const likeRef = doc(db, 'community_posts', postId, 'likes', user.uid);

      if (alreadyLiked) {
        batch.delete(likeRef);
        batch.update(postRef, { likesCount: increment(-1) });
      } else {
        batch.set(likeRef, { uid: user.uid, criadoEm: serverTimestamp() });
        batch.update(postRef, { likesCount: increment(1) });
      }

      try {
        await batch.commit();
        if (alreadyLiked) {
          userLikesSet.delete(postId);
          post.likesCount = Math.max(0, (Number(post.likesCount) || 0) - 1);
        } else {
          userLikesSet.add(postId);
          post.likesCount = (Number(post.likesCount) || 0) + 1;
        }
        renderFeed();
      } catch (error) {
        likeBtn.disabled = false;
        handleFirestoreError(error, OperationType.WRITE, `community_posts/${postId}/likes/${user.uid}`);
      }
      return;
    }

    const commentsToggle = target.closest('[data-cm-toggle-comments]');
    if (commentsToggle) {
      const postId = commentsToggle.dataset.cmToggleComments;
      const current = openCommentsMap.get(postId);
      if (current?.open) {
        current.open = false;
        renderFeed();
      } else {
        await loadCommentsForPost(postId);
      }
      return;
    }

    const pinBtn = target.closest('[data-cm-pin]');
    if (pinBtn) {
      const postId = pinBtn.dataset.cmPin;
      const post = posts.find((p) => p.id === postId);
      const canPin = Boolean(
        authState.isStaff || authState.isAdmin || authState.isModerator || isVerifiedBootstrapAdmin(auth.currentUser)
      );
      if (!post || !canPin) return;
      pinBtn.disabled = true;
      const nextPinned = !post.pinned;
      try {
        await updateDoc(doc(db, 'community_posts', postId), {
          pinned: nextPinned,
          atualizadoEm: serverTimestamp(),
        });
        post.pinned = nextPinned;
        renderFeed();
      } catch (error) {
        pinBtn.disabled = false;
        handleFirestoreError(error, OperationType.UPDATE, `community_posts/${postId}`);
      }
      return;
    }

    const delPostBtn = target.closest('[data-cm-del-post]');
    if (delPostBtn) {
      const postId = delPostBtn.dataset.cmDelPost;
      if (delPostBtn.dataset.armed !== '1') {
        delPostBtn.dataset.armed = '1';
        delPostBtn.textContent = 'Confirmar?';
        setTimeout(() => {
          if (delPostBtn.isConnected) {
            delPostBtn.dataset.armed = '';
            delPostBtn.textContent = 'Excluir';
          }
        }, 3500);
        return;
      }
      delPostBtn.disabled = true;
      try {
        await deleteDoc(doc(db, 'community_posts', postId));
        posts = posts.filter((p) => p.id !== postId);
        openCommentsMap.delete(postId);
        renderFeed();
      } catch (error) {
        delPostBtn.disabled = false;
        handleFirestoreError(error, OperationType.DELETE, `community_posts/${postId}`);
      }
      return;
    }

    const delCommentBtn = target.closest('[data-cm-del-comment]');
    if (delCommentBtn) {
      const [postId, commentId] = String(delCommentBtn.dataset.cmDelComment || '').split(':');
      if (!postId || !commentId) return;
      if (delCommentBtn.dataset.armed !== '1') {
        delCommentBtn.dataset.armed = '1';
        delCommentBtn.textContent = 'Confirmar?';
        setTimeout(() => {
          if (delCommentBtn.isConnected) {
            delCommentBtn.dataset.armed = '';
            delCommentBtn.textContent = 'Excluir';
          }
        }, 3500);
        return;
      }
      delCommentBtn.disabled = true;
      const post = posts.find((p) => p.id === postId);
      const postRef = doc(db, 'community_posts', postId);
      const commentRef = doc(db, 'community_posts', postId, 'comments', commentId);
      try {
        if (post && (Number(post.commentsCount) || 0) > 0) {
          const batch = writeBatch(db);
          batch.delete(commentRef);
          batch.update(postRef, { commentsCount: increment(-1) });
          await batch.commit();
          post.commentsCount = Math.max(0, (Number(post.commentsCount) || 0) - 1);
        } else {
          await deleteDoc(commentRef);
        }
        await loadCommentsForPost(postId);
      } catch (error) {
        delCommentBtn.disabled = false;
        handleFirestoreError(error, OperationType.DELETE, `community_posts/${postId}/comments/${commentId}`);
      }
    }
  });

  feedEl?.addEventListener('submit', async (e) => {
    const form = e.target instanceof Element ? e.target.closest('form[data-cm-comment-form]') : null;
    if (!form) return;
    e.preventDefault();

    const user = auth.currentUser;
    if (!user || !user.emailVerified) {
      window.HiKalebAuth?.openModal?.('login', 'Entre com uma conta verificada para comentar.');
      return;
    }

    const postId = form.dataset.cmCommentForm;
    const input = form.querySelector('.cm-comment-input');
    const submit = form.querySelector('button[type="submit"]');
    const body = (input?.value || '').trim().slice(0, 600);
    if (!body || !postId) return;

    const profile = authState.profile;
    const displayName = profile?.nome || user.displayName || 'Membro hi_kaleb';
    const username = String(profile?.username || user.email?.split('@')[0] || 'membro')
      .replace(/[^a-z0-9._-]/gi, '')
      .toLowerCase()
      .slice(0, 40) || 'membro';

    submit.disabled = true;
    submit.textContent = '...';

    const isStaffComment = Boolean(
      authState.isStaff || authState.isAdmin || authState.isModerator || isVerifiedBootstrapAdmin(user)
    );
    const commentRef = doc(collection(db, 'community_posts', postId, 'comments'));
    const postRef = doc(db, 'community_posts', postId);
    const batch = writeBatch(db);
    batch.set(commentRef, {
      postId,
      authorUid: user.uid,
      authorName: String(displayName).slice(0, 80),
      authorUsername: username,
      authorAvatar: String(profile?.avatar || (user.photoURL ? 'google-photo' : 'avatar-crimson')).slice(0, 200),
      authorPhoto: String(profile?.foto || user.photoURL || '').slice(0, 500),
      isAdminAuthor: isStaffComment,
      authorRoleTag: isStaffComment ? String(authState.roleLabel || 'Dono').slice(0, 40) : '',
      body,
      criadoEm: serverTimestamp(),
    });
    batch.update(postRef, { commentsCount: increment(1) });

    try {
      await batch.commit();
      const post = posts.find((p) => p.id === postId);
      if (post) post.commentsCount = (Number(post.commentsCount) || 0) + 1;
      await loadCommentsForPost(postId);
    } catch (error) {
      submit.disabled = false;
      submit.textContent = 'Enviar';
      handleFirestoreError(error, OperationType.CREATE, `community_posts/${postId}/comments/${commentRef.id}`);
    }
  });

  activeAuthUnsub = onHiKalebAuth(async ({ user, profile, isAdmin, isModerator, isStaff, role, roleLabel }) => {
    const prevUid = authState.user?.uid || '';
    authState = { user, profile, isAdmin, isModerator, isStaff, role, roleLabel };
    renderComposer();
    if ((user?.uid || '') !== prevUid && !loadingPosts) {
      await syncUserLikes();
      renderFeed();
    } else {
      renderFeed();
    }
  });

  loadCommunityFeed();
}
