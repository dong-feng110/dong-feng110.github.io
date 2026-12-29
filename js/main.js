/* DF.LAB 首页脚本：像素场景 / 配置注入 / 作品清单 / 8-bit 音效 */
(function () {
  "use strict";

  const CFG = window.SITE_CONFIG || {};
  const SP = window.PixelSprites;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const state = { items: [], platform: "全部", keyword: "" };

  /* ============================================================
     工具函数
     ============================================================ */
  function esc(str) {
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
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }

  function resolveUrl(item) {
    if (item.externalUrl) return item.externalUrl;
    if (item.downloadUrl) return encodeURI(item.downloadUrl);
    return "";
  }

  /* ============================================================
     8-bit 音效（WebAudio 方波）
     ============================================================ */
  const Sound = {
    ac: null,
    enabled: localStorage.getItem("df_sound") !== "off",
    ctx: function () {
      if (!this.ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ac = new AC();
      }
      if (this.ac.state === "suspended") this.ac.resume();
      return this.ac;
    },
    blip: function (freq, dur, type, vol, delay) {
      if (!this.enabled) return;
      try {
        const a = this.ctx();
        if (!a) return;
        const o = a.createOscillator();
        const g = a.createGain();
        o.type = type || "square";
        o.frequency.value = freq;
        o.connect(g);
        g.connect(a.destination);
        const t = a.currentTime + (delay || 0);
        g.gain.setValueAtTime(vol || 0.028, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.start(t);
        o.stop(t + dur + 0.02);
      } catch (e) { /* 忽略音频异常 */ }
    },
    click: function () {
      this.blip(620, 0.05, "square", 0.028);
      this.blip(930, 0.07, "square", 0.026, 0.045);
    },
    select: function () {
      this.blip(520, 0.045, "square", 0.022);
    },
    coin: function () {
      this.blip(988, 0.07, "square", 0.028);
      this.blip(1319, 0.14, "square", 0.026, 0.07);
    },
    error: function () {
      this.blip(200, 0.12, "sawtooth", 0.028);
      this.blip(140, 0.16, "sawtooth", 0.028, 0.1);
    },
    toggle: function () {
      this.enabled = !this.enabled;
      localStorage.setItem("df_sound", this.enabled ? "on" : "off");
      if (this.enabled) this.click();
      return this.enabled;
    }
  };

  function initSoundUI() {
    const btn = $("#soundToggle");
    if (!btn) return;
    const icon = btn.querySelector("[data-sprite]") || btn;
    const paint = () => {
      icon.innerHTML = SP.render(Sound.enabled ? "speakerOn" : "speakerOff");
      btn.classList.toggle("off", !Sound.enabled);
    };
    paint();
    btn.addEventListener("click", () => {
      Sound.toggle();
      paint();
    });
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
      setTimeout(() => el.remove(), 260);
    }, 2400);
  }

  /* ============================================================
     配置注入
     ============================================================ */
  function applyConfig() {
    const brand = CFG.brand || "DF.LAB";
    let brandHtml;
    if (brand.indexOf(".") >= 0) {
      const parts = brand.split(".");
      brandHtml = esc(parts[0]) + '<span class="brand-dot">.</span>' + esc(parts.slice(1).join("."));
    } else {
      brandHtml = esc(brand);
    }
    $$(".brand-name").forEach((el) => (el.innerHTML = brandHtml));

    const heroBrand = $("#heroBrand");
    if (heroBrand) heroBrand.textContent = brand;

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

    const idCode = $("#idCode");
    if (idCode && CFG.githubUser) {
      idCode.textContent = "DF-" + CFG.githubUser.replace(/[^0-9a-zA-Z]/g, "").slice(-4).toUpperCase();
    }

    // 技能条（RPG 属性条）
    const skillList = $("#skillList");
    if (skillList && Array.isArray(CFG.skills)) {
      const colors = ["var(--yellow)", "var(--pink)", "var(--cyan)", "var(--green)", "var(--purple)"];
      const levels = [92, 86, 80, 74, 68];
      skillList.innerHTML = CFG.skills
        .map((s, i) => {
          const v = levels[i % levels.length];
          const c = colors[i % colors.length];
          return (
            '<div class="stat-row">' +
            '<span class="stat-name">' + esc(s) + "</span>" +
            '<span class="stat-bar"><i style="--v:' + v + "%;--c:" + c + '"></i></span>' +
            '<span class="stat-val">' + v + "</span>" +
            "</div>"
          );
        })
        .join("");
    }
  }

  /* ============================================================
     像素夜景画布（低分辨率绘制 + CSS 放大，保证像素颗粒）
     ============================================================ */
  function initPixelScene() {
    const canvas = $("#pixelScene");
    const hero = $("#hero");
    if (!canvas || !hero || !SP) return;
    const ctx = canvas.getContext("2d");
    const SKY = ["#070a1f", "#0a0e28", "#0d1231", "#11173c", "#151c48", "#1a2254"];
    const STAR_COLORS = ["#f6f0dd", "#4be3ff", "#ffcd4d", "#a9b1e4", "#f6f0dd"];
    const moonPix = SP.pixels("moon");
    const robotPix = SP.pixels("robot");
    const heartPix = SP.pixels("heart");
    const cloudPix = SP.pixels("cloud");

    let W = 240;
    let H = 150;
    let raf = 0;
    let running = false;
    let scene = null;

    function rnd(min, max) {
      return min + Math.random() * (max - min);
    }
    function irnd(min, max) {
      return Math.floor(rnd(min, max + 1));
    }

    function build() {
      const horizon = Math.round(H * 0.74);
      const groundH = H - horizon;

      const stars = [];
      const starCount = Math.round((W * horizon) / 520);
      for (let i = 0; i < starCount; i++) {
        stars.push({
          x: irnd(0, W - 1),
          y: irnd(0, Math.round(horizon * 0.82)),
          color: STAR_COLORS[irnd(0, STAR_COLORS.length - 1)],
          size: Math.random() < 0.16 ? 2 : 1,
          phase: rnd(0, Math.PI * 2),
          speed: rnd(0.6, 2.2)
        });
      }

      const clouds = [
        { x: rnd(10, W * 0.45), y: Math.round(horizon * 0.3), speed: rnd(0.5, 1.1) },
        { x: rnd(W * 0.45, W), y: Math.round(horizon * 0.44), speed: rnd(0.35, 0.8) }
      ];

      // 远山 / 近山（阶梯轮廓）
      const farH = [];
      const nearH = [];
      for (let x = 0; x < W; x += 2) {
        farH.push(Math.round(10 + 8 * Math.sin(x * 0.045) + 5 * Math.sin(x * 0.11 + 1.4)));
        nearH.push(Math.round(6 + 6 * Math.sin(x * 0.07 + 2.1) + 3 * Math.sin(x * 0.17 + 0.5)));
      }

      // 城市天际线 + 窗户
      const buildings = [];
      const windows = [];
      let bx = -2;
      while (bx < W + 2) {
        const bw = irnd(9, 18);
        const bh = irnd(8, Math.round(horizon * 0.32));
        buildings.push({ x: bx, w: bw, h: bh });
        for (let wy = 4; wy < bh - 2; wy += 4) {
          for (let wx = 3; wx < bw - 2; wx += 3) {
            if (Math.random() < 0.42) {
              windows.push({
                x: bx + wx,
                y: horizon - bh + wy,
                color: Math.random() < 0.72 ? "#ffcd4d" : "#4be3ff",
                phase: rnd(0, Math.PI * 2),
                speed: rnd(0.3, 1.1)
              });
            }
          }
        }
        bx += bw + irnd(0, 2);
      }

      const specks = [];
      for (let i = 0; i < Math.round(W * 0.28); i++) {
        specks.push({
          x: irnd(0, W - 1),
          y: irnd(horizon + 3, H - 1),
          color: Math.random() < 0.7 ? "#161d4e" : "#2a3480"
        });
      }

      // 草丛与小花（让地面有前景细节）
      const grass = [];
      for (let i = 0; i < 30; i++) {
        grass.push({ x: irnd(1, W - 4), y: irnd(horizon + 6, H - 2), h: irnd(1, 3) });
      }
      const flowers = [];
      const FLOWER_COLORS = ["#ff5d8f", "#ffcd4d", "#4be3ff", "#9b7bff"];
      for (let i = 0; i < 18; i++) {
        flowers.push({
          x: irnd(2, W - 3),
          y: irnd(horizon + 8, H - 3),
          color: FLOWER_COLORS[irnd(0, FLOWER_COLORS.length - 1)]
        });
      }

      scene = {
        horizon: horizon,
        groundH: groundH,
        stars: stars,
        clouds: clouds,
        farH: farH,
        nearH: nearH,
        buildings: buildings,
        windows: windows,
        specks: specks,
        grass: grass,
        flowers: flowers,
        robotX: Math.round(W * 0.8),
        robotY: horizon - 16,
        shoot: null,
        nextShoot: 3200
      };
    }

    function drawSprite(pix, px, py, palette) {
      for (let i = 0; i < pix.list.length; i++) {
        const p = pix.list[i];
        ctx.fillStyle = (palette && palette[p.ch]) || SP.palette[p.ch] || "#ffffff";
        ctx.fillRect(px + p.x, py + p.y, 1, 1);
      }
    }

    function draw(time) {
      if (!scene) return;
      const t = time || 0;
      const s = scene;

      // 天空色带 + 抖动过渡
      const bandH = Math.ceil(H / SKY.length);
      for (let i = 0; i < SKY.length; i++) {
        ctx.fillStyle = SKY[i];
        ctx.fillRect(0, i * bandH, W, bandH);
      }
      for (let i = 1; i < SKY.length; i++) {
        const y0 = i * bandH;
        ctx.fillStyle = SKY[i];
        for (let r = 1; r <= 3; r++) {
          const yy = y0 - r;
          for (let x = 0; x < W; x++) {
            if (r === 1 && (x + i) % 2 === 0) ctx.fillRect(x, yy, 1, 1);
            else if (r === 2 && (x + i) % 2 === 1) ctx.fillRect(x, yy, 1, 1);
            else if (r === 3 && x % 4 === 0) ctx.fillRect(x, yy, 1, 1);
          }
        }
      }

      // 星星闪烁
      for (let i = 0; i < s.stars.length; i++) {
        const st = s.stars[i];
        const tw = 0.35 + 0.65 * Math.abs(Math.sin((t / 1000) * st.speed + st.phase));
        ctx.globalAlpha = tw;
        ctx.fillStyle = st.color;
        ctx.fillRect(st.x, st.y, st.size, st.size);
      }
      ctx.globalAlpha = 1;

      // 月亮
      drawSprite(moonPix, W - 46, 12);

      // 流星
      if (t > s.nextShoot && !s.shoot) {
        s.shoot = { x: irnd(20, Math.round(W * 0.6)), y: irnd(8, Math.round(s.horizon * 0.3)), life: 0, max: 22 };
        s.nextShoot = t + rnd(4200, 8500);
      }
      if (s.shoot) {
        const sh = s.shoot;
        const hx = Math.round(sh.x + sh.life * 1.7);
        const hy = Math.round(sh.y + sh.life * 0.75);
        for (let k = 0; k < 5; k++) {
          ctx.globalAlpha = 0.9 - k * 0.18;
          ctx.fillStyle = k === 0 ? "#ffffff" : "#4be3ff";
          ctx.fillRect(hx - k * 2, hy - k, 1, 1);
        }
        ctx.globalAlpha = 1;
        sh.life++;
        if (sh.life > sh.max || hx > W || hy > s.horizon) s.shoot = null;
      }

      // 云（深色剪影）
      const cloudPal = { w: "#1c2460", o: "#141a48" };
      for (let i = 0; i < s.clouds.length; i++) {
        const c = s.clouds[i];
        if (!reduceMotion) c.x += c.speed * 0.06;
        if (c.x > W + 4) c.x = -cloudPix.w - 4;
        drawSprite(cloudPix, Math.round(c.x), c.y, cloudPal);
      }

      // 远山
      ctx.fillStyle = "#161d52";
      for (let i = 0; i < s.farH.length; i++) {
        const h = s.farH[i];
        ctx.fillRect(i * 2, s.horizon - h, 2, h);
      }
      // 近山
      ctx.fillStyle = "#10163e";
      for (let i = 0; i < s.nearH.length; i++) {
        const h = s.nearH[i];
        ctx.fillRect(i * 2, s.horizon - h, 2, h);
      }

      // 城市天际线
      for (let i = 0; i < s.buildings.length; i++) {
        const b = s.buildings[i];
        ctx.fillStyle = "#0b1034";
        ctx.fillRect(b.x, s.horizon - b.h, b.w, b.h);
        ctx.fillStyle = "#1b2360";
        ctx.fillRect(b.x, s.horizon - b.h, b.w, 1);
      }
      // 窗户灯光
      for (let i = 0; i < s.windows.length; i++) {
        const w = s.windows[i];
        const on = 0.45 + 0.55 * Math.abs(Math.sin((t / 1000) * w.speed + w.phase));
        ctx.globalAlpha = on;
        ctx.fillStyle = w.color;
        ctx.fillRect(w.x, w.y, 1, 1);
      }
      ctx.globalAlpha = 1;

      // 地面
      ctx.fillStyle = "#060818";
      ctx.fillRect(0, s.horizon, W, H - s.horizon);
      ctx.fillStyle = "#232b6a";
      ctx.fillRect(0, s.horizon, W, 1);
      ctx.fillStyle = "#141a44";
      ctx.fillRect(0, s.horizon + 1, W, 1);
      for (let i = 0; i < s.specks.length; i++) {
        const sp = s.specks[i];
        ctx.fillStyle = sp.color;
        ctx.fillRect(sp.x, sp.y, 1, 1);
      }
      // 草丛
      for (let i = 0; i < s.grass.length; i++) {
        const g = s.grass[i];
        ctx.fillStyle = "#1b2f66";
        ctx.fillRect(g.x, g.y, 1, 2);
        ctx.fillStyle = "#27408c";
        ctx.fillRect(g.x + 1, g.y + 1 - g.h, 1, g.h + 1);
        ctx.fillStyle = "#1b2f66";
        ctx.fillRect(g.x + 2, g.y, 1, 2);
      }
      // 小花
      for (let i = 0; i < s.flowers.length; i++) {
        const f = s.flowers[i];
        ctx.fillStyle = "#24408a";
        ctx.fillRect(f.x, f.y + 1, 1, 1);
        ctx.fillStyle = f.color;
        ctx.fillRect(f.x, f.y, 1, 1);
      }

      // 机器人吉祥物（上下浮动 + 头顶爱心）
      const bob = reduceMotion ? 0 : Math.round(Math.sin(t / 460));
      const rx = s.robotX;
      const ry = s.robotY + bob;
      drawSprite(robotPix, rx, ry);
      // 天线发光
      if (!reduceMotion && Math.sin(t / 320) > 0.2) {
        ctx.fillStyle = "#ff5d8f";
        ctx.fillRect(rx + 7, ry, 2, 1);
      }
      // 漂浮爱心
      const hb = reduceMotion ? 0 : Math.round(Math.sin(t / 700) * 2);
      const heartY = ry - 9 + hb;
      const heartPal = { p: "#ff5d8f", w: "#ffd6e4", o: "#ff5d8f" };
      ctx.globalAlpha = 0.95;
      drawSprite(heartPix, rx + 5, heartY, heartPal);
      ctx.globalAlpha = 1;
    }

    function loop(time) {
      draw(time);
      if (running) raf = requestAnimationFrame(loop);
    }

    function start() {
      if (running) return;
      if (reduceMotion) {
        draw(0);
        return;
      }
      running = true;
      raf = requestAnimationFrame(loop);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    function resize() {
      const rect = hero.getBoundingClientRect();
      W = 240;
      H = Math.max(132, Math.round((W * rect.height) / Math.max(rect.width, 1)));
      canvas.width = W;
      canvas.height = H;
      build();
      if (!running) draw(performance.now());
    }

    let resizeTimer = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 160);
    });

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) start();
            else stop();
          });
        },
        { threshold: 0.02 }
      );
      io.observe(hero);
    } else {
      start();
    }

    resize();
    start();
  }

  /* ============================================================
     数据加载与渲染
     ============================================================ */
  async function loadSoftware() {
    try {
      const res = await fetch("software.json?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      return { items: Array.isArray(data.items) ? data.items : [], updatedAt: data.updatedAt || "" };
    } catch (err) {
      return { items: Array.isArray(CFG.sampleSoftware) ? CFG.sampleSoftware : [], updatedAt: "" };
    }
  }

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
    if (options.indexOf(state.platform) < 0) state.platform = "全部";
    wrap.innerHTML = options
      .map(
        (p) =>
          '<button class="filter-btn' +
          (p === state.platform ? " active" : "") +
          '" role="tab" aria-selected="' +
          (p === state.platform) +
          '" data-platform="' +
          esc(p) +
          '" type="button"><span class="f-cur" data-sprite="cursor"></span>' +
          esc(p) +
          "</button>"
      )
      .join("");
    SP.hydrate(wrap);
  }

  function getFilteredItems() {
    const kw = state.keyword.trim().toLowerCase();
    return state.items.filter((it) => {
      if (state.platform !== "全部" && (it.platforms || []).indexOf(state.platform) < 0) return false;
      if (!kw) return true;
      const hay = [it.name, it.description, (it.tags || []).join(" "), (it.platforms || []).join(" ")]
        .join(" ")
        .toLowerCase();
      return hay.indexOf(kw) >= 0;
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

    const accents = ["var(--pink)", "var(--yellow)", "var(--cyan)", "var(--purple)", "var(--green)"];

    list.forEach((item, idx) => {
      const card = document.createElement("article");
      card.className = "cart-card";
      card.style.setProperty("--delay", Math.min(idx * 80, 480) + "ms");
      card.style.setProperty("--accent", accents[idx % accents.length]);

      const platforms = (item.platforms || [])
        .map((p) => '<span class="chip chip-plat">' + esc(p) + "</span>")
        .join("");
      const tags = (item.tags || []).map((t) => "<span>" + esc(t) + "</span>").join("");
      const url = resolveUrl(item);
      const isDemo = !!item.demo || !url;
      const updated = formatDate(item.updatedAt || item.createdAt);
      const size = item.size || "—";

      card.innerHTML =
        '<div class="cart-top">' +
        '<div class="cart-icon" aria-hidden="true">' + esc(item.icon || "🚀") + "</div>" +
        '<div class="cart-badges">' +
        (item.version ? '<span class="chip chip-version">' + esc(item.version) + "</span>" : "") +
        (isDemo ? '<span class="chip chip-demo">示例</span>' : "") +
        platforms +
        "</div>" +
        "</div>" +
        '<p class="cart-stage">STAGE ' + String(idx + 1).padStart(2, "0") + "</p>" +
        '<h3 class="cart-name">' + esc(item.name || "未命名软件") + "</h3>" +
        '<p class="cart-desc">' + esc(item.description || "暂无简介") + "</p>" +
        '<div class="cart-tags">' + tags + "</div>" +
        '<div class="cart-foot">' +
        '<div class="cart-meta"><span>大小 <b>' + esc(size) + "</b></span><span>更新 <b>" + esc(updated) + "</b></span></div>" +
        '<a class="px-btn cart-dl ' + (isDemo ? "is-demo" : "px-btn-yellow") + '" href="' + (isDemo ? "#" : esc(url)) + '" ' +
        (isDemo ? 'data-demo="1"' : 'download target="_blank" rel="noopener"') + ">" +
        '<span class="btn-ico" data-sprite="' + (isDemo ? "cartridge" : "download") + '"></span>' +
        (isDemo ? "待上传" : "下载") +
        "</a>" +
        "</div>";

      const dl = card.querySelector(".cart-dl");
      if (dl) {
        dl.addEventListener("click", (e) => {
          if (dl.dataset.demo) {
            e.preventDefault();
            Sound.error();
            toast("这是示例条目，请到管理后台上传真实安装包", "error");
          } else {
            Sound.coin();
          }
        });
      }

      grid.appendChild(card);
    });

    SP.hydrate(grid);
  }

  function animateNumber(el, target) {
    if (!el) return;
    const text = (n) => String(n).padStart(2, "0");
    if (reduceMotion) {
      el.textContent = text(target);
      return;
    }
    let i = 0;
    const steps = 10;
    const timer = setInterval(() => {
      i++;
      el.textContent = text(Math.round(target * (i / steps)));
      if (i >= steps) {
        clearInterval(timer);
        el.textContent = text(target);
      }
    }, 42);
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

  /* ============================================================
     事件绑定
     ============================================================ */
  function bindEvents() {
    const filters = $("#filters");
    if (filters) {
      filters.addEventListener("click", (e) => {
        const btn = e.target.closest(".filter-btn");
        if (!btn) return;
        Sound.select();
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

    // 通用按钮点击音效
    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".px-btn");
      if (btn && !btn.dataset.demo) Sound.click();
    });
  }

  /* ============================================================
     滚动显现
     ============================================================ */
  function initScrollFx() {
    const nav = $("#nav");
    if (nav) {
      const onScroll = () => nav.classList.toggle("scrolled", (window.scrollY || 0) > 12);
      window.addEventListener("scroll", onScroll, { passive: true });
      onScroll();
    }

    const els = $$(".reveal");
    if ("IntersectionObserver" in window && els.length) {
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("in");
              io.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.1, rootMargin: "0px 0px -30px 0px" }
      );
      els.forEach((el) => io.observe(el));
    } else {
      els.forEach((el) => el.classList.add("in"));
    }
  }

  /* ============================================================
     启动
     ============================================================ */
  async function init() {
    applyConfig();
    initSoundUI();
    initPixelScene();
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
