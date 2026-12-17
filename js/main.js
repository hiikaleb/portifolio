/* hi_kaleb — comportamento global de header, busca, carrossel hero, modais e delegação SPA */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PAGE_SWITCH_KEY = "hikalebPageSwitching";

  const STANDALONE_PATHS = new Set(["/admin", "/admin.html", "/perfil", "/perfil.html"]);

  const isStandalonePath = (pathname) => {
    const clean = (pathname || "/").replace(/\/+$/, "") || "/";
    return STANDALONE_PATHS.has(clean.toLowerCase());
  };

  try { sessionStorage.removeItem(PAGE_SWITCH_KEY); } catch {}
  if (document.documentElement.classList.contains("af-page-entering")) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.documentElement.classList.remove("af-page-entering");
      });
    });
    setTimeout(() => document.documentElement.classList.remove("af-page-entering"), 400);
  }

  /* header: transparente no topo e sólido discreto ao rolar */
  const header = $("#header");
  const onScroll = () => {
    if (!header) return;
    header.classList.toggle("solid", scrollY > 80);
  };
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  window.HiKalebSyncScroll = onScroll;

  /* barra de navegação flutuante com pílula deslizante (glider) sempre viva */
  const burger = $(".burger");
  const nav = $("#nav");
  const getGlider = () => $(".nav-pill-glider", nav || document);
  const getNavLinks = () => (nav ? $$("a", nav).filter((a) => !a.hidden) : []);

  let glideTimer = null;
  let glideRaf = 0;
  let lastGliderLeft = -1;
  let lastGliderWidth = -1;

  const moveGlider = (target, immediate = false) => {
    const glider = getGlider();
    if (!nav || !glider || !target || getComputedStyle(glider).display === "none") return;
    const targetLeft = target.offsetLeft;
    const targetWidth = target.offsetWidth;
    if (!targetWidth) return;
    clearTimeout(glideTimer);
    cancelAnimationFrame(glideRaf);
    if (immediate) {
      nav.classList.add("no-glider-anim", "has-glider");
      nav.classList.remove("is-gliding");
      glider.style.width = `${targetWidth}px`;
      glider.style.transform = `translate3d(${targetLeft}px, 0, 0)`;
      glider.style.opacity = "1";
      lastGliderLeft = targetLeft;
      lastGliderWidth = targetWidth;
      void glider.offsetWidth;
      glideRaf = requestAnimationFrame(() => nav.classList.remove("no-glider-anim"));
      return;
    }
    if (lastGliderLeft === targetLeft && lastGliderWidth === targetWidth && glider.style.opacity === "1") {
      return;
    }
    nav.classList.remove("no-glider-anim");
    nav.classList.add("has-glider", "is-gliding");
    glideTimer = setTimeout(() => nav.classList.remove("is-gliding"), 420);
    glider.style.width = `${targetWidth}px`;
    glider.style.transform = `translate3d(${targetLeft}px, 0, 0)`;
    glider.style.opacity = "1";
    lastGliderLeft = targetLeft;
    lastGliderWidth = targetWidth;
  };

  const syncGliderToActive = (immediate = false) => {
    const active = $(".nav-pill a.is-active:not([hidden])");
    const glider = getGlider();
    if (active) {
      moveGlider(active, immediate === true);
    } else if (nav && glider) {
      nav.classList.add("has-glider");
      glider.style.opacity = "0";
      lastGliderLeft = -1;
      lastGliderWidth = -1;
    }
  };

  const bindNavLinks = (immediate = true) => {
    if (!nav) return;
    if (nav.dataset.hkNavDelegated !== "1") {
      nav.dataset.hkNavDelegated = "1";
      nav.addEventListener("mouseover", (e) => {
        const link = e.target instanceof Element ? e.target.closest("a") : null;
        if (link && !link.hidden && nav.contains(link)) {
          moveGlider(link, false);
        }
      });
      nav.addEventListener("focusin", (e) => {
        const link = e.target instanceof Element ? e.target.closest("a") : null;
        if (link && !link.hidden && nav.contains(link)) {
          moveGlider(link, false);
        }
      });
      nav.addEventListener("click", (e) => {
        const link = e.target instanceof Element ? e.target.closest("a") : null;
        if (!link || link.hidden || !nav.contains(link)) return;
        getNavLinks().forEach((a) => {
          const isMatch = a === link;
          a.classList.toggle("is-active", isMatch);
          if (isMatch) a.setAttribute("aria-current", "page");
          else a.removeAttribute("aria-current");
        });
        moveGlider(link, false);
      });
      nav.addEventListener("mouseleave", () => syncGliderToActive(false));
    }
    syncGliderToActive(immediate);
  };
  window.HiKalebSyncNav = bindNavLinks;

  const syncInitialActiveRoute = () => {
    const clean = (location.pathname || "/").replace(/\/+$/, "").toLowerCase() || "/";
    if (!nav || !document.getElementById("app-root")) return;
    const normActive = clean.startsWith("/projetos")
      ? "/projetos"
      : clean.replace(/\.html$/, "") || "/";
    getNavLinks().forEach((link) => {
      const href = (link.getAttribute("href") || "/").replace(/\/+$/, "").toLowerCase() || "/";
      const isAct = href === normActive;
      link.classList.toggle("is-active", isAct);
      if (isAct) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
  };

  if (nav) {
    let lastNavWidth = nav.offsetWidth;
    syncInitialActiveRoute();
    bindNavLinks(true);
    addEventListener("resize", () => {
      lastNavWidth = nav.offsetWidth;
      syncGliderToActive(true);
    });
    if ("ResizeObserver" in window) {
      new ResizeObserver(() => {
        const w = nav.offsetWidth;
        if (Math.abs(w - lastNavWidth) < 6) return;
        lastNavWidth = w;
        syncGliderToActive(true);
      }).observe(nav);
    }
    document.fonts?.ready.then(() => syncGliderToActive(true));
  }

  if (burger && nav) {
    burger.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      burger.setAttribute("aria-expanded", String(open));
    });
    nav.addEventListener("click", (e) => {
      const link = e.target.closest("a");
      if (!link) return;
      nav.classList.remove("open");
      burger.setAttribute("aria-expanded", "false");
    });
  }

  /* helper de navegação que delega para o roteador SPA quando estamos no shell público */
  const navigateTo = (href) => {
    let dest;
    try {
      dest = new URL(href, location.origin);
    } catch {
      return;
    }
    if (dest.origin !== location.origin) {
      window.open(dest.href, "_blank", "noopener");
      return;
    }
    const hasSpaRoot = Boolean(document.getElementById("app-root"));
    if (hasSpaRoot && !isStandalonePath(dest.pathname) && window.HiKalebRouter?.navigate) {
      window.HiKalebRouter.navigate(dest.pathname + dest.search + dest.hash, { push: true });
      return;
    }
    location.href = dest.href;
  };

  /* lupinha expansível inline na barra superior */
  const searchWrap = $("#search-wrap");
  const searchTrigger = $("#search-trigger");
  const searchInput = $("#search-inline-input");
  const searchClear = $("#search-clear");
  const searchDropdown = $("#search-dropdown");
  const searchResults = $("#search-results");
  const searchChips = $("#search-chips");

  let globalCatalog = [
    { label: "Adson Kalebe — Portfólio", cat: "Início", thumb: "", href: "/" },
    { label: "Projeto 01", cat: "Motion Design", thumb: "", href: "/projetos/projeto-01" },
    { label: "Projeto 02", cat: "Vídeo", thumb: "", href: "/projetos/projeto-02" },
    { label: "Projeto 03", cat: "Documentário", thumb: "", href: "/projetos/projeto-03" },
    { label: "Edição de Vídeo & Reels", cat: "Serviços", thumb: "", href: "/servicos" },
    { label: "Motion Design & Vinhetas", cat: "Serviços", thumb: "", href: "/servicos" },
    { label: "Downloads & Recursos", cat: "Em desenvolvimento", thumb: "", href: "/downloads" },
    { label: "Discord · Contato Direto", cat: "Contato", thumb: "", href: "/contato" },
    { label: "Instagram · @hi_kaleb", cat: "Contato", thumb: "", href: "/contato" },
  ];

  let searchIndex = [];
  const rebuildSearchIndex = () => {
    searchIndex = [...globalCatalog];
  };
  window.HiKalebSetCatalog = (items) => {
    if (Array.isArray(items) && items.length) {
      globalCatalog = items;
      rebuildSearchIndex();
    }
  };
  window.HiKalebRebuildSearch = rebuildSearchIndex;

  let closeSearch = () => {};

  if (searchWrap && searchTrigger && searchInput && searchDropdown && searchResults) {
    rebuildSearchIndex();

    const syncChips = (q) => {
      if (!searchChips) return;
      const norm = q.trim().toLowerCase();
      $$("button", searchChips).forEach((chip) => {
        chip.classList.toggle("is-picked", norm !== "" && chip.dataset.query?.toLowerCase() === norm);
      });
    };

    const renderSearchResults = (q) => {
      const term = q.trim().toLowerCase();
      syncChips(q);
      const matches = (term
        ? searchIndex.filter((item) => {
            const hay = `${item.label || ""} ${item.cat || ""} ${item.tools || ""}`.toLowerCase();
            return hay.includes(term);
          })
        : searchIndex
      ).slice(0, 7);

      searchResults.innerHTML = "";
      if (!matches.length) {
        const li = document.createElement("li");
        li.className = "af-empty";
        li.textContent = "Nenhum resultado encontrado.";
        searchResults.appendChild(li);
        return;
      }

      matches.forEach((item) => {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";

        const main = document.createElement("div");
        main.className = "af-res-main";
        if (item.thumb) {
          const img = document.createElement("img");
          img.className = "af-res-thumb";
          img.src = item.thumb;
          img.alt = "";
          img.loading = "lazy";
          main.appendChild(img);
        } else {
          const ph = document.createElement("span");
          ph.className = "af-res-thumb-ph";
          ph.setAttribute("aria-hidden", "true");
          ph.innerHTML = `<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M10 9.5l5 2.5-5 2.5z"/></svg>`;
          main.appendChild(ph);
        }
        const nameSpan = document.createElement("span");
        nameSpan.textContent = item.label;
        main.appendChild(nameSpan);

        const catSmall = document.createElement("small");
        catSmall.textContent = item.cat;

        btn.append(main, catSmall);
        btn.addEventListener("click", () => {
          closeSearch();
          if (item.href) navigateTo(item.href);
        });
        li.appendChild(btn);
        searchResults.appendChild(li);
      });
    };

    const openSearch = () => {
      searchWrap.classList.add("is-open");
      searchTrigger.setAttribute("aria-expanded", "true");
      if (searchClear) searchClear.tabIndex = 0;
      renderSearchResults(searchInput.value);
      searchDropdown.hidden = false;
      setTimeout(() => searchInput.focus(), 110);
    };

    closeSearch = () => {
      searchWrap.classList.remove("is-open");
      searchTrigger.setAttribute("aria-expanded", "false");
      if (searchClear) searchClear.tabIndex = -1;
      searchDropdown.hidden = true;
      searchInput.blur();
    };
    window.HiKalebCloseSearch = closeSearch;

    searchTrigger.addEventListener("click", () => {
      if (searchWrap.classList.contains("is-open")) {
        searchInput.focus();
        searchDropdown.hidden = false;
      } else {
        openSearch();
      }
    });

    searchChips?.addEventListener("click", (e) => {
      const chip = e.target.closest("button[data-query]");
      if (!chip) return;
      searchInput.value = chip.dataset.query;
      renderSearchResults(searchInput.value);
      searchInput.focus();
    });

    searchInput.addEventListener("input", () => {
      renderSearchResults(searchInput.value);
      searchDropdown.hidden = false;
    });

    searchInput.addEventListener("focus", () => {
      if (searchWrap.classList.contains("is-open")) {
        renderSearchResults(searchInput.value);
        searchDropdown.hidden = false;
      }
    });

    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const firstBtn = $("button", searchResults);
        if (firstBtn) {
          e.preventDefault();
          firstBtn.click();
        }
      }
    });

    searchClear?.addEventListener("click", () => {
      if (searchInput.value) {
        searchInput.value = "";
        renderSearchResults("");
        searchInput.focus();
      } else {
        closeSearch();
      }
    });

    document.addEventListener("click", (e) => {
      if (!searchWrap.contains(e.target) && searchWrap.classList.contains("is-open")) {
        closeSearch();
      }
    });

    addEventListener("keydown", (e) => {
      if (e.key === "Escape" && searchWrap.classList.contains("is-open")) {
        closeSearch();
      }
    });
  }

  /* modais (delegação única) */
  const openModal = (modal) => {
    if (!modal) return;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
  };
  const closeModal = (modal) => {
    if (!modal) return;
    const vid = modal.querySelector("video");
    if (vid) vid.pause();
    modal.hidden = true;
    if ($$(".af-modal").every((m) => m.hidden)) {
      document.body.style.overflow = "";
    }
  };
  window.HiKalebOpenModal = openModal;
  window.HiKalebCloseAllModals = () => {
    $$(".af-modal").forEach((m) => { if (!m.hidden) closeModal(m); });
  };

  document.addEventListener("click", (e) => {
    if (!(e.target instanceof Element)) return;
    if (e.target.closest("#open-plugins-modal, #open-plugins-modal-card")) {
      e.preventDefault();
      openModal($("#plugins-modal"));
      return;
    }
    const modal = e.target.closest(".af-modal");
    if (!modal) return;
    if (e.target === modal || e.target.closest("[data-close-modal]")) {
      closeModal(modal);
    }
  });

  addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      $$(".af-modal").forEach((m) => { if (!m.hidden) closeModal(m); });
    }
  });

  /* carrossel do Hero */
  let stopHeroCarousel = () => {};
  window.HiKalebStopHero = () => stopHeroCarousel();

  const initHeroCarousel = () => {
    stopHeroCarousel();
    $$(".hero-bg video").forEach((video) => {
      const markOn = () => video.classList.add("on");
      if (video.readyState >= 2) markOn();
      video.addEventListener("loadeddata", markOn, { once: true });
      video.addEventListener("playing", markOn, { once: true });
    });

    const heroSlides = $$(".hero-slide");
    const heroTabs = $$(".hero-tab");
    if (!heroSlides.length) return;

    let activeSlide = 0;
    let timer = null;
    let leaveTimer = null;
    let tabFrameId = 0;

    const syncButtonsForSlide = (slideEl) => {
      if (!slideEl) return;
      const pBtn = $(".hero-static-btns .btn-white");
      const sBtn = $(".hero-static-btns .btn-glass");
      const pLabel = slideEl.dataset.ctaPrimaryLabel;
      const pHref = slideEl.dataset.ctaPrimaryHref;
      const sLabel = slideEl.dataset.ctaSecondaryLabel;
      const sHref = slideEl.dataset.ctaSecondaryHref;

      if (pBtn && pLabel) {
        const svg = pBtn.querySelector("svg");
        pBtn.textContent = "";
        if (svg) pBtn.appendChild(svg);
        pBtn.append(" " + pLabel);
        if (pHref) pBtn.setAttribute("href", pHref);
      }
      if (sBtn && sLabel) {
        sBtn.textContent = sLabel;
        if (sHref) sBtn.setAttribute("href", sHref);
      }
    };

    const setHeroSlide = (index, immediate = false) => {
      const next = Math.max(0, Math.min(heroSlides.length - 1, Number(index) || 0));
      const prev = activeSlide;
      const sameSlide = !immediate && next === prev;
      activeSlide = next;
      clearTimeout(leaveTimer);
      cancelAnimationFrame(tabFrameId);

      heroSlides.forEach((slide) => {
        const idx = Number(slide.dataset.slide);
        const match = idx === activeSlide;
        const wasActive = !immediate && idx === prev && prev !== activeSlide;

        slide.classList.remove("is-leaving");
        if (wasActive) slide.classList.add("is-leaving");
        slide.setAttribute("aria-hidden", String(!match));

        const video = $(".hero-bg video", slide);
        if (match) {
          syncButtonsForSlide(slide);
          if (video) {
            video.classList.add("on");
            if (!immediate) {
              try { video.currentTime = 0; } catch {}
            }
            video.play().catch(() => {});
          }
          if (sameSlide || (!immediate && slide.classList.contains("is-active"))) {
            slide.classList.remove("is-active");
            requestAnimationFrame(() => requestAnimationFrame(() => {
              if (Number(slide.dataset.slide) === activeSlide) slide.classList.add("is-active");
            }));
          } else {
            slide.classList.add("is-active");
          }
        } else {
          slide.classList.remove("is-active");
        }
      });

      leaveTimer = setTimeout(() => {
        heroSlides.forEach((slide) => {
          slide.classList.remove("is-leaving");
          if (Number(slide.dataset.slide) !== activeSlide) {
            $(".hero-bg video", slide)?.pause();
          }
        });
      }, immediate ? 0 : 1150);

      heroTabs.forEach((tab) => {
        tab.classList.remove("is-active");
        tab.setAttribute("aria-selected", String(Number(tab.dataset.target) === activeSlide));
      });
      tabFrameId = requestAnimationFrame(() => {
        tabFrameId = requestAnimationFrame(() => {
          heroTabs.forEach((tab) => {
            if (Number(tab.dataset.target) === activeSlide) tab.classList.add("is-active");
          });
        });
      });
    };

    const startAutoPlay = () => {
      clearInterval(timer);
      if (heroSlides.length <= 1) return;
      timer = setInterval(() => {
        setHeroSlide((activeSlide + 1) % heroSlides.length);
      }, 7000);
    };

    heroTabs.forEach((tab, idx) => {
      tab.onclick = () => {
        setHeroSlide(tab.dataset.target);
        startAutoPlay();
      };
      tab.onkeydown = (e) => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          const nextTab = heroTabs[(idx + 1) % heroTabs.length];
          nextTab.focus();
          nextTab.click();
        }
      };
    });

    setHeroSlide(0, true);
    startAutoPlay();
    stopHeroCarousel = () => {
      clearInterval(timer);
      clearTimeout(leaveTimer);
      cancelAnimationFrame(tabFrameId);
    };
  };
  window.HiKalebInitHero = initHeroCarousel;

  /* mini carregada estilo YouTube com barra fina no topo ao abrir vídeo */
  let activeLoaderTimers = [];
  const clearTopLoaderTimers = () => {
    activeLoaderTimers.forEach((id) => clearTimeout(id));
    activeLoaderTimers = [];
  };

  const saveWatchOrigin = () => {
    try {
      const cur = location.pathname + location.search;
      if (!/^\/(?:assistir|projetos\/[^/]+)/i.test(location.pathname)) {
        sessionStorage.setItem("hkWatchReturnTo", cur || "/");
      }
    } catch {}
  };

  const launchProjectVideoTransition = (link, destUrl) => {
    saveWatchOrigin();
    document.getElementById("hk-video-portal")?.remove();
    clearTopLoaderTimers();

    if (reduceMotion) {
      window.HiKalebRouter.navigate(destUrl, { push: true, fromProjectOpen: true });
      return;
    }

    let bar = document.getElementById("hk-yt-top-loader");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "hk-yt-top-loader";
      bar.className = "hk-yt-top-loader";
      bar.setAttribute("aria-hidden", "true");
      bar.innerHTML = '<span class="hk-yt-top-loader-fill"></span>';
      document.body.appendChild(bar);
    }

    bar.classList.remove("is-done");
    bar.classList.add("is-running");
    const fill = bar.querySelector(".hk-yt-top-loader-fill");
    if (fill) {
      fill.style.transition = "none";
      fill.style.transform = "scaleX(0.08)";
      fill.offsetWidth;
      fill.style.transition = "transform .18s cubic-bezier(.22,1,.36,1)";
      fill.style.transform = "scaleX(0.68)";
    }

    activeLoaderTimers.push(
      setTimeout(() => {
        window.HiKalebRouter.navigate(destUrl, { push: true, fromProjectOpen: true });
        if (fill) {
          fill.style.transition = "transform .22s cubic-bezier(.16,1,.3,1)";
          fill.style.transform = "scaleX(1)";
        }
      }, 115)
    );

    activeLoaderTimers.push(
      setTimeout(() => {
        bar.classList.add("is-done");
      }, 340)
    );

    activeLoaderTimers.push(
      setTimeout(() => {
        bar.classList.remove("is-running", "is-done");
        if (fill) fill.style.transform = "scaleX(0)";
      }, 520)
    );
  };

  window.HiKalebOpenProject = (destUrl) => {
    if (!destUrl) return;
    if (document.getElementById("app-root") && window.HiKalebRouter?.navigate) {
      launchProjectVideoTransition(null, destUrl);
    } else {
      location.href = destUrl;
    }
  };

  /* interceptação global de links internos para navegação SPA sem reload */
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!(e.target instanceof Element)) return;
    const link = e.target.closest("a[href]");
    if (!link) return;
    if (link.target && link.target !== "_self") return;
    if (link.hasAttribute("download") || link.closest(".login-trigger, [data-requires-auth]")) return;

    const rawHref = link.getAttribute("href") || "";
    if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:") || rawHref.startsWith("javascript:")) return;

    let dest;
    try {
      dest = new URL(link.href, location.origin);
    } catch {
      return;
    }
    if (dest.origin !== location.origin) return;

    const hasSpaRoot = Boolean(document.getElementById("app-root"));
    if (hasSpaRoot && !isStandalonePath(dest.pathname) && window.HiKalebRouter?.navigate) {
      e.preventDefault();
      if (link.closest("[data-close-modal]")) {
        window.HiKalebCloseAllModals();
      }
      const destTarget = dest.pathname + dest.search + dest.hash;
      const isProjectDetailLink =
        (/^\/(?:assistir|projetos)\/[^/]+$/i.test(dest.pathname)) &&
        (link.hasAttribute("data-project-open") || link.closest(".hk-yt-card, .pj-v-card, .pj-l-card, .pj-card, .hk-nle-monitor, .ytw-next-card, .pjd-related"));
      if (isProjectDetailLink) {
        launchProjectVideoTransition(link, destTarget);
      } else {
        window.HiKalebRouter.navigate(destTarget, { push: true });
      }
      return;
    }

    if (dest.pathname === location.pathname && dest.search === location.search) return;

    try { sessionStorage.setItem(PAGE_SWITCH_KEY, "1"); } catch {}
    if (!reduceMotion) {
      e.preventDefault();
      document.documentElement.classList.add("af-page-leaving");
      setTimeout(() => { location.href = dest.href; }, 115);
    }
  });

  addEventListener("pageshow", () => {
    document.documentElement.classList.remove("af-page-leaving", "af-page-entering");
    syncGliderToActive(true);
  });
})();
