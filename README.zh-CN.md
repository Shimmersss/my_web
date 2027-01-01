<div align="center">

# 闪闪小站 · Shimmer Desk

**在海边的小站里读文献、做演示、画图，也给自己留一趟看海的时间。**

[English](README.md) · **简体中文**

[![License: MIT](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Assets: CC BY-NC-SA 4.0](https://img.shields.io/badge/assets-CC%20BY--NC--SA%204.0-lightgrey.svg)](LICENSE-ASSETS.md)
![Vue 3](https://img.shields.io/badge/Vue-3.5-42b883?logo=vuedotjs&logoColor=white)
![Spring Boot 3](https://img.shields.io/badge/Spring%20Boot-3.2-6db33f?logo=springboot&logoColor=white)
![Java 17](https://img.shields.io/badge/Java-17-orange?logo=openjdk&logoColor=white)
![Node.js 20.19+](https://img.shields.io/badge/Node.js-20.19%2B-339933?logo=nodedotjs&logoColor=white)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

<img src="docs/images/screenshots/home-station.jpg" alt="闪闪小站首页" width="860">

</div>

> [海边工作台](docs/plans/2026-12-27-shimmer-workbench.md)、[学习与游乐工具](docs/plans/2026-12-27-coastal-study.md)、[月下改版与放映馆](docs/plans/2026-12-27-moon-cinema.md)均可在[本机预览](#本地隔离预览)，新增功能和界面尚未发布到生产。

## 目录

- [简介](#简介)
- [功能一览](#功能一览)
- [界面预览](#界面预览)
- [架构](#架构)
- [技术栈](#技术栈)
- [快速开始](#快速开始)
- [配置](#配置)
- [仓库结构](#仓库结构)
- [测试与检查](#测试与检查)
- [部署](#部署)
- [路线图](#路线图)
- [参与贡献](#参与贡献)
- [许可与致谢](#许可与致谢)

## 简介

打开首页，按 ⌘ K 或 Ctrl K 查找工具，点星标把常用入口固定到前面。读论文时可以先用本地文献夹整理 BibTeX 和 RIS 题录，在摘录页挑出 PDF 里的几段话，再决定是否提交翻译。登录后，「我的任务」可继续查看自己的翻译、演示和生图记录。

点「摘录整理」里的「试读手册」打开四页《海岸观察手册》。选「原页阅读」后可放大到 300%，用鼠标拖选或在手机上长按文字。摘取后，点列表中的页码可回到原页。浏览器支持标记且句子只有一处时，原文会高亮。纯图片页需要先做文字识别。

演示只需要几段材料时，在「PPT 生成」里选好 PDF，点「从 PDF 选段」。逐页摘取后，点「已摘」核对顺序。确认「使用摘录」会把演示资料换成带原页码的文本文件。生成前可以修改选段，或点「改用原件」并确认。再点「改用摘录」就能切回已经挑好的段落。点击生成时才会提交。若保留「当前使用整份 PDF」，生成时会发送整份文档。

登录后，在导航或首页签到榜点击签到。积分到账后，今日牌旁会出现一张盖章的纪念车票。浏览器可以保存带日期、牌名和主题的 PNG，车票不包含账号和积分。当天再次打开仍是同一张牌。

点首页插画里的太阳或月亮，站台会随之入夜或天亮。点「看风景」直接上车，也可以从「专注列车」下方的四幅风景中挑一幅。黄昏时在玻璃上划出萤火，夜里画一条星轨，下雨时擦开雾气。按 ⌘ K 或 Ctrl K 搜「极光」可直达[极光海岸](http://127.0.0.1:4175/focus?window=1&sky=aurora)。轻点画面隐藏计时，重新轻点恢复控制。点「拍明信片」再选「光绘」，用星蓝、琥珀和蔷薇三色在画面上点星或画线。写好寄语就能在浏览器里存成 JPEG，整个过程都在本机完成。声音需要手动开启，系统设置减少动态效果时画面保持静止。

- Vue 3 前端通过本站 `/api/*` 访问业务，Spring Boot 后端负责外部服务、密钥、文件代理、队列与子进程。
- **账号与积分**：邀请码注册、HttpOnly Cookie + CSRF 会话、每日签到、按任务预扣积分，失败时有可重试的退款补偿。
- **低配可用**：按 **2 核 / 4 GB** 服务器设计，长任务走有界队列、单 worker 与磁盘任务文件，并带内存与 Swap 保护。
- **多端访问**：支持 PWA 与深色模式，另有基于 GeckoView 的 Android 客户端。

## 功能一览

想先玩一圈，可以从[海岸集章册](http://127.0.0.1:4175/passport)出发。帮站长猫送出一封信，拼好一幅海景，连起一组星星，解一道棋局，再亲手改造一座岛。集齐五枚纪念章，就能印一张海湾花火明信片。学习时也可以把[导图](http://127.0.0.1:4175/mind-map)变成复习卡或一份讲稿。详见[九个入口的本地体验指南](docs/plans/2026-12-27-coastal-study.md)。

| 模块 | 路由 | 说明 | 状态 |
| --- | --- | --- | --- |
| 个人任务 | `/tasks` | 只汇总当前账号有权查看的个人任务，可筛选、搜索和回到原工具 | 本地预览 |
| 专注列车 | `/focus` | 计时、休息、跨标签同步，以及能画星轨、听雨声和拍明信片的[车窗漫游](http://127.0.0.1:4175/focus?window=1) | 本地预览 |
| 摘录整理 | `/excerpt` | 在浏览器提取 PDF 文字层、选段、合并断行、撤销和复制，附四页试读手册 | 本地预览 |
| 思维导图 | `/mind-map` | 移动节点，导入导出大纲，保存 PNG，用分支生成复习卡或排练稿 | 本地预览 |
| 拾贝复习 | `/recall` | 制作问答或填空卡，用 FSRS 安排复习，可选本机保存和 JSON 备份 | 本地预览 |
| 演讲排练 | `/rehearsal` | PDF 逐页提词、分段计时、选段重练、两轮对比和可选录音回听 | 本地预览 |
| 海风投递 | `/post-game` | 调整角度和力度，投递 12 封信，还有每日加急件 | 本地预览 |
| 风景拼图 | `/puzzle` | 6 幅内置画、4 种难度，可用自己的照片或做好的海岛 | 本地预览 |
| 海边天文台 | `/observatory` | 按时间和地点推演星空，读月相和天体轨迹，完成 8 次连星挑战 | 本地预览 |
| 海湾棋桌 | `/chess` | 同屏双人国际象棋、3 档陪练、棋谱回看和 8 道一步将死 | 本地预览 |
| 口袋海岛 | `/island` | 用 10 种工具造岛、调潮位、换光景，导出岛图或可编辑存档 | 本地预览 |
| 海岸集章册 | `/passport` | 五站集章，摆放印章，换风景、写寄语并保存高清明信片 | 本地预览 |
| 本地文献夹 | `/publications` | 打开 BibTeX / RIS，按 DOI 或完整书目信息去重，选中条目后导出。每个文件最多 1 MB，总共 500 条 | 本地预览 |
| 📚 文献库 | `/publications` | 同步 Zotero 私有文献库，按分组、关键词、类型浏览；PDF / Markdown / 网页快照附件由后端按需代理，支持引用导出 | ✅ 已上线 |
| 🌐 论文翻译 | `/translate` | PDF 由 BabelDOC 输出纯中文 / 双语版，尽量保留版式、图片和公式；无文字层的扫描页先做 Tesseract OCR；参考文献后的附录也会翻译；PNG/JPG 等图片走视觉模型 | ✅ 已上线 |
| 📊 PPT 生成 | `/contact` | 输入提示词或上传资料（PDF/Word/PPT/Excel/Markdown/网页等）。PPTX：Codex 在约 30 套 PPTD 设计系统中排版，再导出为可编辑文件。HTML：13 套 reveal.js 主题，13 类语义布局，四档动效。可智能推荐或指定 3–30 页，可选联网研究与 GPT Image 2 配图，带真实渲染质检和版本化修改 | ✅ 已上线 |
| 🎨 GPT 生图 | `/image-generate` | 文生图与参考图编辑，可选画幅和质量，保留历史记录，下载需鉴权；失败按任务状态退还积分 | ✅ 已上线 |
| 🌙 月下收藏库 | `/moonlit-collection` | 22 张大阿卡纳各有 5 个独立主题。110 款动态牌面支持倾斜、分层、同牌对照和本机选集 | 原功能已上线，改版本地预览 |
| ✨ 月下抽卡 | `/moonlit-draw` | 单抽、五连、十连。先看费用再确认，逐张揭示或整组查看，断线后可核对结果。每日签到仍在站点原入口 | 原功能已上线，改版本地预览 |
| 🔮 月下占卜 | `/tarot-reading` | 选牌阵、洗牌切牌、从牌扇挑选、翻牌与即时解读。后端决定牌序、正逆位和主题，另可用积分申请 AI 解读 | 原功能已上线，改版本地预览 |
| 🎬 放映馆 | `/media` | 私人片库、断点上传、流式播放、分集核对、五个目录聚合搜索和公开影像缓存 | 本地预览 |
| 🐙 GitHub 项目 | `/news` | 展示指定仓库，并按周、按月统计全 GitHub 新项目 Star 榜，附 AI 摘要；README 由后端代理获取 | ✅ 已上线 |
| 💬 留言板 | `/guestbook` | 公开留言，支持单层回复和点赞，并有站内通知；作者可删除自己的内容，root 可统一管理 | ✅ 已上线 |
| 🛠️ 管理后台 | `/admin` | 累计入账和扣费、分区检索、权限与模型设置、任务保留、计费与签到、邀请码、用户和积分流水 | 原功能已上线，分区改版本地预览 |
| 📱 Android | `/download-app` | GeckoView 原生壳，支持文件上传下载、App Link，前台恢复时自动刷新 | ✅ 内测 `0.3.7-internal` |

## 界面预览

### 海岸五站与学习工具

<img src="docs/images/screenshots/coastal-passport.jpg" alt="完成五站后可以选择海湾花火，排列六枚印章并写下寄语" width="860">

| 口袋海岛 | 思维导图 |
| --- | --- |
| ![口袋海岛与造岛工具](docs/images/screenshots/coastal-island.jpg) | ![从海岸观察大纲生成练习](docs/images/screenshots/coastal-mind-map.jpg) |

[查看所有新模块与操作说明](docs/plans/2026-12-27-coastal-study.md) · [11 张插画及生成提示](docs/plans/2026-12-27-coastal-art.md)

### 海边的工作台

<img src="docs/images/screenshots/night-train.jpg" alt="星夜海面上用鼠标画出的心形星轨" width="860">

<img src="docs/images/screenshots/aurora-postcard.jpg" alt="用光绘画出心形和五颗星后，从网页直接保存的极光明信片" width="650">

<img src="docs/images/screenshots/daily-ticket.png" alt="今日牌和带日期、主题、印章的纪念车票" width="600">

工作台、月下和放映馆均为本机浏览器截图，其他工具保留早期版本截图。

### 📚 Zotero 文献库

分组、标签、附件和引用导出集中在一页。附件按需流式下载，浏览器和 JVM 的内存占用都有上限。

<img src="docs/images/screenshots/publications.jpg" alt="Zotero 文献库" width="860">

### 🌐 PDF / 图片翻译

流程分四步：上传、配置、翻译、预览结果。可选页码范围、译文字体和速度模式；长文档按单页分片排队，内存紧张时自动降速。

<img src="docs/images/screenshots/translate.jpg" alt="PDF 翻译配置" width="680">

### 📊 资料转 PPT

可以只给提示词、只给资料，也可以两者都给。本地新版点「选择风格」打开风格库。30 款 PPTX 风格提供配色和版式示意，13 款 HTML 主题各有 5 页实际渲染的样张。提交后按任务的真实成品预览。

<img src="docs/images/screenshots/ppt-generate.jpg" alt="PPT 生成" width="700">

### 🎨 GPT 生图

<img src="docs/images/screenshots/image-generate.jpg" alt="GPT 生图" width="860">

### 🌙 月下收藏库与抽卡

打开「深海幻月」，轻触水面，再按 F 进入沉浸模式。可以逐张翻看，也可以并排比较同一张牌的五款主题。每款有自己的运动轨迹、节奏和构图。选集留在本机，实际获得的张数由后端保存。

<img src="docs/images/screenshots/moon-cinema.jpg" alt="月亮主题「深海幻月」的沉浸模式" width="860">

抽卡前会显示本次所需积分。扣费和抽取在同一事务内完成，重复主题累计张数。确认后网络中断，可以先核对同一次抽取。

<img src="docs/images/screenshots/moon-cinema-draw.jpg" alt="十连结果，首次获得的主题标有初遇" width="860">

### 🔮 月下占卜

水晶球、星盘和牌扇贯穿单张、圣三角与二择一三种牌阵。可以用方向键和回车选牌，或开启减少动态效果。以下画面来自连接隔离后端的本机预览。

<table>
  <tr>
    <td width="50%"><img src="docs/images/screenshots/moon-cinema-fan.jpg" alt="圣三角牌扇选牌"></td>
    <td width="50%"><img src="docs/images/screenshots/moon-cinema-reading.jpg" alt="揭示第一张牌的主题与方位"></td>
  </tr>
</table>

### 🎬 放映馆

先看两部原创短片，再试着建一部私有剧集。批量加入有权保存的文件，按季集号排序，打开分集目录核对缺集和重号。搜索来自番组计划、TVmaze、维基共享资源、NASA 和 Internet Archive，结果保留来源和原页链接。

持久化本机预览中，进入「全网搜索」，选「公开视频」或试试「溪谷瀑布」。点击「在线播放」即可核对片源并试看。选择「缓存到片库」能先看大小和署名，再将可用版本保存为私人分集。多部视频可依次加入队列。暂停后可在 24 小时内继续，完成后只需启动本机服务并登录即可观看。可用范围见[公开影像播放与缓存](docs/plans/2027-01-01-discovery-video.md)。

<img src="docs/images/screenshots/cinema-library.jpg" alt="继续观看已经上传的私有剧集" width="860">

按行在单集简介里写入 `00:00 破晓`、`00:05 金色海岸`，即可跳转或循环某一章。可以导入本地 SRT 或 WebVTT 字幕，搜台词定位。原文件按需分段读取，播放能力取决于浏览器。

拖动进度条可预览时间和章节，松开才跳转。蓝灰色表示已缓冲区间。网络中断时可以等待恢复，长时间卡住可点「重新连接」，同一集会保留字幕和倍速。打开「自动连播」后，当前集缓冲到片尾时可以[预读下一集开头](docs/plans/2027-01-01-screening-playback.md)，每次最多 512 KiB。

<img src="docs/images/screenshots/cinema-player.jpg" alt="章节列表与十秒到十二秒的区间循环" width="860">

详见[体验与技术选型](docs/plans/2026-12-27-moon-cinema.md)、[片库接口](docs/plans/2026-12-27-media-api.md)和[素材制作工具](tools/cinema/README.md)。

### 🐙 GitHub 项目雷达

<img src="docs/images/screenshots/github.jpg" alt="GitHub 项目雷达" width="860">

## 架构

```mermaid
flowchart LR
  subgraph Client["客户端"]
    Web["Vue 3 + Vite<br/>Naive UI · Pinia · PWA"]
    App["Android<br/>GeckoView 壳"]
  end
  Web -- "/api/* · Cookie + CSRF" --> API
  App --> Web
  subgraph Server["Spring Boot 3 · Java 17"]
    API["REST / SSE API<br/>鉴权 · 积分 · 队列"]
    Cache["内存缓存<br/>Zotero 快照"]
  end
  API --> Cache
  API --> SQL[("MySQL / H2<br/>账号 · 积分 · 任务 · 收藏")]
  API --> Disk[("任务与媒体文件<br/>文档 · 图片 · 剧集 · 封面")]
  API -- 子进程 --> Babel["BabelDOC + Tesseract<br/>PDF 翻译"]
  API -- 子进程 --> Worker["Node 工作进程<br/>Codex CLI · reveal.js<br/>PPTD 导出 · Chromium 质检"]
  API --> Ext["外部服务<br/>Zotero · GitHub · LLM<br/>GPT Image · Tavily"]
```

- 浏览器通过本站 API 访问业务。后端负责目录查询、缩略图代理和文件鉴权。公开来源链接由用户点开后另页访问。
- 每类长任务有自己的有界队列和单 worker。月下占卜任务以 SQL 为恢复依据，退款凭据单独记录。
- 后端重启后，未完成的任务会重新排队；失败时退款可以重试，界面不会提前显示退款成功。

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | Vue 3、Vite 5、Naive UI、Pinia、Vue Router、vue-i18n、PDF.js、Citation.js、marked + DOMPurify、Sass |
| 后端 | Spring Boot 3.2、Java 17、MyBatis-Plus、Spring JDBC、PDFBox、BCrypt |
| 数据 | MySQL（生产）/ H2（本地），任务与媒体文件落盘，HTTP Range 流式播放 |
| 文档与演示 | BabelDOC、Tesseract、PyMuPDF、Docling / MarkItDown、Codex CLI、open-kimi-ppt-skill（PPTD）、reveal.js、Playwright + Chromium、LibreOffice、Poppler |
| 月下 | Canvas 2D、WebGL、CSS 3D 和 WebP 分层。离线美术工程保留 Blender、GLB |
| 移动端 | Android + Mozilla GeckoView |
| 运维 | `project.sh` 本地编排、systemd + Nginx、发布脚本带备份与回滚 |

## 快速开始

### 环境要求

| 必需 | 可选（对应功能才需要） |
| --- | --- |
| Java 17、Maven 3.9+ | [uv](https://github.com/astral-sh/uv) + BabelDOC 0.6.2、Tesseract（`eng`）：PDF 翻译 |
| Node.js 20.19+ 与 npm | LibreOffice、Poppler、Google Chrome / Chromium、Noto CJK 字体：PPT 渲染与质检 |
| macOS 或 Linux（bash） | MySQL 8：接近生产环境的本地数据库 |

### 本地隔离预览

**Windows x64** 可以在 [GitHub Actions](https://github.com/Shimmersss/my_web/actions?query=workflow%3A%22Shimmer+Web+CI%22+branch%3Acodex%2Fshimmer-workbench) 打开开发分支最近一次通过的推送，下载产物 `Shimmer-Windows-x64.zip`。完整解压到本地文件夹，双击 `Shimmer.exe`。打开「查看账号」可查看首次登录口令，关闭启动窗口即可停止。包内含 Node.js 与 Java，无需另装开发环境。桌面应用未做代码签名，请核对来源与文件摘要。

- Windows 的持久资料目录是 `%LOCALAPPDATA%\ShimmerWeb\cinema-local`。退出后备份整个文件夹，更新时将新包解压到另一目录即可。命令行用户可双击 [cinema.cmd](cinema.cmd)，输入 `q` 回车退出。[preview.cmd](preview.cmd) 启动独立临时库。
- 从源码构建、权限及测试步骤见 [Windows、Ubuntu 与 CI](docs/plans/2026-12-27-windows-ci.md)。Windows 使用当前用户的应用数据目录代替下文中的 `.run/`。本机摘录等设备本地资料仍与浏览器和端口关联。

**Ubuntu 24.04 x64** 在同一次 [Actions 构建](https://github.com/Shimmersss/my_web/actions?query=workflow%3A%22Shimmer+Web+CI%22+branch%3Acodex%2Fshimmer-workbench)中下载 `Shimmer-Ubuntu-x64.tar.gz`，先核对日志中的压缩包 SHA-256。在下载目录用普通用户执行以下命令，包内已附 Node.js 与 Java。

```bash
tar -xzf Shimmer-Ubuntu-x64.tar.gz
cd Shimmer-Ubuntu-x64
sha256sum --check --strict --quiet SHA256SUMS.txt && ./cinema.sh
```

启动后按 Ctrl+C 停止。`./cinema.sh --no-open` 可关闭自动打开浏览器的行为，`./preview.sh` 可试用独立临时库。升级前停止预览，备份 `~/.local/share/ShimmerWeb/cinema-local`，再将新版解压到新文件夹。若设置了 `XDG_DATA_HOME`，资料位于 `$XDG_DATA_HOME/ShimmerWeb/cinema-local`。

**macOS 与 Linux 从源码启动**

在仓库根目录执行以下命令。首次安装会下载锁定的依赖。前端包含完整的月下素材，请预留数 GB 空间。

```bash
npm --prefix backen ci
npm --prefix front ci
mvn -B -ntp -f backen/pom.xml package
VITE_API_BASE_URL=/api npm --prefix front run build
npm --prefix front run preview:library
```

从[首页](http://127.0.0.1:4175/)进入[海岸集章册](http://127.0.0.1:4175/passport)、[月下收藏库](http://127.0.0.1:4175/moonlit-collection?card=major-18-theme-02)或[放映馆](http://127.0.0.1:4175/media)。macOS 构建完成后可双击 [cinema.command](cinema.command) 启动或重新打开。按 Ctrl+C 停止启动终端内的服务。

浏览器按端口分开保存本机资料。若已在另一个预览端口使用学习或游乐工具，可以在原页面导出卡组或海岛的 JSON 备份，再到新端口导入。其他游戏成绩和印章保留在原来的浏览器和端口。详见[整合说明](docs/plans/2026-12-29-coastal-integration.md)。

- 普通账号初始有 600 测试积分，初始凭据在 `.run/cinema-local/preview.local`。本机管理员使用独立的 `preview-admin.local`。两个文件都仅当前系统用户可读，请勿提交或转发。
- 本机资料库重启后保留数据库、藏牌、片库和观看记录。备份前先停服务，完整保留 `.run/cinema-local/`，包括 `server/` 与 `library/`。写入测试请另开独立资料库。

- 一次性预览请运行 `npm --prefix front run preview:local` 或双击 [preview.command](preview.command)。打开 <http://127.0.0.1:4173/>。每次启动使用新的内存 H2。终端会显示 `.run/workbench-*/` 下的私有账号文件路径。要附加管理员，可在 npm 命令末尾加 `-- --with-admin`。
- 已安装 Chrome 时，在另一终端运行 `SHIMMER_PREVIEW_PORT=4175 npm --prefix front run test:preview`。端口需与实际服务一致。可用 `CHROME_PATH` 指向本机 Chromium。
- 预览只监听本机回环地址，使用独立的用户目录，未配置付费模型、个人 CLI 登录和私有 Zotero 库。依赖这些服务的任务会报告实际错误。摘录、文献夹和车窗可直接体验。试读手册的重建命令为 `uv run front/scripts/build-reading-sample.py`。

### 启动

```bash
git clone https://github.com/Shimmersss/my_web.git
cd my_web
cp .env.local.example .env.local      # 至少填写 ROOT_PASSWORD
chmod 600 .env.local
npm --prefix backen install           # PPT 工作进程依赖，可选
PROJECT_DB_MODE=h2 ./project.sh start # 用内存 H2，不需要 MySQL
```

首次启动会自动安装前端依赖并打包后端。启动后：

- 前端：<http://localhost:3000>
- 后端：<http://localhost:8080>（`/api/health`）
- 用 `.env.local` 里的 `ROOT_USERNAME` / `ROOT_PASSWORD` 登录 root，然后在后台生成邀请码，用来注册普通账号。

常用命令：

```bash
./project.sh status            # 查看前后端与 MySQL 状态
./project.sh restart backend   # 只重启后端
./project.sh logs backend      # 跟踪后端日志
./project.sh stop              # 停止全部服务
```

> 月下占卜建议用[本地隔离预览](#本地隔离预览)体验真实后端抽牌和中断恢复。预览不含付费模型凭据。

## 配置

所有密钥都从根目录的 `.env.local` 读取，这个文件已被 Git 忽略。[`.env.local.example`](.env.local.example) 列出了全部变量（只含空值或占位符），可以当作配置清单。

| 分组 | 主要变量 | 用途 |
| --- | --- | --- |
| 账号 | `ROOT_USERNAME`、`ROOT_PASSWORD`、`ADMIN_KEY`、`AUTH_COOKIE_SECURE` | root 初始化、会话 Cookie |
| 数据库 | `DB_URL`、`DB_DRIVER`、`DB_USERNAME`、`DB_PASSWORD` | 本地 H2，生产 MySQL |
| 放映馆 | `MEDIA_STORAGE_DIR`、`MEDIA_MAX_BYTES`、`MEDIA_MAX_FILE_BYTES`、`MEDIA_MIN_FREE_BYTES` | 私有文件目录、账号配额、单文件上限和最小可用空间。可选本机片单默认关闭 |
| 公开视频 | `MEDIA_DISCOVERY_VIDEO` | 服务端默认关闭。持久化本机启动器自动开启[播放与缓存](docs/plans/2027-01-01-discovery-video.md)，临时预览关闭 |
| 文献 | `ZOTERO_API_KEY`、`ZOTERO_USER_ID` | Zotero 同步 |
| 文本模型 | `LLM_API_URL`、`LLM_API_KEY`、`LLM_MODEL`、`LLM_VISION_*` | 图片翻译、摘要与解读，接口需兼容 OpenAI |
| PDF 翻译 | `BABELDOC_*`、`TRANSLATION_*` | BabelDOC 命令、模型、分片与资源保护 |
| 演示文稿 | `PPT_GENERATION_*`、`TAVILY_*`、`SEMANTIC_SCHOLAR_API_KEY` | Codex、渲染工具、联网研究、演示配图 |
| 生图 | `IMAGE_GENERATION_*`、`PPT_GENERATION_IMAGE_GENERATION_*` | GPT Image 2 接口与队列限制 |

大部分模型、定价、保留期和栏目可见范围也可以在 `/admin` 里在线调整。

## 仓库结构

```text
.
├── backen/                 Spring Boot 后端（包名 com.web.backen，目录名有意保留为 backen）
│   ├── src/main/java/      auth · zotero · translate · ppt · imagegen · moonlit · matchmaking · guestbook · github …
│   ├── src/main/resources/ application.yml、schema.sql、牌库与主题数据
│   └── scripts/            BabelDOC runner、OCR、文档解析、ppt-agent / ppt-codex 工作进程
├── front/                  Vue 3 前端
│   ├── src/views/          各页面（Publications、Translate、PptGenerate、TarotReading、Media、Moonlit* …）
│   ├── src/components/     通用组件、塔罗与月下组件
│   └── public/             PWA、模板预览、塔罗素材与全息闪卡
├── android/                GeckoView Android 客户端
├── vendor/                 第三方运行时（open-kimi-ppt-skill）
├── deploy/                 发布、源站加固与 APK 发布脚本
├── docs/                   工作流、规格、塔罗美术规范与截图
├── output/                 塔罗美术制作工程与审查证据
└── project.sh              本地启动 / 停止 / 状态
```

## 测试与检查

按改动范围选择检查，完整对照表见[验证矩阵](docs/WORKFLOW.md#验证矩阵)：

```bash
npm --prefix front run build      # 前端构建，同时运行导航、PWA、PDF 预览、占卜流程等门禁
mvn -f backen/pom.xml test        # 后端测试
npm --prefix backen test          # PPT / HTML 工作进程测试
```

事务与迁移请在[隔离 MySQL 库](docs/WORKFLOW.md#验证矩阵)执行 `MatchmakingMySqlIT`、`WorkspaceRecoveryMySqlIT`、`MoonlitMySqlIT` 与 `MediaMySqlIT`。抽取、片库及公开搜索的浏览器验证见[可复现的检查](docs/plans/2026-12-27-moon-cinema.md#可复现的检查)。

## 部署

生产部署步骤、备份（SQL 和 `.run/` 都要备份）、资源参数和回滚方法见 [DEPLOYMENT.md](DEPLOYMENT.md)，Android 构建与发布见 [android/README.md](android/README.md)。

- 仓库不包含任何生产主机或凭据。发布目标只从本地权限为 `0600` 的 `.deploy.local` 或当前 shell 环境读取（模板见 [`.deploy.local.example`](.deploy.local.example)）。
- `/api/health` 返回 200 不代表发布成功，还要检查四类任务和待补偿状态，并跑一次真实任务。
- BabelDOC 处理文档时，工作集可能接近 2.8 GB。在 4 GB 机器上要固定单页分片，并保留 cgroup / Swap 保护。

## 路线图

- [x] Zotero 文献库、PDF / 图片翻译、扫描页 OCR
- [x] PPTX（PPTD）与 HTML（reveal.js）双链路演示生成
- [x] GPT 生图、留言板与站内通知、Android 客户端
- [x] 月下收藏库：110 款独立主题卡、积分抽卡、每日签到
- [x] 月下占卜：服务器抽牌、正逆位、AI 深度解读（[规格](docs/plans/2026-10-13-moonlit-divination.md)）
- [x] 110 款网页动效与便携分层、私人放映馆（本地预览）
- [ ] 完成全部 Blender 与 GLB 工程的独立[美术审核](docs/tarot-v2/README.md)
- [ ] PPTX 生成的按任务容器隔离与出网限制，之后再向普通用户开放

## 参与贡献

欢迎提交 Issue 和 PR！开始前请阅读：

- [贡献指南](CONTRIBUTING.md)：开发流程、检查命令和必须保持的约定
- [行为准则](CODE_OF_CONDUCT.md)
- [安全策略](SECURITY.md)：发现漏洞请私下报告，不要公开提交 Issue
- [文档索引](docs/README.md) 与 [项目工作流](docs/WORKFLOW.md)

## 许可与致谢

- **代码**：[MIT License](LICENSE) © 2026 Li Zexuan (Shimmersss)
- **美术素材与截图**：[CC BY-NC-SA 4.0](LICENSE-ASSETS.md)，包括塔罗牌面、110 款主题卡、全息闪卡素材、站点图标和 README 截图
- **第三方组件**：各自沿用原许可，完整清单见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

特别感谢以下项目：[Vue](https://vuejs.org/)、[Naive UI](https://www.naiveui.com/)、[Spring Boot](https://spring.io/projects/spring-boot)、[BabelDOC](https://github.com/funstory-ai/BabelDOC)、[open-ppt-skill](https://github.com/jinwyp/open-ppt-skill)、[reveal.js](https://revealjs.com/)、[OpenAI Codex](https://github.com/openai/codex)、[PDF.js](https://mozilla.github.io/pdf.js/)、[three.js](https://threejs.org/)、[Tesseract](https://github.com/tesseract-ocr/tesseract)、[GeckoView](https://mozilla.github.io/geckoview/)、[Zotero](https://www.zotero.org/)、[Tarotoo 塔罗数据集](https://github.com/Tarotoo-com/tarotoo-tarot-dataset)和 [BJTU-Slides-Template](https://github.com/Allenpandas/BJTU-Slides-Template)。

> ⚠️ `vendor/open-kimi-ppt-skill/editor/` 中的编辑器资源按上游说明来自对 Kimi/neo-ppt 的逆向，不在 MIT 授权范围内。Fork 或再分发前，请先阅读 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 中的说明。
