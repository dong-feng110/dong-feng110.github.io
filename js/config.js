/* 站点全局配置：改这里即可更换品牌、作者信息与仓库地址 */
window.SITE_CONFIG = {
  brand: "DF.LAB",
  author: "Dong Feng",
  githubUser: "dong-feng110",
  // GitHub Pages 仓库：<用户名>.github.io 会自动获得 https://<用户名>.github.io/ 公网地址
  owner: "dong-feng110",
  repo: "dong-feng110.github.io",
  avatar: "https://avatars.githubusercontent.com/u/173468871?v=4",
  headline: "独立开发者的软件作品集",
  tagline: "把想法写成代码，把代码打包成软件。这里是我制作的全部作品，免费下载，持续更新。",
  bio: "独立开发者，喜欢把日常里的小麻烦做成趁手的小工具。作品覆盖桌面效率、系统工具与移动端应用，全部在这里免费发布。",
  skills: ["桌面应用", "效率工具", "系统工具", "移动端", "Web 应用"],
  since: "2024",
  // 本地以 file:// 打开或清单读取失败时使用的兜底示例数据
  sampleSoftware: [
    {
      id: "demo-1",
      name: "星轨桌面整理",
      version: "v1.3.0",
      description: "一键把杂乱的桌面文件按类型自动归类，支持定时整理与一键撤销。",
      platforms: ["Windows"],
      tags: ["桌面工具", "效率"],
      icon: "🗂️",
      size: "12.6 MB",
      downloadUrl: "",
      externalUrl: "",
      updatedAt: "2026-12-20",
      demo: true
    },
    {
      id: "demo-2",
      name: "墨迹 MarkDrop",
      version: "v2.1.4",
      description: "轻量级 Markdown 编辑器，所见即所得，支持导出 PDF 与一键图床。",
      platforms: ["Windows", "macOS"],
      tags: ["编辑器", "写作"],
      icon: "✍️",
      size: "24.8 MB",
      downloadUrl: "",
      externalUrl: "",
      updatedAt: "2026-12-12",
      demo: true
    },
    {
      id: "demo-3",
      name: "Pulse 系统监视器",
      version: "v0.9.2",
      description: "常驻托盘的实时监控悬浮窗，CPU、内存、网络速率一目了然。",
      platforms: ["Windows", "Android"],
      tags: ["监控", "系统"],
      icon: "📈",
      size: "8.3 MB",
      downloadUrl: "",
      externalUrl: "",
      updatedAt: "2026-11-30",
      demo: true
    }
  ]
};
