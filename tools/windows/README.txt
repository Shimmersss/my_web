闪闪小站  ·  Windows x64 本地预览

请将整个压缩包解压到本地文件夹，双击 Shimmer.exe。首次启动需要几秒。
窗口中可打开首页、收藏、抽卡、占卜和放映馆。点击「查看账号」可查看本机初始登录信息。
关闭启动窗口会停止服务。无需管理员权限，无需另装 Node.js 或 Java。
启动时默认打开 http://127.0.0.1:4175/moonlit-collection
完整工具首页在 http://127.0.0.1:4175/
在首页的「研究」里可以做思维导图和复习卡，「创作」里可以排练演讲。
从「休闲」进入海岸集章册，在五站收集纪念章、保存明信片。
复习卡组和海岛存放在当前浏览器中。换浏览器或端口前，请先导出 JSON 备份。
命令行入口是 cinema.cmd，输入 q 并按回车可安全退出。
如只想试用一次，可打开 preview.cmd。它使用独立的临时数据库和 4173 端口。

在文件资源管理器的地址栏输入
%LOCALAPPDATA%\ShimmerWeb\cinema-local
普通账号在 preview.local，管理员账号在 preview-admin.local。使用记事本查看。
这是本机生成的独立账号和测试积分。请勿转发本机目录、账号或日志。

换版本时先退出小站，等待窗口关闭，然后解压新包并启动。
备份时请在停止后复制完整的 cinema-local 文件夹，包括 server 和 library。
预览包不会携带你的资料。不要在两个版本中同时打开同一个资料库。

站内收藏、抽卡、上传分集、观看进度和原片播放均在本机运行。
外部资料检索需要网络。私人文献库、付费模型和生产服务未接入。
浏览器建议使用最新的 Edge 或 Chrome。请将数据放在当前用户的本地 NTFS 目录中。

源代码及版本在 versions.json。站点代码许可见 LICENSE，美术与短片见 LICENSE-ASSETS.md。
第三方说明见 THIRD_PARTY_NOTICES.md、frontend-notices.txt、runtime\node\LICENSE、runtime\java\legal
和 front\node_modules 下各项目的许可文件。SHA256SUMS.txt 为包内文件校验清单。
