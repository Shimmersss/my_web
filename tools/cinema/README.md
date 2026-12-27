# 月下牌面与小站短片

仓库自带预览成品。运行放映馆、抽卡及占卜无需 Metal、浏览器自动化或服务端转码。渲染脚本在仓库根目录执行。原始素材及成品见[素材说明](../../LICENSE-ASSETS.md)。

## 从原始分层重新出图

需要单独维护的 `front/public/tarot/flashcards/v20261009/`，包括每款牌的 `card-config.json` 和五张 1024 × 1536 PNG。Git 中只保留该目录里的线稿。准备 Chrome、`cwebp` 及锁定的前后端 Node 依赖。所有脚本默认向 `.run` 生成单独副本，检查后才加 `--write` 覆盖对应成品。

1. `node tools/cinema/layers.mjs` 逐层编码背景、主体、光效和印刷框，保留透明度与原图位置。沿用原始线稿和景深参数。产物为 440 张 864 × 1296 WebP 和记录每款牌尺寸、视差系数的 `optics.json`。检查用 `.run/cinema-planes/`。正式写入用 `node tools/cinema/layers.mjs --write`。
2. 在有完整分层的工作区[构建并启动本地预览](../../README.zh-CN.md#本地隔离预览)。Vite 配置只把具备全部原件的牌列入可选原画名单。启动后再放入原件需要重新构建。
3. `node tools/cinema/plates.mjs major-18-theme-02` 对单张原画试制，默认输出 `.run/cinema-plates/`。不传牌号时遍历 110 张。脚本读取本机 4175 端口的预览，也支持 `SHIMMER_PREVIEW_PORT`。使用低动态模式下的真实 DOM 图层，在原画已完整解码后输出 864 × 1296 的轻量合成图，不烘焙动效、阴影和箔光。用 `node tools/cinema/plates.mjs --write` 更新全部合成图。
4. 重新构建，执行 `npm --prefix front run test:moon:gallery -- --depth` 与 `npm --prefix front run test:moon:depth -- --originals`。后一命令会从本机预览读取所有轻量与原画分层。只检查 Git 所带的便携版时去掉 `--originals`。

## 重建按需加载的图像和字体

以下步骤只使用仓库已收录的素材。日常构建和 Windows 本机预览直接使用提交的成品。

- 安装带有 `cwebp` 的 libwebp 后执行 `node tools/cinema/responsive.mjs`。在 `.run/responsive-review/` 检查 110 款牌各两档缩略图、日夜海岸各两档、两张横版短片小封面与两档浮雕框。确认后执行 `node tools/cinema/responsive.mjs --write`。保留所有大图。
- 用 `uv run front/scripts/build-display-fonts.py` 从站内原版思源宋体系列 Noto Serif SC 生成 `.run/display-font-review/`。脚本比较全部码位、字宽和轮廓。调整首页和标题分组后，加 `--write` 更新分片与匹配的 SCSS。原始字体及许可须保留。
- 运行 `npm --prefix front run build`。构建会校验响应式候选、首屏包体预算、字体头及 Brotli 解压结果。浏览器测量见[性能复测](../../docs/plans/2026-12-27-performance.md)。

## 用 Metal 渲染无声短片

两部短片的海面、地貌、体积雾、星体和环带由 [Worlds.metal](Worlds.metal) 按帧计算。使用 macOS、Swift、支持 Metal 的 GPU、含 libx264 的 FFmpeg 和 libwebp 工具。以下命令输出到新的工作目录，不修改站内现有短片。请使用支持 `pipefail` 的 shell。

```bash
set -eo pipefail
mkdir -p .run
out=$(mktemp -d "$PWD/.run/cinema-render-XXXXXX")
swiftc -O tools/cinema/Render.swift -o "$out/render"
for name in tide orbit; do
  if [ "$name" = tide ]; then
    rate=2600k
    frame=196
  else
    rate=1450k
    frame=180
  fi
  "$out/render" tools/cinema/Worlds.metal "$name" |
    ffmpeg -hide_banner -loglevel error -f rawvideo -pixel_format rgba \
      -video_size 1280x720 -framerate 24 -i pipe:0 -an -c:v libx264 \
      -pix_fmt yuv420p -preset slow -threads 4 -crf 18 -g 48 -keyint_min 24 \
      -maxrate "$rate" -bufsize 4300k -movflags +faststart \
      -metadata title="Shimmer • $name" "$out/$name.mp4"
  "$out/render" tools/cinema/Worlds.metal "$name" "$frame" |
    ffmpeg -hide_banner -loglevel error -f rawvideo -pixel_format rgba \
      -video_size 1280x720 -i pipe:0 -frames:v 1 -update 1 "$out/$name.png"
  cwebp -quiet -q 91 "$out/$name.png" -o "$out/$name.webp"
  ffmpeg -v error -xerror -i "$out/$name.mp4" -f null -
done
printf '%s\n' "$out"
```

验收时检查《潮汐引力》432 帧、《星环航行》576 帧，均为 1280 × 720、24 fps、H.264、无音轨。检查首尾与封面后成对替换 `front/public/cinema/` 下的 MP4 和 WebP。播放列表、时长与字幕入口见 [catalogue.js](../../front/src/views/Media/catalogue.js)。

牌面旁的海湾插画用图像生成工具创作，原有牌面沿用本项目素材。海浪、洗牌、翻牌和光效声为本项目生成和剪辑的环境音与拟音。播放范围见 [useMoonSound.js](../../front/src/composables/useMoonSound.js)。两部短片与声音素材相互独立。
