# Windows、Ubuntu 本机预览与持续集成

GitHub Actions 在同一提交上构建 Windows x64 与 Ubuntu 24.04 x64 预览包。保留 macOS 和 Linux 的源码入口、账号与片库。两个包仅供本机使用，不访问生产配置，也不部署到 VPS。

- 风险包括 Windows 文件锁和路径、默认字符集、换行影响哈希、目录权限、端口复用、子进程停止与旧数据恢复。预览包从受控输入生成，不包含任何开发者的本机资料库、凭据或站点部署配置。
- 验证采用干净检出、锁定依赖和真实构建。在 Linux 运行前后端测试和独立 MySQL 事务回归。在 Windows 验证源码启动及解压后的成品，检查中文路径、登录、原件播放、临时和持久资料库、重启恢复与退出。扣费、上传只在专用测试库运行。
- Ubuntu 需另外核对归档执行位、运行时依赖、相对链接、中文路径与资料目录隔离。两端均从干净的输出目录打包，在独立测试账户中解压验证。隐藏系统 Node 和 Java，复查放映馆、登录和重启。未通过验证的程序包不上传。
- 回退时先退出预览，保留资料目录与全部媒体原件，再切回上一版同一批构建。CI 仅验证和生成预览产物，无发布、写入仓库或访问生产所需权限。

## 使用预览包

