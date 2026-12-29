/* 站点全局配置：改这里即可更换署名（monzei 是用户网名，不是品牌）、个人信息与仓库地址 */
window.SITE_CONFIG = {
  brand: "monzei",
  author: "monzei",
  githubUser: "dong-feng110",
  email: "gfy2801220746@163.com",
  // GitHub Pages 仓库：<用户名>.github.io 会自动获得 https://<用户名>.github.io/ 公网地址
  owner: "dong-feng110",
  repo: "dong-feng110.github.io",
  avatar: "img/avatar.png",
  headline: "独立开发者的软件作品集",
  tagline: "把想法写成代码，把代码做成软件与智能体。这里收录我制作的作品，持续更新。",
  bio: "嗨，我是 monzei，一名独立开发者。喜欢把日常里的小麻烦做成趁手的小工具，也会折腾智能体应用，作品都收录在这里。",
  skills: ["桌面应用", "效率工具", "系统工具", "移动端", "Web 应用"],
  since: "2024",
  // 管理后台登录门禁（前端校验，只挡普通访客；真正的上传权限由 GitHub 令牌把守）
  // 初始账号 monzei，初始密码 monzei-admin；登录后可在后台「修改管理密码」里更改
  admin: {
    user: "monzei",
    passHash: "109aec33d39714aaeda202894bc61e4f5f6a1f6238ecc2d8d9d4f4dd8c1dfded"
  }
};
