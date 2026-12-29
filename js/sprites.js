/* monzei 像素精灵库：用字符网格定义 16x16 像素画，运行时渲染为 SVG rect（马里奥配色） */
(function () {
  "use strict";

  // 调色板（马里奥配色）：o=描边墨色 w=奶油白 c=马里奥红 p=金币黄 y=金币黄 d=背带裤蓝 u=砖块棕 g=灰蓝 i=跟随 currentColor
  const PALETTE = {
    o: "#1a1024",
    w: "#fcf8e8",
    c: "#e52521",
    p: "#fbd000",
    y: "#fbd000",
    d: "#2a5bd7",
    u: "#c84c0c",
    l: "#f7a531",
    g: "#9aa7d6",
    k: "#1f47b0"
  };

  const SPRITES = {
    // 像素机器人（吉祥物）
    robot: [
      ".......pp.......",
      ".......oo.......",
      "....oooooooo....",
      "...owwwwwwwwo...",
      "..owwwwwwwwwwo..",
      "..owddddddddwo..",
      "..owdccddccdwo..",
      "..owddddddddwo..",
      "..owwwwwwwwwwo..",
      "...oooooooooo...",
      "...occcccccco...",
      "...occcppccco...",
      "...occcccccco...",
      "...oooooooooo...",
      "....ooo..ooo....",
      "....ooo..ooo...."
    ],
    heart: [
      ".oo.oo.",
      "occccco",
      "ocwccco",
      ".occco.",
      "..oco..",
      "...o..."
    ],
    star: [
      "...y...",
      "..yyy..",
      ".yyyyy.",
      "yyyyyyy",
      ".yyyyy.",
      "..yyy..",
      ".yy.yy."
    ],
    coin: [
      "..oooo..",
      ".oyyyyo.",
      "oyywyyyo",
      "oyywyyyo",
      "oyyyyyyo",
      "oyyyyyyo",
      ".oyyyyo.",
      "..oooo.."
    ],
    moon: [
      "...oooo...",
      "..owwwwo..",
      ".owwwwwwo.",
      ".owddwwwo.",
      "owwwddwwwo",
      "owwwwwwwwo",
      "owwwddwwwo",
      ".owwwwwwo.",
      "..owwwwo..",
      "...oooo..."
    ],
    cloud: [
      "....oooo....",
      "..oowwwwoo..",
      ".owwwwwwwwo.",
      "owwwwwwwwwwo",
      ".oooooooooo."
    ],
    cursor: [
      "ii...",
      "iiii.",
      "iiiii",
      "iiii.",
      "ii..."
    ],
    download: [
      "...iii...",
      "...iii...",
      "...iii...",
      "iiiiiiiii",
      ".iiiiiii.",
      "..iiiii..",
      "...iii...",
      ".........",
      "iiiiiiiii"
    ],
    upload: [
      "...iii...",
      "..iiiii..",
      ".iiiiiii.",
      "iiiiiiiii",
      "...iii...",
      "...iii...",
      "...iii...",
      ".........",
      "iiiiiiiii"
    ],
    check: [
      "......i",
      ".....ii",
      "i...ii.",
      "ii.ii..",
      ".iii...",
      "..i...."
    ],
    speakerOn: [
      "..i........",
      ".ii...i....",
      "iiii.i...i.",
      "iiii.i...i.",
      "iiii.i...i.",
      ".ii...i....",
      "..i........"
    ],
    speakerOff: [
      "..i........",
      ".ii..i...i.",
      "iiii..i.i..",
      "iiii...i...",
      "iiii..i.i..",
      ".ii..i...i.",
      "..i........"
    ],
    ghost: [
      "....oooo....",
      "..oowwwwoo..",
      ".owwwwwwwwo.",
      ".owwwwwwwwo.",
      ".owddwwddwo.",
      ".owddwwddwo.",
      ".owwwwwwwwo.",
      ".owwwwwwwwo.",
      ".owwwwwwwwo.",
      ".owwwwwwwwo.",
      ".owo.owo.owo"
    ],
    cartridge: [
      ".oooooooo.",
      "oiiiiiiiio",
      "oiiiiiiiio",
      "oiiiiiiiio",
      "oiiiiiiiio",
      "oiiiiiiiio",
      "oooooooooo",
      "oiiiiiiiio",
      "oiiiiiiiio",
      "oiiiiiiiio",
      ".oooooooo."
    ]
  };

  function render(name, opts) {
    const rows = SPRITES[name];
    if (!rows) return "";
    const o = opts || {};
    const palette = Object.assign({}, PALETTE, o.palette || {});
    const h = rows.length;
    const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
    let rects = "";
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === "." || ch === " ") continue;
        const color = ch === "i" ? "currentColor" : palette[ch] || ch;
        rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${color}"/>`;
      }
    }
    const style = o.size ? ` style="width:${o.size}px;height:auto"` : "";
    const cls = "px-sprite" + (o.className ? " " + o.className : "");
    return `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true" focusable="false"${style}>${rects}</svg>`;
  }

  function hydrate(root) {
    const scope = root || document;
    scope.querySelectorAll("[data-sprite]").forEach((el) => {
      if (el.dataset.spriteDone === "1") return;
      el.innerHTML = render(el.dataset.sprite, { palette: el.dataset.palette ? JSON.parse(el.dataset.palette) : null });
      el.dataset.spriteDone = "1";
    });
  }

  // 供 canvas 场景绘制使用：返回某行的像素点列表
  function pixels(name) {
    const rows = SPRITES[name] || [];
    const list = [];
    for (let y = 0; y < rows.length; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (ch === "." || ch === " " || ch === "i") continue;
        list.push({ x: x, y: y, ch: ch });
      }
    }
    return { list: list, w: rows.reduce((m, r) => Math.max(m, r.length), 0), h: rows.length };
  }

  window.PixelSprites = { render: render, hydrate: hydrate, pixels: pixels, maps: SPRITES, palette: PALETTE };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => hydrate(document));
  } else {
    hydrate(document);
  }
})();