在 [Actions](https://github.com/Shimmersss/my_web/actions?query=workflow%3A%22Shimmer+Web+CI%22+branch%3Acodex%2Fshimmer-workbench) 打开最近一次通过的 push。登录 GitHub 后下载对应平台的预览包，保留期为 30 天。请核对分支、提交与构建日志中的压缩包 SHA-256。预览包没有代码签名。

### Windows 10/11 x64

1. 下载 `Shimmer-Windows-x64.zip`。在 PowerShell 运行 `Get-FileHash .\Shimmer-Windows-x64.zip -Algorithm SHA256`，核对通过后解压。
2. 在本地磁盘的解压目录打开 `Shimmer.exe`。使用系统自带的 .NET Framework 4.8 与 Windows PowerShell 5.1。应用以当前用户运行，不安装后台服务，不配置系统环境变量。请使用 Edge 或 Chrome。
3. 点「查看账号」，勾选「显示口令」后可以复制。`station` 是普通账号，`root` 为本机管理员。站内手动更改密码后须用新密码，窗口仅显示初始凭据。四个快捷入口可进入收藏、抽卡、占卜或放映馆，「打开首页」进入完整工具站。小站只监听本机，默认使用 `127.0.0.1:4175`。
4. 用「退出小站」或关闭窗口停止服务。命令行入口是 `cinema.cmd`，输入 `q` 回车可停止。`preview.cmd` 使用 4173 端口和独立的临时数据库，每次启动分配不同的工作目录。`--no-open` 可以阻止自动打开浏览器。

### Ubuntu 24.04 x64

下载 `Shimmer-Ubuntu-x64.tar.gz`。在一个新目录里运行 `sha256sum Shimmer-Ubuntu-x64.tar.gz`，核对通过后以当前用户执行以下命令。使用支持执行权限与硬链接的本地文件系统。

```bash
tar -xzf Shimmer-Ubuntu-x64.tar.gz
cd Shimmer-Ubuntu-x64
sha256sum --check --strict --quiet SHA256SUMS.txt && ./cinema.sh
```

启动终端显示账号文件路径。默认服务地址是 <http://127.0.0.1:4175/>，可直接进入[放映馆](http://127.0.0.1:4175/media)。`./preview.sh` 使用临时库和 4173 端口。两个脚本都可加 `--no-open`，在启动的终端按 Ctrl+C 停止。程序自带 Node.js 和 Java，无需管理员权限。

### 数据与换版

Windows 将资料写入 `%LOCALAPPDATA%\ShimmerWeb\cinema-local`。Ubuntu 解压版使用 `$XDG_DATA_HOME/ShimmerWeb/cinema-local`，未配置时为 `~/.local/share/ShimmerWeb/cinema-local`。macOS 与 Linux 源码版仍使用项目的 `.run/cinema-local`。本机预览不会读取线上部署配置。Windows 需本地 NTFS，可使用硬链接。新的资料目录会限制访问权限，已有目录权限过宽时启动会中止。不会由启动器递归修改旧文件权限。

停止预览后再备份整个资料目录，包含 `server` 数据库、`library` 媒体、账号记录和任务。只复制程序文件夹不会备份片库。升级时解压到全新文件夹，使用同一系统用户启动。若旧版曾将文件保存在仓库的 `.run`，请在两端都退出的情况下备份整个旧资料库，再将其复制到空的用户目录。勿把两个数据库目录混在一起。浏览器保存的摘录和偏好仍需使用原浏览器配置及端口。

外部资料检索需要网络。离线可用的是内置影片、本机资料及不依赖外部服务的功能。预览不携带付费模型、个人 CLI、生产用户或图书库密钥。资料目录里的 `server.log` 可用于本机排查，分享前需清除隐私信息。

## 源码构建

使用干净的 Git 检出。需有 Node.js 24 x64、npm、JDK 17、Maven 3.9 和 Python 3.12。命令行需能找到 `node`、`npm`、`javac`、`java`、`mvn`、`python`。CI 使用 Temurin 17。以下命令在仓库根目录运行。

### Windows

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

### Ubuntu

使用 Ubuntu 24.04 x64、Temurin 17 的 `JAVA_HOME` 及附原始 LICENSE 的官方 Node.js 24 发行包。在工作树外选择一个新的输出目录。浏览器验收另需 Chrome。

```bash
npm --prefix backen ci
npm --prefix front ci
mvn -B -ntp -f backen/pom.xml clean package
VITE_API_BASE_URL=/api npm --prefix front run build
destination=$(mktemp -d)
./tools/ubuntu/package.sh "$destination"
bundle="$destination/闪闪小站 Ubuntu/Shimmer-Ubuntu-x64"
node tools/ci/preview-check.mjs --portable "$bundle" --temporary
node tools/ci/preview-check.mjs --portable "$bundle" --suite
```

### 成品核对

两端共用[打包与验证脚本](../../tools/ci/package-preview.mjs)。脚本从构建结果、启动器和依赖白名单生成新目录。用 `jlink` 生成 Java 运行时，记录依赖版本和对应源码位置。解压到含中文和空格的路径后逐个核对文件摘要。`SHA256SUMS.txt` 便于检查文件损坏，完整包的来源和摘要仍需另行核实。

牌面另有一份原始制作清单 `tarot/flashcards/SHA256SUMS`。构建时会核对便携版随附的目录、跳转页、110 张封面和 110 张线稿，共 222 项。清单中的其余 990 项是完整美术工程的素材，不随便携包分发。Git 将目录与清单固定为 LF 换行，避免 Windows 检出时改变原稿字节。可在源码构建后运行 `npm --prefix front run check:delivery` 单独复查。

## CI 的验证范围

[工作流](../../.github/workflows/web-ci.yml)在代码推送和拉取请求时自动并行编译两个平台，也支持手动触发。仅申请仓库内容读取权限。Linux 作业运行 OCR 与分词表、前后端测试、真实文稿渲染、四套独立 MySQL 测试、110 款动效和浏览器场景。Windows 作业另测源码入口、临时账号、Windows 桌面窗口及退出解锁、解压包脱离系统 Node 和 Java 后的启动。Chrome 验收可用 `CHROME_PATH` 指定可执行文件。

```bash
node tools/ci/preview-check.mjs --temporary
node tools/ci/preview-check.mjs --suite
```

第一条会用临时库检查首页全部 19 个工具，并在四个标签页验证账号切换和断网恢复，覆盖可用和禁用 localStorage 两种情况。第二条会在随机端口创建并清理专用测试库，实际完成五站集章，检查经刷新保留的进度和下载的明信片。它验证真实登录、上传中断与恢复、两个完整片源摘要、HTTP 206、重启后视频解码与续播、抽卡确认恢复、分享和账号边界。校验不使用交付资料库。拉取请求会打包并验证，不上传产物。推送或手动运行时，各平台在本平台验收通过后分别上传 ZIP 或 TAR.GZ。没有 SSH、VPS、GitHub Release、签名、发布或生产迁移步骤。

两端的集成测试还会上传 49 个无声分集，检查跨组调序、焦点、末组删空和续播。500 集测试、冷启动与交互对照可按[性能复测](2026-12-27-performance.md)在本机单独运行。

Linux 另用 FFmpeg 生成测试长片，运行[放映馆限速复测](2027-01-01-screening-playback.md#如何复测)，记录刷新续播的正文传输量与连播间隔，核对一次拖动只跳读一次，并验证断网后的自动恢复和手动重连。两端预览包播放原件均不需要 FFmpeg。持久库验收还会检查[公开视频](2027-01-01-discovery-video.md)功能开关和初始缓存队列。真实外部片源会随网络和上游目录变化，联网专项单独运行。
