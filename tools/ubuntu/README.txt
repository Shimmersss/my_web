闪闪小站 · Ubuntu 24.04 x64 本机预览

完整解压 Shimmer-Ubuntu-x64.tar.gz，在解压后的 Shimmer-Ubuntu-x64 目录打开终端。
先运行 sha256sum --check --strict --quiet SHA256SUMS.txt 核验文件，再运行 ./cinema.sh
程序内置 Node.js 与 Java，用当前普通用户启动。无需 sudo，不安装系统服务。
打开 http://127.0.0.1:4175/ 进入工作台，放映馆地址为 http://127.0.0.1:4175/media
在启动终端按 Ctrl+C 退出。加上 --no-open 可阻止自动打开浏览器。

普通账号和管理员的初始信息分别写入 preview.local 和 preview-admin.local。
启动时会显示文件路径。密码修改后使用新密码。请勿转发这两个文件。
默认资料目录为 ~/.local/share/ShimmerWeb/cinema-local
已设置 XDG_DATA_HOME 时，使用该目录下的 ShimmerWeb/cinema-local。
换版前退出小站，备份完整资料目录。将新程序解压到新文件夹，用同一用户启动。
浏览器中的摘录、复习卡与游戏进度还需保留原浏览器资料和端口。
如只想临时试用，运行 ./preview.sh，使用独立的临时库和 4173 端口。

登录放映馆后可到「全网搜索」选择「公开视频」，也可以试试「溪谷瀑布」。
外部检索与在线播放需要网络。部分视频可核对版本、署名和大小后缓存到个人片库。
可将多部影片加入队列，暂停后 24 小时内可继续。缓存完成后无需外网即可在小站内观看。
预览包不包含私人文献库、付费服务凭据或生产账号。
