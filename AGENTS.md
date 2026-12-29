# 项目军规 · DF.LAB 个人软件作品集

本文件是本项目所有协作者（含 AI 助手）必须遵守的硬性规则。违反任一条即视为任务失败。

## 一、未经用户明确同意，严禁推送 GitHub

1. **禁止**执行 `git push`、通过 GitHub API 创建/更新 commit、tree、ref，或任何会改动远端仓库 `dong-feng110/dong-feng110.github.io` 的操作，除非用户在当前对话中明确说出同意推送。
2. **禁止**把"用户之前同意过推送"当成长期授权；每次推送前都要重新确认。
3. 推送前必须向用户说明：本次改动内容、涉及文件、将影响公网地址（https://dong-feng110.github.io/ 与 /admin.html），得到明确同意后才可推送。
4. 本地 `git add` / `git commit` 可以执行，但必须在回复中如实说明"仅本地提交，未推送"，不得含糊其辞。
5. 推送前必须完成本地验收：本地预览页面无控制台报错、无 404、桌面与窄屏均无横向溢出；未验收不得推送。
6. 用户说"先本地预览没问题再更新公网"时，必须先在本地预览并等待用户确认后再推送。
7. 本机 `github.com:443` 可能不可达；即使改用 GitHub API 推送，同样必须遵守以上全部规则。

## 二、严禁忘记用户指令

1. 每次开工前，先复述/核对用户本次需求与既有约束；有歧义先问，不猜测。
2. 多步骤任务必须用待办清单逐条跟踪，完成一项更新一项，不得遗漏。
3. 用户给出的风格、范围、验收标准是硬约束（当前：游戏像素风），不得擅自改成别的方向。
4. 用户明确否定过的方案不得再提、再用（如第一轮深空霓虹风）。
5. 只做被要求的事，不顺手加无关功能、重构或改文案。
6. 交付时逐条对照用户要求汇报完成情况；未完成或被阻塞的要明说，不粉饰。

## 三、安全与数据红线

1. 禁止打印、回显、提交任何 GitHub 令牌（PAT）；`git credential fill` 取到的密码不得出现在输出或文件中。
2. 后台令牌只存用户浏览器 localStorage，不得写入仓库或日志。
3. 不得访问 `magic-portfolio.com`（会重定向到垃圾/成人站点）。
4. 不删除用户未要求删除的文件；`.trae-html-share-packages/`、`*.zip` 等环境产物不要提交进仓库。

## 四、项目约定（改动时必须遵守）

- 纯静态站点，无构建工具：`index.html`、`admin.html`、`css/`、`js/`、`fonts/`、`software.json`、`.nojekyll`。
- 站点署名为用户网名 `monzei`（只是网名，不是品牌，不要把它当品牌宣传）；公开页面面向访客：不出现上传按钮/管理后台入口（仅页脚保留「管理后台」链接），示例数据已移除，作品清单只展示 `software.json` 中的真实条目，空清单显示 COMING SOON。
- **内容口径（不得宣传「全部免费」）**：作品是混合商业模式——有的软件为付费软件，内置 3 天试用、试用后需在软件内输入激活码解锁；有的处于冷启动阶段暂时免费（如智能体应用），后续可能推出订阅会员。文案只描述「收录作品/持续更新」，具体收费以软件内说明为准（FAQ 已说明）。
- 视觉系统（马里奥配色）：蓝天 `#5c94fc`/`#3b74e8` + 奶油像素对话框 `#fcf8e8` + 4px 墨色描边 `#1a1024` + 硬偏移阴影；红 `#e52521`、金币黄 `#fbd000`、水管绿 `#43b047`、背带裤蓝 `#2a5bd7`、砖块棕 `#c84c0c`；字体 Press Start 2P（英文/数字）+ Fusion Pixel 12px（中文，自托管于 `fonts/`）。
- 像素精灵定义在 `js/sprites.js`，字符网格每行宽度必须一致。
- `css/style.css` 中的 `[hidden] { display: none !important; }` 必须保留。
- 后台 `js/admin.js` 依赖的 ID/class 不得改动；上传走 GitHub Contents API（`api.github.com` 支持 CORS），安装包存 `downloads/`，清单为 `software.json`。
- 公开页面（index.html）不得出现任何 GitHub 链接（导航/页脚/FAQ 均已移除），访客联系方式只有邮箱 `gfy2801220746@163.com`。
- 管理后台有账号密码门禁（`#lockView`）：默认账号 `monzei`、初始密码 `monzei-admin`，哈希存 `js/config.js` 的 `admin.passHash`（SHA-256）；登录状态存 sessionStorage `df_admin_auth`，改密码会写 localStorage `df_admin_pass_hash` 并在已连接仓库时同步写回仓库 `js/config.js`。前端门禁只挡普通访客，真正上传权限仍由 GitHub PAT 把守。
- 署名、简介、技能集中在 `js/config.js`。
- 单文件上传上限 60 MB。原因：浏览器上传必须把文件转成 Base64 塞进 JSON，体积涨约 1/3，而 GitHub 对单个请求体/单文件的上限约 100 MB（100 MiB）；实测 78.5 MB 的包 Base64 后约 104.7 MB，`POST /git/blobs` 直接 422。60 MB 的包请求体约 80 MB，留足余量。大于 8 MB 的文件走 Git Data API（blob → tree → commit → ref），小文件仍走 Contents API。超过 60 MB 的安装包不进仓库，用 `tools/publish-release.ps1` 发 GitHub Releases（curl 二进制流上传，不经过 Base64，单文件 2 GB、不限下载流量），再把 `.../releases/download/...` 直链填进条目的 externalUrl。

## 五、确认话术

- 需要推送时，先问："本次改动为 ……，是否同意推送到 GitHub 更新公网？"
- 只有用户明确回复同意（如"同意推送""可以推"）后才执行推送；沉默、未回复、话题转移均视为未同意。
