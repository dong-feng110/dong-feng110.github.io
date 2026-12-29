/* DF.LAB 首页脚本：配置注入 / 粒子星座 / 作品清单渲染 / 动效交互 */
(function () {
  "use strict";

  const CFG = window.SITE_CONFIG || {};
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = {
    items: [],
    platform: "全部",
    keyword: ""
  };

  /* ---------------- 工具函数 ---------------- */
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (isNaN(d.getTime())) return String(value).slice(0, 10) || "—";
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function resolveUrl(item) {
    if (item.externalUrl) return item.externalUrl;
    if (item.downloadUrl) return encodeURI(item.downloadUrl);
    return "";
  }

  function toast(message, type) {
    const wrap = $("#toastWrap");
    if (!wrap) return;
    const el = document.createElement("div");
    el.className = "toast" + (type ? " " + type : "");
    el.textContent = message;
    wrap.appendChild(el);
    setTimeout(() => {
      el.classList.add("out");
      setTimeout(() => el.remove(), 320);
    }, 2600);
  }

  /* ---------------- 注入站点配置 ---------------- */
  function applyConfig() {
    const brand = CFG.brand || "DF.LAB";
    const [head, tail] = brand.includes(".") ? brand.split(".") : [brand, ""];
    const brandHtml = escapeHtml(head) + (tail !== undefined && brand.includes(".")
      ? '<span class="brand-dot">.</span>' + escapeHtml(tail)
      : "");

    $$(".brand-name").forEach((el) => {
      el.innerHTML = brandHtml;
    });

    const heroBrand = $("#heroBrand");
    if (heroBrand) {
      const raw = brand.includes(".") ? brand.split(".") : [brand];
      heroBrand.innerHTML = escapeHtml(raw[0]) + (raw[1] ? '<span class="hero-dot">.</span>' + escapeHtml(raw[1]) : "");
    }

    const setText = (sel, text) => {
      const el = $(sel);
      if (el && text) el.textContent = text;
    };

    setText("#heroHeadline", CFG.headline);
    setText("#heroTagline", CFG.tagline);
    setText("#aboutBio", CFG.bio);
    setText("#aboutName", CFG.author);
    setText("#aboutHandle", "@" + (CFG.githubUser || ""));
    setText("#aboutSince", CFG.since);
    setText("#footerAuthor", CFG.author);
    setText("#footerYear", new Date().getFullYear());

    const avatar = $("#aboutAvatar");
    if (avatar && CFG.avatar) avatar.src = CFG.avatar;

    const gh = "https://github.com/" + (CFG.githubUser || "");
    ["#navGithub", "#aboutGithub", "#footerGithub"].forEach((sel) => {
      const el = $(sel);
      if (el) el.href = gh;
    });

    const skillList = $("#skillList");
    if (skillList && Array.isArray(CFG.skills)) {
      skillList.innerHTML = CFG.skills
        .map((s) => `<span class="skill">${escapeHtml(s)}</span>`)
        .join("");
    }

    const idCode = $("#idCode");
    if (idCode && CFG.githubUser) {
      idCode.textContent = "DF-" + CFG.githubUser.replace(/[^0-9a-zA-Z]/g, "").slice(-4).toUpperCase();
    }
  }

  /* ---------------- 粒子星座画布 ---------------- */
  function initConstellation() {
    const canvas = $("#constellation");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const hero = $("#hero");
    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let nodes = [];
    let rafId = 0;
    const mouse = { x: -9999, y: -9999 };

    function resize() {
      const rect = hero.getBoundingClientRect();
      width = Math.max(rect.width, 320);
      height = Math.max(rect.height, 420);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildNodes();
    }

    function buildNodes() {
      const count = Math.min(96, Math.max(34, Math.round((width * height) / 15000)));
      nodes = [];
      for (let i = 0; i < count; i++) {
        nodes.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.34,
          vy: (Math.random() - 0.5) * 0.34,
          r: Math.random() * 1.6 + 0.7,
          hue: Math.random() > 0.72 ? "168, 130, 255" : "90, 205, 255",
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    function draw(time) {
      ctx.clearRect(0, 0, width, height);
      const linkDist = Math.min(150, Math.max(100, width * 0.09));

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;

        if (n.x < -20) n.x = width + 20;
        if (n.x > width + 20) n.x = -20;
        if (n.y < -20) n.y = height + 20;
        if (n.y > height + 20) n.y = -20;

        // 鼠标轻推
        const dxm = n.x - mouse.x;
        const dym = n.y - mouse.y;
        const dm = Math.hypot(dxm, dym);
        if (dm < 130 && dm > 0.01) {
          const force = (130 - dm) / 130 * 0.5;
          n.x += (dxm / dm) * force;
          n.y += (dym / dm) * force;
        }

        const twinkle = 0.55 + Math.sin(time / 900 + n.phase) * 0.35;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${n.hue}, ${(twinkle * 0.75).toFixed(3)})`;
        ctx.fill();
      }

      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i];
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < linkDist) {
            const alpha = (1 - dist / linkDist) * 0.22;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(110, 180, 255, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    }

    function start() {
      cancelAnimationFrame(rafId);
      if (reduceMotion) {
        draw(0);
        cancelAnimationFrame(rafId);
      } else {
        rafId = requestAnimationFrame(draw);
      }
    }

    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        resize();
        start();
      }, 160);
    });

    hero.addEventListener("pointermove", (e) => {
      const rect = hero.getBoundingClientRect();
      mouse.x = e.clientX - rect.left;
      mouse.y = e.clientY - rect.top;
    });
    hero.addEventListener("pointerleave", () => {
      mouse.x = -9999;
      mouse.y = -9999;
    });

    // 离开视口时暂停，节省性能
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) start();
        else cancelAnimationFrame(rafId);
      });
    }, { threshold: 0.02 });
    io.observe(hero);

    resize();
    start();
  }

  /* ---------------- HUD 节点数与打字机 ---------------- */
  function initHudExtras() {
    const nodesEl = $("#hudNodes");
    if (nodesEl && !reduceMotion) {
      let val = 1024;
      setInterval(() => {
        val = Math.max(980, Math.min(1088, val + Math.round((Math.random() - 0.5) * 10)));
        nodesEl.textContent = val;
      }, 1400);
    }

    const target = $("#typewriter");
    if (!target) return;
    const phrases = [
      "把想法写成代码，把代码打包成软件",
      "桌面工具 · 效率软件 · 移动应用",
      "全部免费下载，持续更新",
      "在管理后台上传安装包，公网页面自动更新"
    ];
    if (reduceMotion) {
      target.textContent = phrases[0];
      return;
    }
    let pi = 0;
    let ci = 0;
    let deleting = false;

    function tick() {
      const phrase = phrases[pi];
      if (!deleting) {
        ci++;
        target.textContent = phrase.slice(0, ci);
        if (ci >= phrase.length) {
          deleting = true;
          setTimeout(tick, 1900);
          return;
        }
        setTimeout(tick, 78 + Math.random() * 60);
      } else {
        ci -= 2;
        if (ci <= 0) {
          ci = 0;
          deleting = false;
          pi = (pi + 1) % phrases.length;
          target.textContent = "";
          setTimeout(tick, 420);
          return;
        }
        target.textContent = phrase.slice(0, ci);
        setTimeout(tick, 34);
      }
    }
    setTimeout(tick, 900);
  }

  /* ---------------- 数据加载 ---------------- */
  async function loadSoftware() {
    try {
      const res = await fetch("software.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const items = Array.isArray(data.items) ? data.items : [];
      return { items, updatedAt: data.updatedAt || "" };
    } catch (err) {
      // 本地 file:// 打开或网络异常时使用内置示例
      const items = Array.isArray(CFG.sampleSoftware) ? CFG.sampleSoftware : [];
      return { items, updatedAt: "", fallback: true };
    }
  }

  /* ---------------- 渲染：筛选器 / 卡片 / 统计 ---------------- */
  function getAllPlatforms(items) {
    const set = new Set();
    items.forEach((it) => (it.platforms || []).forEach((p) => set.add(p)));
    return Array.from(set);
  }

  function renderFilters() {
    const wrap = $("#filters");
    if (!wrap) return;
    const platforms = getAllPlatforms(state.items);
    const options = ["全部"].concat(platforms);
    if (!options.includes(state.platform)) state.platform = "全部";
    wrap.innerHTML = options
      .map(
        (p) =>
          `<button class="filter-btn${p === state.platform ? " active" : ""}" role="tab" aria-selected="${p === state.platform}" data-platform="${escapeHtml(p)}" type="button">${escapeHtml(p)}</button>`
      )
      .join("");
  }

  function getFilteredItems() {
    const kw = state.keyword.trim().toLowerCase();
    return state.items.filter((it) => {
      if (state.platform !== "全部" && !(it.platforms || []).includes(state.platform)) return false;
      if (!kw) return true;
      const haystack = [it.name, it.description, (it.tags || []).join(" "), (it.platforms || []).join(" ")]
        .join(" ")
        .toLowerCase();
      return haystack.includes(kw);
    });
  }

  function renderWorks() {
    const grid = $("#worksGrid");
    const empty = $("#worksEmpty");
    if (!grid) return;
    const list = getFilteredItems();
    grid.innerHTML = "";

    if (!list.length) {
      empty.hidden = false;
      const emptyText = $("#emptyText");
      if (emptyText) {
        emptyText.textContent = state.items.length
          ? "还没有符合条件的软件，换个关键词或筛选条件试试。"
          : "还没有上传软件，进入管理后台上传第一个安装包吧。";
      }
      return;
    }
    empty.hidden = true;

    list.forEach((item, idx) => {
      const card = document.createElement("article");
      card.className = "soft-card";
      card.style.setProperty("--delay", Math.min(idx * 70, 420) + "ms");

      const platforms = (item.platforms || []).map(
        (p) => `<span class="chip">${escapeHtml(p)}</span>`
      );
      const tags = (item.tags || []).map((t) => `<span class="tag">${escapeHtml(t)}</span>`);
      const url = resolveUrl(item);
      const isDemo = !!item.demo || !url;
      const updated = formatDate(item.updatedAt || item.createdAt);
      const size = item.size || "—";

      card.innerHTML = `
        <div class="soft-top">
          <div class="soft-icon" aria-hidden="true">${escapeHtml(item.icon || "🚀")}</div>
          <div class="soft-badges">
            ${item.version ? `<span class="chip chip-version">${escapeHtml(item.version)}</span>` : ""}
            ${isDemo ? '<span class="chip chip-demo">示例</span>' : ""}
            ${platforms.join("")}
          </div>
        </div>
        <h3 class="soft-name">${escapeHtml(item.name || "未命名软件")}</h3>
        <p class="soft-desc">${escapeHtml(item.description || "暂无简介")}</p>
        <div class="soft-tags">${tags.join("")}</div>
        <div class="soft-foot">
          <div class="soft-meta">
            <span>大小 <b>${escapeHtml(size)}</b></span>
            <span>更新 <b>${escapeHtml(updated)}</b></span>
          </div>
          <a class="btn btn-primary soft-download" href="${isDemo ? "#" : escapeHtml(url)}"
             ${isDemo ? 'data-demo="1"' : 'download target="_blank" rel="noopener"'}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/></svg>
            ${isDemo ? "待上传" : "下载"}
          </a>
        </div>
      `;

      // 鼠标聚光跟随
      card.addEventListener("pointermove", (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", ((e.clientX - rect.left) / rect.width) * 100 + "%");
        card.style.setProperty("--my", ((e.clientY - rect.top) / rect.height) * 100 + "%");
      });

      const dl = $(".soft-download", card);
      if (dl && dl.dataset.demo) {
        dl.addEventListener("click", (e) => {
          e.preventDefault();
          toast("这是示例条目，请到管理后台上传真实安装包", "error");
        });
      }

      grid.appendChild(card);
    });
  }

  function animateNumber(el, target) {
    if (!el) return;
    if (reduceMotion) {
      el.textContent = String(target);
      return;
    }
    const duration = 900;
    const startTime = performance.now();
    function step(now) {
      const p = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(target * eased));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function renderStats(updatedAt) {
    const count = state.items.length;
    const platforms = getAllPlatforms(state.items).length;
    const dates = state.items
      .map((it) => it.updatedAt || it.createdAt || "")
      .filter(Boolean)
      .map((d) => new Date(d))
      .filter((d) => !isNaN(d.getTime()))
      .sort((a, b) => b - a);

    let latest = "—";
    if (dates.length) latest = formatDate(dates[0]);
    else if (updatedAt) latest = formatDate(updatedAt);

    animateNumber($("#statCount"), count);
    animateNumber($("#statPlatforms"), platforms);
    const latestEl = $("#statLatest");
    if (latestEl) latestEl.textContent = latest;
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindEvents() {
    const filters = $("#filters");
    if (filters) {
      filters.addEventListener("click", (e) => {
        const btn = e.target.closest(".filter-btn");
        if (!btn) return;
        state.platform = btn.dataset.platform;
        $$(".filter-btn", filters).forEach((b) => {
          const active = b === btn;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        renderWorks();
      });
    }

    const search = $("#searchInput");
    if (search) {
      let timer = 0;
      search.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          state.keyword = search.value;
          renderWorks();
        }, 120);
      });
    }
  }

  /* ---------------- 滚动与显现动效 ---------------- */
  function initScrollFx() {
    const nav = $("#nav");
    const hero = $("#hero");
    const visual = $(".hero-visual");
    const copy = $(".hero-copy");

    let ticking = false;
    function onScroll() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const y = window.scrollY || window.pageYOffset;
        if (nav) nav.classList.toggle("scrolled", y > 24);
        if (!reduceMotion && hero && y < window.innerHeight) {
          if (visual) visual.style.transform = `translateY(${y * 0.1}px)`;
          if (copy) {
            copy.style.opacity = String(Math.max(0, 1 - y / (window.innerHeight * 0.85)));
          }
        }
        ticking = false;
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const revealEls = $$(".reveal");
    if ("IntersectionObserver" in window && revealEls.length) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
      );
      revealEls.forEach((el) => io.observe(el));
    } else {
      revealEls.forEach((el) => el.classList.add("in"));
    }
  }

  /* ---------------- 启动 ---------------- */
  async function init() {
    applyConfig();
    initConstellation();
    initHudExtras();
    initScrollFx();
    bindEvents();

    const { items, updatedAt } = await loadSoftware();
    state.items = items;
    renderFilters();
    renderWorks();
    renderStats(updatedAt);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
