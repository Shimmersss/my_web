# Windows 本机预览与持续集成

本次在月下放映夜的独立开发分支上增加 Windows x64 本机启动、可下载的预览包和 GitHub Actions 验证。保持 macOS / Linux 的原入口、现有账号、片库和数据库格式。保留全部授权边界与真实测试，不接入生产环境，不发布到 VPS。

- 风险包括 Windows 文件锁和路径、默认字符集、换行影响哈希、目录权限、端口复用、子进程停止与旧数据恢复。预览包从受控输入生成，不包含任何开发者的本机资料库、凭据或站点部署配置。
- 验证采用干净检出、锁定依赖和真实构建。在 Linux 运行前后端测试和独立 MySQL 事务回归。在 Windows 验证源码启动及解压后的成品，检查中文路径、登录、原件播放、临时和持久资料库、重启恢复与退出。扣费、上传只在专用测试库运行。
- 回退时先退出预览，保留资料目录与全部媒体原件，再切回上一版同一批构建。CI 仅验证和生成预览产物，无发布、写入仓库或访问生产所需权限。

## 使用预览包

1. 在 [Actions](https://github.com/Shimmersss/my_web/actions?query=workflow%3A%22Shimmer+Web+CI%22+branch%3Acodex%2Fshimmer-workbench) 打开最近一次通过的 push。下载其中的 `Shimmer-Windows-x64.zip`。需登录 GitHub，预览包保留 30 天。核对分支、提交与日志中的压缩包 SHA-256。这个预览版没有代码签名。
2. 将整个文件夹解压到 Windows 10/11 x64 的本地磁盘，打开 `Shimmer.exe`。使用系统自带的 .NET Framework 4.8 与 Windows PowerShell 5.1。应用以当前用户运行，不安装后台服务，不配置系统环境变量。请使用 Edge 或 Chrome。
3. 点「查看账号」，勾选「显示口令」后可以复制。`station` 是普通账号，`root` 为本机管理员。站内手动更改密码后须用新密码，窗口仅显示初始凭据。四个快捷入口可进入收藏、抽卡、占卜或放映馆，「打开首页」进入完整工具站。小站只监听本机，默认使用 `127.0.0.1:4175`。
4. 用「退出小站」或关闭窗口停止服务。命令行入口是 `cinema.cmd`，输入 `q` 回车可停止。`preview.cmd` 使用 4173 端口和独立的临时数据库，每次启动分配不同的工作目录。`--no-open` 可以阻止自动打开浏览器。

### 数据与换版

Windows 将资料写入 `%LOCALAPPDATA%\ShimmerWeb\cinema-local`，macOS 与 Linux 仍为项目的 `.run/cinema-local`。本机预览不会读取线上部署配置。Windows 需本地 NTFS，可使用硬链接。新的资料目录会限制访问权限，已有目录权限过宽时启动会中止。不会由启动器递归修改旧文件权限。

停止预览后再备份整个资料目录，包含 `server` 数据库、`library` 媒体、账号记录和任务。只复制程序文件夹不会备份片库。升级时解压到全新文件夹，使用同一 Windows 用户启动。若旧版曾将文件保存在仓库的 `.run`，请在两端都退出的情况下备份整个旧资料库，再将其复制到空的用户目录。勿把两个数据库目录混在一起。浏览器保存的摘录和偏好仍需使用原浏览器配置及端口。

外部资料检索需要网络。离线可用的是内置影片、本机资料及不依赖外部服务的功能。预览不携带付费模型、个人 CLI、生产用户或图书库密钥。资料目录里的 `server.log` 可用于本机排查，分享前需清除隐私信息。

## 源码构建

使用干净的 Git 检出。需有 Node.js 24 x64、npm、JDK 17、Maven 3.9 和 Python 3.12。命令行需能找到 `node`、`npm`、`javac`、`java`、`mvn`、`python`。CI 使用 Temurin 17。以下命令在仓库根目录运行。

```powershell
.\build-windows.cmd
.\cinema.cmd
```

没有现成构建时，两个 CMD 入口会自动调用 [构建脚本](../../build-windows.cmd)。拉取新版本后请主动重新运行构建脚本。不要把本地补充原件、私有配置或未发布的文件放入打包用的工作树。

生成自包含压缩包需要设置 `JAVA_HOME` 指向 Temurin 17 JDK，使用带原始 LICENSE 的 Node.js 官方运行时，另需 PowerShell 7。使用工作树外的空目录作为目标。脚本拒绝覆盖已有包。

```powershell
$destination = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ([guid]::NewGuid()))
pwsh -NoProfile -File .\tools\windows\package.ps1 -Destination $destination.FullName
Get-FileHash (Join-Path $destination 'Shimmer-Windows-x64.zip') -Algorithm SHA256
node tools/ci/preview-check.mjs --portable (Join-Path $destination '闪闪小站 Windows\Shimmer-Windows-x64') --suite
```

脚本从构建结果、启动器和依赖白名单生成新目录。用 `jlink` 生成 Java 运行时，记录依赖版本和对应源码位置。解压到含中文和空格的路径后逐个核对文件摘要。`SHA256SUMS.txt` 便于检查文件损坏，完整包的来源和摘要仍需另行核实。

牌面另有一份原始制作清单 `tarot/flashcards/SHA256SUMS`。构建时会核对便携版随附的目录、跳转页、110 张封面和 110 张线稿，共 222 项。清单中的其余 990 项是完整美术工程的素材，不随便携包分发。Git 将目录与清单固定为 LF 换行，避免 Windows 检出时改变原稿字节。可在源码构建后运行 `npm --prefix front run check:delivery` 单独复查。

## CI 的验证范围

[工作流](../../.github/workflows/web-ci.yml)检出当前提交，使用只读权限。Linux 作业运行 OCR 与分词表、前后端测试、真实文稿渲染、四套独立 MySQL 测试、110 款动效和浏览器场景。Windows 作业另测源码入口、临时账号、Windows 桌面窗口及退出解锁、解压包脱离系统 Node 和 Java 后的启动。Chrome 验收可用 `CHROME_PATH` 指定可执行文件。

```bash
node tools/ci/preview-check.mjs --temporary
node tools/ci/preview-check.mjs --suite
```

第一条会用临时库检查首页全部 19 个工具，并在四个标签页验证账号切换和断网恢复，覆盖可用和禁用 localStorage 两种情况。第二条会在随机端口创建并清理专用测试库，实际完成五站集章，检查经刷新保留的进度和下载的明信片。它验证真实登录、上传中断与恢复、两个完整片源摘要、HTTP 206、重启后视频解码与续播、抽卡确认恢复、分享和账号边界。校验不使用交付资料库。拉取请求只验证，开发分支推送或手动运行可上传测试通过的 Windows 包。没有 SSH、VPS、GitHub Release、签名、发布或生产迁移步骤。

两端的集成测试还会上传 49 个无声分集，检查跨组调序、焦点、末组删空和续播。500 集测试、冷启动与交互对照可按[性能复测](2026-12-27-performance.md)在本机单独运行。

Linux 另用 FFmpeg 生成测试长片，运行[放映馆限速复测](2027-01-01-screening-playback.md#如何复测)，记录刷新续播的正文传输量与连播间隔，核对一次拖动只跳读一次，并验证断网后的自动恢复和手动重连。Windows 便携包播放原件不需要 FFmpeg。
