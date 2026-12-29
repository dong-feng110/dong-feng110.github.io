/* monzei 首页脚本：像素场景 / 配置注入 / 作品清单 / 8-bit 音效 */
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
        g.gain.setValueAtTime(vol || 0.056, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.start(t);
        o.stop(t + dur + 0.02);
      } catch (e) { /* 忽略音频异常 */ }
    },
    click: function () {
      this.blip(620, 0.05, "square", 0.056);
      this.blip(930, 0.07, "square", 0.052, 0.045);
    },
    select: function () {
      this.blip(520, 0.045, "square", 0.046);
    },
    coin: function () {
      this.blip(988, 0.07, "square", 0.056);
      this.blip(1319, 0.14, "square", 0.052, 0.07);
    },
    error: function () {
      this.blip(200, 0.12, "sawtooth", 0.056);
      this.blip(140, 0.16, "sawtooth", 0.056, 0.1);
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
    const brand = CFG.brand || "monzei";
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
    ["#navGithub", "#faqGithub", "#footerGithub"].forEach((sel) => {
      const el = $(sel);
      if (el) el.href = gh;
    });
    if (CFG.email) {
      const mail = "mailto:" + CFG.email;
      ["#aboutMail", "#faqMail"].forEach((sel) => {
        const el = $(sel);
        if (el) el.href = mail;
      });
    }

    const idCode = $("#idCode");
    if (idCode && CFG.githubUser) {
      idCode.textContent = "MZ-" + CFG.githubUser.replace(/[^0-9a-zA-Z]/g, "").slice(-4).toUpperCase();
    }

    // 技能条（RPG 属性条）
    const skillList = $("#skillList");
    if (skillList && Array.isArray(CFG.skills)) {
      const colors = ["var(--yellow)", "var(--pink)", "var(--night-2)", "var(--green)", "var(--purple)"];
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
     像素白昼画布（马里奥配色：蓝天 / 绿丘 / 水管 / 问号砖 / 砖块地面）
     低分辨率绘制 + CSS 放大，保证像素颗粒
     ============================================================ */
  function initPixelScene() {
    const canvas = $("#pixelScene");
    const hero = $("#hero");
    if (!canvas || !hero || !SP) return;
    const ctx = canvas.getContext("2d");
    const SKY = ["#3f7bf0", "#4a86f7", "#5c94fc", "#6aa2ff", "#7cb0ff", "#8ebeff"];
    const STAR_COLORS = ["#ffffff", "#fff3a0", "#ffffff", "#dce8ff"];
    const robotPix = SP.pixels("robot");
    const heartPix = SP.pixels("heart");
    const cloudPix = SP.pixels("cloud");
    const coinPix = SP.pixels("coin");
    // 问号砖 10x10 字符图：d=边框金棕 y=砖黄 #=问号深棕
    const QMAP = [
      ".dddddddd.",
      "dy.####.yd",
      "dy##..##yd",
      "dy....##yd",
      "dy...##.yd",
      "dy..##..yd",
      "dy..##..yd",
      "dy......yd",
      "dy..##..yd",
      ".dddddddd."
    ];
    const QPAL = { d: "#a06a00", y: "#fbd000", "#": "#7a4a00" };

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
      const starCount = Math.round((W * horizon) / 900);
      for (let i = 0; i < starCount; i++) {
        stars.push({
          x: irnd(0, W - 1),
          y: irnd(0, Math.round(horizon * 0.6)),
          color: STAR_COLORS[irnd(0, STAR_COLORS.length - 1)],
          size: Math.random() < 0.16 ? 2 : 1,
          phase: rnd(0, Math.PI * 2),
          speed: rnd(0.6, 2.2)
        });
      }

      const clouds = [
        { x: rnd(10, W * 0.35), y: Math.round(horizon * 0.22), speed: rnd(0.5, 1.0) },
        { x: rnd(W * 0.4, W * 0.75), y: Math.round(horizon * 0.4), speed: rnd(0.35, 0.8) },
        { x: rnd(0, W * 0.6), y: Math.round(horizon * 0.56), speed: rnd(0.3, 0.6) }
      ];

      // 远山 / 近山（阶梯轮廓，马里奥绿丘）
      const farH = [];
      const nearH = [];
      for (let x = 0; x < W; x += 2) {
        farH.push(Math.round(11 + 9 * Math.sin(x * 0.035) + 4 * Math.sin(x * 0.09 + 1.2)));
        nearH.push(Math.round(7 + 6 * Math.sin(x * 0.06 + 2.0) + 3 * Math.sin(x * 0.15 + 0.4)));
      }

      // 关卡元素：水管 / 问号砖 / 砖块 / 金币 / 旗杆（放在左侧，避开居中文字）
      const pipe = { x: 20, w: 18, h: 28 };
      const qblock = { x: 52, y: horizon - 52, size: 10 };
      const bblock = { x: 64, y: horizon - 52, size: 10 };
      const coins = [
        { x: 54, y: horizon - 72, phase: 0 },
        { x: 65, y: horizon - 76, phase: 1.6 },
        { x: 76, y: horizon - 72, phase: 3.1 }
      ];
      const flag = { x: W - 16, h: 48 };

      scene = {
        horizon: horizon,
        groundH: groundH,
        stars: stars,
        clouds: clouds,
        farH: farH,
        nearH: nearH,
        pipe: pipe,
        qblock: qblock,
        bblock: bblock,
        coins: coins,
        flag: flag,
        robotX: Math.round(W * 0.78),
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

      // 像素太阳（右上角）
      const sunX = W - 44;
      const sunY = 24;
      ctx.fillStyle = "#fbd000";
      for (let dy = -9; dy <= 9; dy++) {
        const half = Math.round(Math.sqrt(Math.max(0, 81 - dy * dy)));
        ctx.fillRect(sunX - half, sunY + dy, half * 2, 1);
      }
      ctx.fillStyle = "#fff3a0";
      for (let dy = -5; dy <= 1; dy++) {
        const half = Math.round(Math.sqrt(Math.max(0, 25 - dy * dy)));
        ctx.fillRect(sunX - half - 1, sunY + dy - 1, half * 2, 1);
      }
      ctx.fillStyle = "#ffe066";
      [[-13, 0], [13, 0], [0, -13], [0, 13], [-10, -10], [10, -10], [-10, 10], [10, 10]].forEach((r) => {
        ctx.fillRect(sunX + r[0] - 1, sunY + r[1], 2, 2);
      });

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
          ctx.fillStyle = k === 0 ? "#ffffff" : "#fbd000";
          ctx.fillRect(hx - k * 2, hy - k, 1, 1);
        }
        ctx.globalAlpha = 1;
        sh.life++;
        if (sh.life > sh.max || hx > W || hy > s.horizon) s.shoot = null;
      }

      // 云（白色像素云）
      const cloudPal = { w: "#ffffff", o: "#cfe0ff" };
      for (let i = 0; i < s.clouds.length; i++) {
        const c = s.clouds[i];
        if (!reduceMotion) c.x += c.speed * 0.06;
        if (c.x > W + 4) c.x = -cloudPix.w - 4;
        drawSprite(cloudPix, Math.round(c.x), c.y, cloudPal);
      }

      // 远山（浅绿）
      ctx.fillStyle = "#4fb85c";
      for (let i = 0; i < s.farH.length; i++) {
        const h = s.farH[i];
        ctx.fillRect(i * 2, s.horizon - h, 2, h);
      }
      // 近山（深绿）
      ctx.fillStyle = "#37a047";
      for (let i = 0; i < s.nearH.length; i++) {
        const h = s.nearH[i];
        ctx.fillRect(i * 2, s.horizon - h, 2, h);
      }

      // 砖块地面（马里奥经典砖纹）
      ctx.fillStyle = "#8a2f06";
      ctx.fillRect(0, s.horizon, W, H - s.horizon);
      for (let row = 0; s.horizon + row * 8 < H; row++) {
        const y = s.horizon + row * 8;
        const offset = row % 2 === 0 ? 0 : -8;
        for (let x = offset; x < W; x += 16) {
          ctx.fillStyle = "#c84c0c";
          ctx.fillRect(x + 1, y + 1, 14, 6);
          ctx.fillStyle = "#e8742a";
          ctx.fillRect(x + 1, y + 1, 14, 1);
        }
      }
      ctx.fillStyle = "#f0a04a";
      ctx.fillRect(0, s.horizon, W, 1);

      // 绿色水管
      const p = s.pipe;
      const py = s.horizon - p.h;
      ctx.fillStyle = "#43b047";
      ctx.fillRect(p.x, py + 6, p.w, p.h - 6);
      ctx.fillStyle = "#7fe083";
      ctx.fillRect(p.x + 2, py + 6, 3, p.h - 6);
      ctx.fillStyle = "#1f7a2e";
      ctx.fillRect(p.x + p.w - 4, py + 6, 4, p.h - 6);
      ctx.fillStyle = "#43b047";
      ctx.fillRect(p.x - 2, py, p.w + 4, 6);
      ctx.fillStyle = "#7fe083";
      ctx.fillRect(p.x, py, 3, 6);
      ctx.fillStyle = "#1f7a2e";
      ctx.fillRect(p.x + p.w - 2, py, 4, 6);

      // 问号砖 + 砖块
      const q = s.qblock;
      for (let ry2 = 0; ry2 < QMAP.length; ry2++) {
        for (let rx2 = 0; rx2 < QMAP[ry2].length; rx2++) {
          const ch = QMAP[ry2][rx2];
          if (ch === ".") continue;
          ctx.fillStyle = QPAL[ch];
          ctx.fillRect(q.x + rx2, q.y + ry2, 1, 1);
        }
      }
      const bb = s.bblock;
      ctx.fillStyle = "#c84c0c";
      ctx.fillRect(bb.x, bb.y, bb.size, bb.size);
      ctx.fillStyle = "#e8742a";
      ctx.fillRect(bb.x, bb.y + 1, bb.size, 1);
      ctx.fillStyle = "#7a2a05";
      ctx.fillRect(bb.x, bb.y, bb.size, 1);
      ctx.fillRect(bb.x, bb.y + 5, bb.size, 1);
      ctx.fillRect(bb.x + 5, bb.y + 1, 1, 4);
      ctx.fillRect(bb.x + 2, bb.y + 6, 1, 4);
      ctx.fillRect(bb.x + 8, bb.y + 6, 1, 4);

      // 漂浮金币（上下浮动）
      for (let i = 0; i < s.coins.length; i++) {
        const c = s.coins[i];
        const cy = c.y + (reduceMotion ? 0 : Math.round(Math.sin(t / 450 + c.phase) * 2));
        drawSprite(coinPix, c.x, cy);
      }

      // 旗杆 + 绿旗
      const f = s.flag;
      const fy = s.horizon - f.h;
      ctx.fillStyle = "#e6e0d0";
      ctx.fillRect(f.x, fy, 2, f.h);
      ctx.fillStyle = "#fcf8e8";
      ctx.fillRect(f.x, fy, 1, f.h);
      ctx.fillStyle = "#fbd000";
      ctx.fillRect(f.x - 1, fy - 4, 4, 4);
      ctx.fillStyle = "#43b047";
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(f.x - 8, fy + 2 + i, 8 - i, 1);
      }

      // 机器人吉祥物（上下浮动 + 头顶爱心）
      const bob = reduceMotion ? 0 : Math.round(Math.sin(t / 460));
      const rx = s.robotX;
      const ry = s.robotY + bob;
      drawSprite(robotPix, rx, ry);
      // 天线发光
      if (!reduceMotion && Math.sin(t / 320) > 0.2) {
        ctx.fillStyle = "#fbd000";
        ctx.fillRect(rx + 7, ry, 2, 1);
      }
      // 漂浮爱心
      const hb = reduceMotion ? 0 : Math.round(Math.sin(t / 700) * 2);
      const heartY = ry - 9 + hb;
      const heartPal = { c: "#e52521", w: "#ffe3e0", o: "#e52521" };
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
      return { items: [], updatedAt: "" };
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
          : "新作品正在打磨中，敬请期待。";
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
      const updated = formatDate(item.updatedAt || item.createdAt);
      const size = item.size || "—";

      card.innerHTML =
        '<div class="cart-top">' +
        '<div class="cart-icon" aria-hidden="true">' + esc(item.icon || "🚀") + "</div>" +
        '<div class="cart-badges">' +
        (item.version ? '<span class="chip chip-version">' + esc(item.version) + "</span>" : "") +
        platforms +
        "</div>" +
        "</div>" +
        '<p class="cart-stage">STAGE ' + String(idx + 1).padStart(2, "0") + "</p>" +
        '<h3 class="cart-name">' + esc(item.name || "未命名软件") + "</h3>" +
        '<p class="cart-desc">' + esc(item.description || "暂无简介") + "</p>" +
        '<div class="cart-tags">' + tags + "</div>" +
        '<div class="cart-foot">' +
        '<div class="cart-meta"><span>大小 <b>' + esc(size) + "</b></span><span>更新 <b>" + esc(updated) + "</b></span></div>" +
        (url
          ? '<a class="px-btn px-btn-yellow cart-dl" href="' + esc(url) + '" download target="_blank" rel="noopener">' +
            '<span class="btn-ico" data-sprite="download"></span>下载</a>'
          : '<span class="px-btn cart-dl is-disabled"><span class="btn-ico" data-sprite="cartridge"></span>暂未提供</span>') +
        "</div>";

      const dl = card.querySelector(".cart-dl");
      if (dl && dl.tagName === "A") {
        dl.addEventListener("click", () => Sound.coin());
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
      if (btn) Sound.click();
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
    const tools = $("#worksTools");
    if (tools) tools.hidden = state.items.length === 0;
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
