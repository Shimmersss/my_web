# 月下与放映馆

本地预览，基线为海边工作台 `a2e5a8e`。改动不包含生产发布、正式账号配置或线上数据导入。启动见[本地隔离预览](../../README.zh-CN.md#本地隔离预览)。

## 体验路线

| 页面 | 可以试什么 |
| --- | --- |
| [收藏库](http://127.0.0.1:4175/moonlit-collection?card=major-18-theme-02) | 「深海幻月」的水流和游鱼、赤月的余烬。切同牌对照，看五个主题的构图变化。按 F 进入沉浸观赏，左右键或滑动换牌，Esc 返回。 |
| [抽卡](http://127.0.0.1:4175/moonlit-draw) | 选牌背，查看单抽、五连或十连费用，确认后可逐张翻开或直接看整组。离开前留意尚未核对的抽取。 |
| [占卜](http://127.0.0.1:4175/tarot-reading) | 选择话题、写下问题，再试单张、圣三角或二择一。切牌后用方向键和回车选牌。逐张看正逆位、即时牌义与整组共鸣。 |
| [放映馆](http://127.0.0.1:4175/media) | 播放《潮汐引力》和《星环航行》，试章节循环、字幕和连播。建一部私有剧集，批量加入原件，或先查来源、建立剧目。 |

### 本机资料库

- 构建后双击 [cinema.command](../../cinema.command) 或运行 `npm --prefix front run preview:library`。前端只监听回环地址 4175，后端使用独立的临时端口。按 Ctrl+C 结束进程。再次启动会复用同一份本机数据。
- 初始普通账号与管理员账号分别在 `.run/cinema-local/preview.local`、`.run/cinema-local/preview-admin.local`。普通账号初始有 600 测试积分。密钥、测试密码与数据库都留在本机。改密后原始文件不会随之更新。以不含管理员的命令首次建库时，重启不会补发管理员密码。
- 文件 H2、媒体、任务文件与日志均按资料库隔离。切换端口或资料库时确认浏览器已刷新。恢复时先退出服务，备份整份目录，包括 `server/` 与 `library/`。首次启动意外中断会复用尚未完成的初始化记录。账号文件缺失或不匹配时保留原件并停止，不会清库重建。
- 原有 `preview:local` 使用 4173 的一次性内存数据库。两个入口的会话按端口和资料库隔离。预览没有生产密钥、付费模型、个人 CLI 登录或私人文献库。请勿在此填写真实密钥。

## 牌面与舞台

服务端 [moonlit-variants-v1.json](../../backen/src/main/resources/moonlit-variants-v1.json) 和[前端副本](../../front/src/data/moonlitVariants.json)一致。每张大阿卡纳有五个独立主题，重复只累计张数。收藏墙仍是 22 组，墙上的「本机选集」用于挑出想连续欣赏的牌，和服务器记录的获得张数分开。选集按账号及预览资料库隔离，写入本地存储失败时回退到当前页面。

[动效表](../../front/src/components/moon/effects/scores.js)为 110 个构图分别指定物件、轨迹、区域、节奏、配色和动作组合。画面内的水波、飞鸟、齿轮、纸鹤、雪花等由 Canvas 实时绘制，画面外的光影随主题变化。指尖可以点亮接触位置，原有卡片的厚度、倾斜、箔光继续保留。占卜的水晶球使用 WebGL，低动态和不支持该能力的设备有静态画面。海浪与翻牌等声音默认关闭，用户可随时停止。

- 普通封面和原有闪卡路径都保留。展厅优先载入当前牌的高清合成图，失败回退原封面。按需解码分层，避免一次打开整库。切牌及离开时中止请求、停止动画并释放对象 URL。
- 每张牌有四张便携 WebP 色层和原版线稿。完整的 1024 × 1536 原始分层属于本机美术工程，只有构建时确认齐全的主题才提供「原画景深」。运行分层效果不需要 Blender 或完整三维查看器。复现见[制作工具](../../tools/cinema/README.md)。
- 可在月下导航暂停动效。系统减少动态、节流网络和离屏分别控制动效和昂贵的资源加载。展厅支持深链接、同牌对照、选集与连续放映，主题切换后保持键盘焦点。

## 抽取、身份与恢复

积分仍由后端决定，单价来自站点配置。签到在原有站点入口。每日记录、既有主题收藏与历史牌面均保留，旧编号仅在显示时映射回基础主题。签到、抽取与收藏状态读取先锁同一用户行，避免并发请求混用不同时间点的余额和藏品。

新版确认请求带 `X-Moonlit-Owner`、`X-Moonlit-Request-Id`、抽数和 `expectedPrice`，与 CSRF、当前登录身份一起核对。事务内写入扣费、各主题张数、抽取记录及顺序映射 `moonlit_draw_receipts`。同一账号按原请求号重试会返回同一组结果，显示当前余额。确认后网络中断，页面先通过 `GET /api/moonlit/receipt` 只读核对。尚未确认时由用户选择是否按原请求号重试。旧接口允许完全不带新增字段的原调用，无法提供这项重复保护。

占卜保持[原有合同](2026-10-13-moonlit-divination.md)。服务器决定顺序、主题与正逆位。选牌响应丢失时核对当前牌阵。已翻牌、即时解读和可用报告遵守原有账号权限与内测规则。签到、抽卡、占卜和历史报告请求绑定打开时的账号，跨标签页换号或从页面缓存恢复时重新核实。精确财务输入、历史删除及补偿边界不变。

## 放映馆

[接口约定](2026-12-27-media-api.md)列出权限、存储位置、配额、回收、上传与检索约束。普通账号可上传自己有权保存的本地文件。新剧集默认私有，管理员只能分享自己的作品，其他登录观众有各自的播放进度。内测账号不能进入片库。

1. 将文件拖入空片库，或在「新建剧集」中选择一批文件。可按识别出的季集号排序，播放顺序由已保存的剧集列表决定。支持拖放、按钮和指定位置调序。标题使用 `S02E03`、`第二季第三集` 等标记可筛选季、发现缺号和重号。仅写 `EP01` 时按第一季处理。
2. 服务端默认单文件 1 GiB，单账号 2 GiB。分块默认 1 MiB，暂停后可继续。重开时按提示选择同名原件，校验已经上传的全部字节。未操作 24 小时后暂存失效。Android 壳的选择器上限为单文件 256 MiB，每次选择会替换上一批文件。设备无法截取视频有效画面时可以直接选图片作封面。
3. 播放使用同源 Cookie 和 HTTP 单段 Range。直接读取原件，不安排后台转码或自适应码率切换。能否播放取决于设备解码器。建议优先用能在目标浏览器直接播放的 MP4。可切集、续播、倍速、画中画和全屏。系统全屏遭到拒绝时可在网页内铺满整个窗口，按 Esc 先退出网页全屏。画中画和原生视频模式由设备决定。离页前暂停并保存，超过 1.5 秒未确认时可选择留下或离开。
4. 编辑单集简介，用独立行写 `00:00 序幕`、`01:03 海岸` 或 `01:02:03 片尾`。按时间展示章节，保留未识别、重复或超出时长的原文。播放器中点章节可跳转，也可以直接循环本章。按 R 依次设置起点、终点、取消，区间至少一秒。拖出区间或换集后停止循环。
5. 在「CC」载入 2 MiB 以内的 SRT / WebVTT 字幕，支持手动选择编码、调整偏移和按台词跳转。字幕仅在当前播放器内使用。空格或 K 暂停，左右键跳 5 秒，J / L 跳 10 秒，F 请求系统全屏，W 铺满网页，N 下一集，C 切换字幕，方括号调节半秒。
6. 「全网搜索」聚合番组计划、TVmaze、维基共享资源、NASA、Internet Archive。可以翻页、二次筛选、排序、保存原页或据此建私有剧集。可在部分来源失败时继续使用其他结果。支持从前两家目录核对分集，选择重号版本后播放片库里匹配的文件。另有必应视频、Google、哔哩哔哩、豆瓣电影、YouTube、IMDb 的显式跳转，点击才离站。持久预览可单独搜索[公开视频](2027-01-01-discovery-video.md)，核验成功后可在线试看或自行选择缓存。普通资料收藏不会导入视频。
7. 可选本机片单仅限管理员，默认关闭。`.run/cinema-local/desktop.local` 是 0600 的 JSON，字段为整数 `port` 和字符串 `token`。仅在本机已有兼容服务并经授权时使用，停止旧进程后以 `./cinema.command --desktop-catalogue` 重新启动。仅后端访问回环地址固定的 `GET /v1/resources`，检索在本机完成，不向对端提交搜索任务、创建分享或执行转存。

## 项目参考

以下实现分别用于研究交互、协议与边界。本站仍使用 Vue、Canvas、WebGL、浏览器原生媒体元素和 Spring。此次未引入新的 npm、Maven 运行时依赖，也不要求部署独立媒体服务。

| 研究点 | 参考实现 | 本站决定 |
| --- | --- | --- |
| 牌面光效 | [vanilla-tilt.js](https://github.com/micku7zu/vanilla-tilt.js)、[tsParticles](https://github.com/tsparticles/tsparticles)、[three.js](https://github.com/mrdoob/three.js)、[Motion](https://github.com/motiondivision/motion) | 保留原有全息卡交互。按主题创作运动路径，控制绘制面积和帧率。水晶球与牌面分开管理资源，低动态可完成全流程。 |
| 片库与续播 | [Jellyfin](https://github.com/jellyfin/jellyfin)、[Jellyfin Web](https://github.com/jellyfin/jellyfin-web)、[PeerTube](https://github.com/Chocobozzz/PeerTube) | 文件归上传者，进度归观看者。已看完当前集时推荐下一集，分享在服务端核验。 |
| 季集识别 | [Sonarr Parser](https://github.com/Sonarr/Sonarr/blob/develop/src/NzbDrone.Core/Parser/Parser.cs)、[Jellyfin EpisodeResolver](https://github.com/jellyfin/jellyfin/blob/master/Emby.Naming/TV/EpisodeResolver.cs) | 仅接受明确标记，单独处理中文季号。年份、分辨率和合并集不擅自编号。 |
| 断点上传 | [tus](https://github.com/tus/tus-resumable-upload-protocol)、[Uppy](https://github.com/transloadit/uppy) | 采用服务器确认偏移量和逐项暂停队列，增加每个已传块的核对。本站为自有协议，不声称兼容 tus 客户端。 |
| 流与操控 | [hls.js](https://github.com/video-dev/hls.js)、[Media Chrome](https://github.com/muxinc/media-chrome)、[DPlayer](https://github.com/DIYgod/DPlayer)、[vtt.js](https://github.com/videojs/vtt.js) | 2 核 4 GB 基线优先直读文件。用原生解码器和鉴权 Range，独立管理字幕、缓冲、按键和控件可见性。 |
| 章节与循环 | [Shaka 时间轴](https://github.com/shaka-project/shaka-player/blob/main/ui/seek_bar.js)、[Vidstack 章节](https://github.com/vidstack/player/blob/main/packages/vidstack/src/components/ui/sliders/time-slider/slider-chapters.ts)、[mpv 区间循环](https://github.com/mpv-player/mpv/blob/master/DOCS/man/input.rst) | 进度条分章、鼠标预览章名、键盘或触屏标记，循环根据实际媒体时间和倍速重新计算。 |
| 检索与核对 | [SearXNG](https://github.com/searxng/searxng/blob/master/searx/results.py)、[FreeTube](https://github.com/FreeTubeApp/FreeTube)、[Bangumi API](https://github.com/bangumi/api/blob/master/open-api/v0.yaml)、[TVmaze](https://www.tvmaze.com/api) | 分来源处理失败并交替展示结果。缩略图不可用时显示本地字标封面。保留同名作品的不同来源及许可。分集请求仅发送选定节目的公开编号和分页参数。 |

## 可复现的检查

先按[本地隔离预览](../../README.zh-CN.md#本地隔离预览)构建。以下命令在仓库根目录执行，需本机 Chrome。使用另一份 Chromium 时设置 `CHROME_PATH`。各脚本的前端依赖来自 `front`，Playwright Core 来自 `backen` 已锁定的 Node 依赖。

```bash
npm --prefix front run test:moon
npm --prefix front run test:moon:effects
npm --prefix front run test:tarot-reading
npm --prefix front run test:media
```

只读浏览可使用运行中的 4175 预览。检查 110 张牌和对应分层时确保网络面板允许本站静态资源，期待选择器在切换、关闭、降级后没有遗留对象 URL。高速网络下也要检查中途切牌。完整原件仅存在于制作工作区，有原件时可加 `-- --originals`。

```bash
SHIMMER_PREVIEW_PORT=4175 npm --prefix front run test:preview
npm --prefix front run test:moon:gallery -- --depth
npm --prefix front run test:moon:depth
```

写入用独立资料库。请勿在正常片库、已导入资料的账号或生产库运行。第一个终端启动测试站点，保持运行。

```bash
SHIMMER_PREVIEW_PORT=4193 SHIMMER_LIBRARY_PROFILE=cinema-test-review ./cinema.command --no-open
```

第二个终端执行。抽取会消耗测试账号 16 次单抽的积分，并暂时改变这个测试库的定价。媒体检查以两名测试观众和本地管理员为对象，写入测试用作品、上传、进度和链接，测试删除只针对用例创建的内容。

```bash
export SHIMMER_LIBRARY_PROFILE=cinema-test-review
export SHIMMER_PREVIEW_PORT=4193 SHIMMER_MEDIA_PORT=4193
export SHIMMER_MEDIA_ACCOUNTS="$PWD/.run/$SHIMMER_LIBRARY_PROFILE"
npm --prefix front run test:media:accounts
npm --prefix front run test:moon:draw
SHIMMER_MEDIA_ROOT=1 npm --prefix front run test:media:browser
```

如需在线验证，仍在第二个终端逐条运行。首条会向五个公开来源提交 `moon`，另两条分别查询公开节目的分集。上游可用性取决于网络与各站服务，单源失败需要看返回的 `sources` 状态。

```bash
SHIMMER_MEDIA_PUBLIC=1 SHIMMER_MEDIA_ROOT=1 npm --prefix front run test:media:browser
SHIMMER_MEDIA_PUBLIC=1 SHIMMER_MEDIA_GUIDE=tvmaze npm --prefix front run test:media:seasons
SHIMMER_MEDIA_PUBLIC=1 SHIMMER_MEDIA_GUIDE=bangumi npm --prefix front run test:media:seasons
```

后端检查包括 `mvn -f backen/pom.xml package`、`npm --prefix backen test` 和[隔离 MySQL 测试](../WORKFLOW.md#验证矩阵)。复核两次确认、改价、断网前后核对同一请求、跨账号访问、续传错件和播放器进度，以及桌面、390px 与 320px 布局。手动重启时，检查首启恢复、卡片张数与测试余额、播放位置、待传偏移、Range 和媒体哈希。Android 壳的选择、旋转、字幕、续传和本地选图应在 GeckoView 另验。

## 发布与回滚

风险包括显存与解码、旧数据兼容、账号切换、重复扣费、文件访问、磁盘余量、上游可用性和素材许可。没有改动线上环境。若需撤回改版，先保留数据库、媒体目录和历史收藏，核对未确认抽取及待续传任务，再按提交回退同批前后端。保留新增表和原始分层。后续生产评估见[部署与恢复](../../DEPLOYMENT.md)。
