/* monzei 管理后台：账号密码门禁 + 通过 GitHub Contents API 上传安装包并更新 software.json */
(function () {
  "use strict";

  const CFG = window.SITE_CONFIG || {};
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const LS_TOKEN = "df_admin_token";
  const LS_OWNER = "df_admin_owner";
  const LS_REPO = "df_admin_repo";
  const LS_PASS = "df_admin_pass_hash";
  const SS_AUTH = "df_admin_auth";

  // 实测结论：78.5 MB 的包转成 Base64 后请求体约 104.7 MB，直接 422。
  // 原因是 GitHub 对单个请求体/单文件有约 100 MB 的硬上限（100 MiB = 104857600 字节），
  // 所以真正能塞进仓库的体积只有上限的 3/4 左右。这里取 60 MB（请求体约 80 MB）留足余量；
  // 更大的安装包不要走浏览器，改用 tools/publish-release.ps1 发 Releases（单文件支持 2 GB）。
  const MAX_FILE_SIZE = 60 * 1024 * 1024;
  const MAX_FILE_LABEL = "60 MB";
  const WARN_FILE_SIZE = 20 * 1024 * 1024;
  // 超过该体积改走 Git Data API（blobs → trees → commits → refs），
  // 避免 Contents API 对大文件返回 422 的问题。
  const BIG_FILE_THRESHOLD = 8 * 1024 * 1024;
  const PLATFORM_OPTIONS = ["Windows", "macOS", "Linux", "Android", "iOS", "Web"];

  const state = {
    token: "",
    owner: "",
    repo: "",
    login: "",
    avatar: "",
    items: [],
    manifestSha: null,
    branch: "",
    file: null,
    busy: false
  };

  /* ============================================================
     工具函数
     ============================================================ */
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatSize(bytes) {
    if (!bytes && bytes !== 0) return "—";
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / 1024 / 1024).toFixed(1) + " MB";
  }

  function todayStr() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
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
    }, 3000);
  }

  function utf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function base64ToUtf8(b64) {
    const bin = atob(String(b64 || "").replace(/\s/g, ""));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function encodePath(path) {
    return path.split("/").map(encodeURIComponent).join("/");
  }

  function sanitizeFileName(name) {
    const trimmed = String(name || "").trim();
    const dot = trimmed.lastIndexOf(".");
    let base = dot > 0 ? trimmed.slice(0, dot) : trimmed;
    let ext = dot > 0 ? trimmed.slice(dot) : "";
    base = base
      .replace(/\s+/g, "-")
      .replace(/[^\p{L}\p{N}._-]+/gu, "-")
      .replace(/-+/g, "-")
      .replace(/^[-.]+|[-.]+$/g, "");
    ext = ext.replace(/[^\p{L}\p{N}.]+/gu, "").replace(/\.+/g, ".");
    if (!base) base = "installer-" + Date.now().toString(36);
    return base.slice(0, 80) + ext.slice(0, 16);
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunk = 0x8000; // 32 KB 一段，避免 apply 参数过多
    let binary = "";
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  // 用 ArrayBuffer 分块转 Base64：比 readAsDataURL 省一份内存，90 MB 级别的包更稳
  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          resolve(arrayBufferToBase64(reader.result));
        } catch (e) {
          reject(new Error("读取文件失败"));
        }
      };
      reader.onerror = () => reject(new Error("读取文件失败"));
      reader.readAsArrayBuffer(file);
    });
  }

  /* ============================================================
     GitHub API
     ============================================================ */
  async function ghApi(path, options) {
    const opts = options || {};
    const res = await fetch("https://api.github.com" + path, {
      method: opts.method || "GET",
      headers: Object.assign(
        {
          Authorization: "Bearer " + state.token,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28"
        },
        opts.headers || {}
      ),
      body: opts.body
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch (e) {
      data = null;
    }
    if (!res.ok) {
      const err = new Error((data && data.message) || "HTTP " + res.status);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function describeError(err) {
    const status = err && err.status;
    const raw = err && err.message && !/^HTTP \d+$/.test(err.message) ? err.message : "";
    const withRaw = (text) => (raw ? text + "（GitHub 返回：" + raw + "）" : text);
    if (status === 401) return "令牌无效或已过期，请重新生成并填写。";
    if (status === 403) return withRaw("权限不足或触发限流：请确认令牌对该仓库的 Contents 权限为 Read and write");
    if (status === 404) return "仓库不存在，或令牌没有被授权访问该仓库。";
    if (status === 413) {
      return `请求体过大：文件超过 GitHub 单文件上限，无法直接放进仓库，请改用外部下载链接。`;
    }
    if (status === 422) {
      return withRaw(`请求被拒绝：可能是文件超过 ${MAX_FILE_LABEL}（Base64 后撑破请求体），或文件名冲突。大包请用 tools/publish-release.ps1 发 Releases`);
    }
    if (status === 409) return "软件清单或仓库刚被更新过，请刷新页面后重试。";
    if (raw) return raw;
    return "操作失败，请检查网络后重试。";
  }

  function putFileWithProgress(path, base64, message, sha, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", `https://api.github.com/repos/${state.owner}/${state.repo}/contents/${encodePath(path)}`);
      xhr.setRequestHeader("Authorization", "Bearer " + state.token);
      xhr.setRequestHeader("Accept", "application/vnd.github+json");
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.setRequestHeader("X-GitHub-Api-Version", "2022-11-28");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
      };
      xhr.onload = () => {
        let data = null;
        try {
          data = JSON.parse(xhr.responseText);
        } catch (e) {
          data = null;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          const err = new Error((data && data.message) || "HTTP " + xhr.status);
          err.status = xhr.status;
          reject(err);
        }
      };
      xhr.onerror = () => reject(new Error("网络异常，上传中断"));
      const body = { message: message, content: base64 };
      if (sha) body.sha = sha;
      xhr.send(JSON.stringify(body));
    });
  }

  function postJsonWithProgress(path, payload, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "https://api.github.com" + path);
      xhr.setRequestHeader("Authorization", "Bearer " + state.token);
      xhr.setRequestHeader("Accept", "application/vnd.github+json");
      xhr.setRequestHeader("Content-Type", "application/json");
      xhr.setRequestHeader("X-GitHub-Api-Version", "2022-11-28");
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
      };
      xhr.onload = () => {
        let data = null;
        try {
          data = JSON.parse(xhr.responseText);
        } catch (e) {
          data = null;
        }
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          const err = new Error((data && data.message) || "HTTP " + xhr.status);
          err.status = xhr.status;
          reject(err);
        }
      };
      xhr.onerror = () => reject(new Error("网络异常，上传中断"));
      xhr.send(JSON.stringify(payload));
    });
  }

  async function getDefaultBranch() {
    const repo = await ghApi(`/repos/${state.owner}/${state.repo}`);
    return (repo && repo.default_branch) || "main";
  }

  async function getHeadCommit() {
    if (!state.branch) state.branch = await getDefaultBranch();
    const ref = await ghApi(`/repos/${state.owner}/${state.repo}/git/ref/heads/${encodePath(state.branch)}`);
    const commit = await ghApi(`/repos/${state.owner}/${state.repo}/git/commits/${ref.object.sha}`);
    return { sha: ref.object.sha, tree: commit.tree.sha };
  }

  /* 走 Git Data API：blob → tree → commit → 推进分支引用。
     Contents API 对大文件会直接 422，这条通道是 GitHub 为大文件准备的正规路径。 */
  async function putBigFileWithProgress(path, base64, message, onProgress) {
    const blob = await postJsonWithProgress(
      `/repos/${state.owner}/${state.repo}/git/blobs`,
      { content: base64, encoding: "base64" },
      onProgress
    );

    for (let attempt = 0; attempt < 2; attempt++) {
      const head = await getHeadCommit();
      const tree = await ghApi(`/repos/${state.owner}/${state.repo}/git/trees`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          base_tree: head.tree,
          tree: [{ path: path, mode: "100644", type: "blob", sha: blob.sha }]
        })
      });
      const commit = await ghApi(`/repos/${state.owner}/${state.repo}/git/commits`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message, tree: tree.sha, parents: [head.sha] })
      });
      try {
        await ghApi(`/repos/${state.owner}/${state.repo}/git/refs/heads/${encodePath(state.branch)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sha: commit.sha, force: false })
        });
        return commit;
      } catch (err) {
        // 分支刚被别人推进过：重新拉最新提交，再提交一次
        if (attempt === 0 && (err.status === 422 || err.status === 409)) continue;
        throw err;
      }
    }
  }

  async function loadManifest() {
    try {
      const data = await ghApi(`/repos/${state.owner}/${state.repo}/contents/software.json`);
      state.manifestSha = data.sha;
      const parsed = JSON.parse(base64ToUtf8(data.content));
      state.items = Array.isArray(parsed.items) ? parsed.items : [];
    } catch (err) {
      if (err.status === 404) {
        state.manifestSha = null;
        state.items = [];
      } else {
        throw err;
      }
    }
  }

  async function saveManifest(items) {
    const payload = {
      updatedAt: new Date().toISOString(),
      items: items
    };
    const body = {
      message: "chore: 更新软件清单",
      content: utf8ToBase64(JSON.stringify(payload, null, 2))
    };
    if (state.manifestSha) body.sha = state.manifestSha;
    const res = await ghApi(`/repos/${state.owner}/${state.repo}/contents/software.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    state.manifestSha = res.content.sha;
    state.items = items;
  }

  /* ============================================================
     登录门禁（前端校验，只挡普通访客；上传权限仍由 GitHub 令牌把守）
     ============================================================ */
  async function sha256Hex(text) {
    if (!window.crypto || !crypto.subtle) {
      throw new Error("当前环境不支持本地密码校验，请用 https 或 localhost 打开后台。");
    }
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  function currentAdminUser() {
    return (CFG.admin && CFG.admin.user) || "monzei";
  }

  function currentPassHash() {
    return localStorage.getItem(LS_PASS) || (CFG.admin && CFG.admin.passHash) || "";
  }

  function setLockStatus(text, cls) {
    const el = $("#lockStatus");
    if (!el) return;
    el.textContent = text || "";
    el.className = "connect-status" + (cls ? " " + cls : "");
  }

  function showLockView() {
    $("#lockView").hidden = false;
    $("#connectView").hidden = true;
    $("#workspaceView").hidden = true;
    const passPanel = $("#passPanel");
    if (passPanel) passPanel.hidden = true;
  }

  function enterConnect() {
    $("#lockView").hidden = true;
    $("#connectView").hidden = false;
    $("#workspaceView").hidden = true;
    const passPanel = $("#passPanel");
    if (passPanel) passPanel.hidden = false;
    const savedToken = localStorage.getItem(LS_TOKEN);
    if (savedToken && !state.token) {
      $("#tokenInput").value = savedToken;
      connect(true);
    }
  }

  async function unlock() {
    const user = ($("#lockUser").value || "").trim();
    const pass = $("#lockPass").value || "";
    if (!pass) return setLockStatus("请输入密码。", "err");
    if (user !== currentAdminUser()) return setLockStatus("账号或密码不正确。", "err");
    let hash;
    try {
      hash = await sha256Hex(pass);
    } catch (err) {
      return setLockStatus(err.message, "err");
    }
    if (hash !== currentPassHash()) return setLockStatus("账号或密码不正确。", "err");
    sessionStorage.setItem(SS_AUTH, "1");
    $("#lockPass").value = "";
    setLockStatus("", "");
    enterConnect();
  }

  async function handleChangePass(e) {
    e.preventDefault();
    const st = $("#passStatus");
    const set = (text, cls) => {
      st.textContent = text || "";
      st.className = "connect-status" + (cls ? " " + cls : "");
    };
    const oldPass = $("#oldPass").value || "";
    const newPass = $("#newPass").value || "";
    if (!oldPass || !newPass) return set("请填写当前密码和新密码。", "err");
    if (newPass.length < 6) return set("新密码至少 6 位。", "err");

    let oldHash, newHash;
    try {
      oldHash = await sha256Hex(oldPass);
      newHash = await sha256Hex(newPass);
    } catch (err) {
      return set(err.message, "err");
    }
    if (oldHash !== currentPassHash()) return set("当前密码不正确。", "err");

    // 先在本浏览器生效（覆盖 config 中的哈希）
    localStorage.setItem(LS_PASS, newHash);
    $("#oldPass").value = "";
    $("#newPass").value = "";

    if (!state.token || !state.owner || !state.repo) {
      set("新密码已在本浏览器生效；连接 GitHub 仓库后再修改可同步到全站。", "ok");
      toast("管理密码已更新（仅本浏览器）", "success");
      return;
    }

    try {
      set("本浏览器已生效，正在同步到 GitHub 仓库…", "");
      const filePath = "js/config.js";
      const apiPath = `/repos/${state.owner}/${state.repo}/contents/${filePath}`;
      const meta = await ghApi(apiPath);
      const text = base64ToUtf8(meta.content);
      const re = /passHash:\s*"[0-9a-fA-F]{64}"/;
      if (!re.test(text)) throw new Error("仓库中的 js/config.js 未找到 passHash 字段");
      const updated = text.replace(re, 'passHash: "' + newHash + '"');
      await ghApi(apiPath, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: "chore: 修改管理后台登录密码",
          content: utf8ToBase64(updated),
          sha: meta.sha
        })
      });
      set("新密码已保存并同步到仓库，约 1 分钟后对所有设备生效。", "ok");
      toast("管理密码已更新并同步到仓库", "success");
    } catch (err) {
      set("已在本浏览器生效，但同步仓库失败：" + describeError(err) + "（可稍后重试）", "warn");
      toast("密码已在本浏览器生效，仓库同步失败", "error");
    }
  }

  /* ============================================================
     连接流程
     ============================================================ */
  function setConnectStatus(text, cls) {
    const el = $("#connectStatus");
    if (!el) return;
    el.textContent = text || "";
    el.className = "connect-status" + (cls ? " " + cls : "");
  }

  function setConnectBusy(busy) {
    const btn = $("#connectBtn");
    if (!btn) return;
    btn.disabled = busy;
    btn.textContent = busy ? "正在连接…" : "验证并连接";
  }

  async function connect(silent) {
    const token = ($("#tokenInput").value || "")
      .replace(/[\s\u200B-\u200D\uFEFF]/g, "")
      .replace(/^Bearer/i, "");
    const owner = ($("#ownerInput").value || "").trim();
    const repo = ($("#repoInput").value || "").trim();

    if (!token) return setConnectStatus("请填写 GitHub 令牌。", "err");
    if (!/^(github_pat_|ghp_|gho_|ghu_|ghs_|ghr_)/.test(token)) {
      return setConnectStatus("令牌格式不对：应以 github_pat_（Fine-grained）或 ghp_（Classic）开头，请重新完整复制。", "err");
    }
    if (!owner || !repo) return setConnectStatus("请填写仓库所有者和仓库名称。", "err");

    setConnectBusy(true);
    if (!silent) setConnectStatus("正在验证令牌与仓库权限…", "");

    // ghApi 从 state.token 读取令牌，必须在验证前先赋值
    const prevToken = state.token;
    state.token = token;

    try {
      const user = await ghApi("/user");
      const repoInfo = await ghApi(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`);

      if (repoInfo.permissions && repoInfo.permissions.push === false) {
        throw Object.assign(new Error("no-push"), { custom: "当前令牌对该仓库没有写入权限，请确认 Contents 权限为 Read and write。" });
      }

      state.owner = owner;
      state.repo = repo;
      state.branch = "";
      state.login = user.login || owner;
      state.avatar = user.avatar_url || "";

      const remember = $("#rememberToken").checked;
      if (remember) {
        localStorage.setItem(LS_TOKEN, token);
      } else {
        localStorage.removeItem(LS_TOKEN);
      }
      localStorage.setItem(LS_OWNER, owner);
      localStorage.setItem(LS_REPO, repo);

      await loadManifest();

      setConnectStatus("", "");
      enterWorkspace();
      if (!silent) toast("已连接仓库 " + owner + "/" + repo, "success");
    } catch (err) {
      state.token = prevToken;
      const msg = err && err.custom ? err.custom : describeError(err);
      setConnectStatus(msg, "err");
      if (silent) {
        localStorage.removeItem(LS_TOKEN);
      }
    } finally {
      setConnectBusy(false);
    }
  }

  function enterWorkspace() {
    $("#connectView").hidden = true;
    $("#workspaceView").hidden = false;

    const avatar = $("#connAvatar");
    if (avatar) avatar.src = state.avatar || CFG.avatar || "";
    const login = $("#connLogin");
    if (login) login.textContent = state.login || state.owner;
    const repo = $("#connRepo");
    if (repo) repo.textContent = state.owner + "/" + state.repo;
    updateReleaseLink(state.owner, state.repo);

    const viewBtn = $("#viewSiteBtn");
    if (viewBtn) {
      const isPages = /\.github\.io$/i.test(location.hostname);
      viewBtn.href = isPages ? location.origin + "/" : "index.html";
    }

    renderList();
  }

  function disconnect() {
    state.token = "";
    state.login = "";
    state.avatar = "";
    state.items = [];
    state.manifestSha = null;
    state.branch = "";
    state.file = null;
    localStorage.removeItem(LS_TOKEN);
    $("#tokenInput").value = "";
    $("#workspaceView").hidden = true;
    $("#connectView").hidden = false;
    setConnectStatus("已断开连接。", "");
    toast("已断开连接");
  }

  /* ============================================================
     平台选择 / 文件选择
     ============================================================ */
  function renderPlatformPicks() {
    const wrap = $("#platformPicks");
    if (!wrap) return;
    wrap.innerHTML = PLATFORM_OPTIONS.map(
      (p, i) =>
        `<button type="button" class="pick${i === 0 ? " on" : ""}" data-platform="${escapeHtml(p)}">${escapeHtml(p)}</button>`
    ).join("");
    wrap.addEventListener("click", (e) => {
      const btn = e.target.closest(".pick");
      if (btn) btn.classList.toggle("on");
    });
  }

  function setFile(file) {
    const hint = $("#fileHint");
    const dz = $("#dropzone");
    const dzTitle = $("#dzTitle");

    if (!file) {
      state.file = null;
      dz.classList.remove("has-file");
      dzTitle.textContent = "点击选择或拖拽安装包到此处";
      hint.textContent = "";
      hint.className = "hint";
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      state.file = null;
      $("#swFile").value = "";
      dz.classList.remove("has-file");
      dzTitle.textContent = "点击选择或拖拽安装包到此处";
      hint.textContent = `「${file.name}」大小为 ${formatSize(file.size)}，超过 ${MAX_FILE_LABEL} 上限（浏览器上传要先转 Base64，GitHub 单个请求体约 100 MB 就到顶）。请用 tools/publish-release.ps1 发到 Releases，再把直链填到下方外部下载链接。`;
      hint.className = "hint err";
      toast(`安装包超过 ${MAX_FILE_LABEL}，请改用 Releases + 外部下载链接`, "error");
      return;
    }

    state.file = file;
    dz.classList.add("has-file");
    dzTitle.textContent = "已选择：" + file.name;
    if (file.size > WARN_FILE_SIZE) {
      hint.textContent = `文件较大（${formatSize(file.size)}），上传可能需要一些时间，请保持页面打开。`;
      hint.className = "hint warn";
    } else {
      hint.textContent = `大小 ${formatSize(file.size)}，点击可重新选择文件。`;
      hint.className = "hint ok";
    }
  }

  function bindDropzone() {
    const dz = $("#dropzone");
    const input = $("#swFile");
    if (!dz || !input) return;

    dz.addEventListener("click", () => input.click());
    dz.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        input.click();
      }
    });
    input.addEventListener("change", () => {
      if (input.files && input.files[0]) setFile(input.files[0]);
    });

    ["dragenter", "dragover"].forEach((evt) => {
      dz.addEventListener(evt, (e) => {
        e.preventDefault();
        dz.classList.add("dragover");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      dz.addEventListener(evt, (e) => {
        e.preventDefault();
        dz.classList.remove("dragover");
      });
    });
    dz.addEventListener("drop", (e) => {
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files[0]) setFile(files[0]);
    });
  }

  /* ============================================================
     进度条
     ============================================================ */
  function setProgress(percent, text) {
    const wrap = $("#progressWrap");
    const fill = $("#progressFill");
    const label = $("#progressText");
    if (!wrap || !fill || !label) return;
    wrap.hidden = false;
    fill.style.width = Math.max(0, Math.min(100, percent)) + "%";
    if (text) label.textContent = text;
  }

  function hideProgress() {
    const wrap = $("#progressWrap");
    if (wrap) wrap.hidden = true;
  }

  function setBusy(busy) {
    state.busy = busy;
    const btn = $("#uploadBtn");
    if (btn) {
      btn.disabled = busy;
      btn.textContent = busy ? "正在发布…" : "上传并发布";
    }
    const delBtns = $$(".item-del");
    delBtns.forEach((b) => (b.disabled = busy));
  }

  /* ============================================================
     上传并发布
     ============================================================ */
  async function handleUpload(e) {
    e.preventDefault();
    if (state.busy) return;

    const name = ($("#swName").value || "").trim();
    const version = ($("#swVersion").value || "").trim() || "v1.0.0";
    const desc = ($("#swDesc").value || "").trim();
    const icon = ($("#swIcon").value || "").trim() || "🚀";
    const tags = ($("#swTags").value || "")
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    const platforms = $$(".pick.on").map((el) => el.dataset.platform);
    const external = ($("#swExternal").value || "").trim();
    const file = state.file;

    if (!name) return toast("请填写软件名称", "error");
    if (!desc) return toast("请填写一句话简介", "error");
    if (!platforms.length) return toast("请至少选择一个支持平台", "error");
    if (!file && !external) return toast("请选择安装包文件，或填写外部下载链接", "error");
    if (external && !/^https?:\/\/\S+$/i.test(external)) {
      return toast("外部下载链接需以 http:// 或 https:// 开头", "error");
    }

    setBusy(true);
    try {
      const item = {
        id: "sw-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name: name,
        version: version,
        description: desc,
        platforms: platforms,
        tags: tags,
        icon: icon,
        size: "外部链接",
        fileName: "",
        downloadUrl: "",
        externalUrl: external,
        createdAt: new Date().toISOString(),
        updatedAt: todayStr(),
        demo: false
      };

      if (file) {
        if (file.size > MAX_FILE_SIZE) {
          throw new Error(`安装包 ${formatSize(file.size)} 超过 ${MAX_FILE_LABEL} 上限，请用 tools/publish-release.ps1 发到 Releases 后填外部下载链接`);
        }

        setProgress(4, "读取安装包文件…");
        const base64 = await fileToBase64(file);

        const storedName = sanitizeFileName(file.name);
        const path = "downloads/" + storedName;
        const commitMessage = `feat: 上传安装包 ${name} ${version}`;
        const reportProgress = (ratio) => {
          const pct = 8 + ratio * 74;
          setProgress(pct, `上传安装包中… ${Math.round(pct)}%`);
        };

        if (file.size > BIG_FILE_THRESHOLD) {
          // 大文件走 Git Data API（blob → tree → commit → ref）
          setProgress(8, `上传安装包（${formatSize(file.size)}），请保持页面打开…`);
          await putBigFileWithProgress(path, base64, commitMessage, reportProgress);
        } else {
          setProgress(8, "检查仓库中是否已有同名文件…");
          let sha = null;
          try {
            const existing = await ghApi(`/repos/${state.owner}/${state.repo}/contents/${encodePath(path)}`);
            if (existing && existing.sha) sha = existing.sha;
          } catch (err) {
            if (err.status !== 404) throw err;
          }

          await putFileWithProgress(path, base64, commitMessage, sha, reportProgress);
        }

        item.fileName = file.name;
        item.size = formatSize(file.size);
        item.downloadUrl = path;
        item.externalUrl = "";
      }

      setProgress(88, "更新软件清单…");
      const nextItems = [item].concat(state.items);
      await saveManifest(nextItems);

      setProgress(100, "发布完成，公网页面将在片刻后更新 ✓");
      toast(`「${name}」已发布成功`, "success");

      // 重置表单
      $("#uploadForm").reset();
      $("#swVersion").value = "v1.0.0";
      $("#swIcon").value = "🚀";
      setFile(null);
      $$(".pick").forEach((el, i) => el.classList.toggle("on", i === 0));
      renderList();

      setTimeout(hideProgress, 1800);
    } catch (err) {
      hideProgress();
      toast("发布失败：" + describeError(err), "error");
    } finally {
      setBusy(false);
    }
  }

  /* ============================================================
     已发布列表 / 删除
     ============================================================ */
  function renderList() {
    const list = $("#adminList");
    const count = $("#adminCount");
    if (!list) return;
    if (count) count.textContent = String(state.items.length);

    if (!state.items.length) {
      list.innerHTML = '<div class="list-empty">还没有发布任何软件。<br>在左侧填写信息并上传安装包，即可发布到公网页面。</div>';
      return;
    }

    list.innerHTML = state.items
      .map((item) => {
        const platforms = (item.platforms || []).join(" / ");
        const source = item.demo ? "示例条目" : item.downloadUrl ? "仓库文件" : item.externalUrl ? "外部链接" : "未设置";
        return `
          <div class="admin-item">
            <div class="admin-item-icon">${escapeHtml(item.icon || "🚀")}</div>
            <div class="admin-item-main">
              <div class="admin-item-name">
                <span>${escapeHtml(item.name || "未命名")}</span>
                ${item.version ? `<span class="chip chip-version">${escapeHtml(item.version)}</span>` : ""}
                ${item.demo ? '<span class="chip chip-demo">示例</span>' : ""}
              </div>
              <div class="admin-item-meta">${escapeHtml(platforms || "—")} · ${escapeHtml(item.size || "—")} · ${escapeHtml(source)} · ${escapeHtml(String(item.updatedAt || "").slice(0, 10))}</div>
            </div>
            <button class="item-del" type="button" data-id="${escapeHtml(item.id)}">删除</button>
          </div>
        `;
      })
      .join("");
  }

  async function handleDelete(item) {
    if (state.busy) return;
    if (!window.confirm(`确定删除「${item.name}」吗？\n删除后公网页面将不再显示该软件。`)) return;

    setBusy(true);
    try {
      const nextItems = state.items.filter((it) => it.id !== item.id);
      await saveManifest(nextItems);
      renderList();
      toast(`已删除「${item.name}」`, "success");

      // 尽力清理仓库中的安装包文件
      if (item.downloadUrl && item.downloadUrl.indexOf("downloads/") === 0) {
        try {
          const apiPath = `/repos/${state.owner}/${state.repo}/contents/${encodePath(item.downloadUrl)}`;
          const meta = await ghApi(apiPath);
          if (meta && meta.sha) {
            await ghApi(apiPath, {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ message: `chore: 删除安装包 ${item.name}`, sha: meta.sha })
            });
          }
        } catch (e) {
          // 文件清理失败不影响页面展示
        }
      }
    } catch (err) {
      toast("删除失败：" + describeError(err), "error");
    } finally {
      setBusy(false);
    }
  }

  /* ============================================================
     初始化
     ============================================================ */
  function detectRepo() {
    const host = location.hostname || "";
    if (/\.github\.io$/i.test(host)) {
      return { owner: host.replace(/\.github\.io$/i, ""), repo: host };
    }
    return { owner: CFG.owner || "", repo: CFG.repo || "" };
  }

  function updateReleaseLink(owner, repo) {
    const link = $("#releaseNewLink");
    if (!link || !owner || !repo) return;
    link.href = `https://github.com/${owner}/${repo}/releases/new`;
  }

  function applyBrand() {
    const el = $("#brandName");
    if (!el) return;
    const brand = CFG.brand || "monzei";
    if (brand.includes(".")) {
      const [h, t] = brand.split(".");
      el.innerHTML = escapeHtml(h) + '<span class="brand-dot">.</span>' + escapeHtml(t);
    } else {
      el.textContent = brand;
    }
  }

  function init() {
    applyBrand();
    renderPlatformPicks();
    bindDropzone();

    const detected = detectRepo();
    const owner = localStorage.getItem(LS_OWNER) || detected.owner;
    const repo = localStorage.getItem(LS_REPO) || detected.repo;
    $("#ownerInput").value = owner;
    $("#repoInput").value = repo;

    const guideRepo = $("#guideRepo");
    if (guideRepo) guideRepo.textContent = owner + "/" + repo;
    updateReleaseLink(owner, repo);

    // 登录门禁：本会话已解锁则直接进入连接页，否则显示锁屏
    const lockUser = $("#lockUser");
    if (lockUser) lockUser.value = currentAdminUser();
    $("#lockBtn").addEventListener("click", unlock);
    ["#lockUser", "#lockPass"].forEach((sel) => {
      const el = $(sel);
      if (el) {
        el.addEventListener("keydown", (e) => {
          if (e.key === "Enter") unlock();
        });
      }
    });
    if (sessionStorage.getItem(SS_AUTH) === "1") {
      enterConnect();
    } else {
      showLockView();
    }

    $("#passForm").addEventListener("submit", handleChangePass);

    $("#connectBtn").addEventListener("click", () => connect(false));
    $("#disconnectBtn").addEventListener("click", disconnect);
    $("#uploadForm").addEventListener("submit", handleUpload);

    $("#adminList").addEventListener("click", (e) => {
      const btn = e.target.closest(".item-del");
      if (!btn) return;
      const item = state.items.find((it) => it.id === btn.dataset.id);
      if (item) handleDelete(item);
    });

    $("#tokenInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter") connect(false);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
