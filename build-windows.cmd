@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
for %%T in (node npm javac mvn python) do (
  where %%T >nul 2>&1
  if errorlevel 1 goto missing
)
set "JAVA_TOOL_OPTIONS=-Dfile.encoding=UTF-8 -Dsun.stdout.encoding=UTF-8 -Dsun.stderr.encoding=UTF-8"
set "PYTHONUTF8=1"
set "VITE_API_BASE_URL=/api"
call npm --prefix backen ci || goto failed
call npm --prefix front ci || goto failed
call mvn -B -ntp -f backen\pom.xml clean package || goto failed
call npm --prefix front run build || goto failed
echo 构建完成。双击 cinema.cmd 打开本地资料库。
popd
exit /b 0

:missing
echo 源码构建需要 Node.js 24、npm、JDK 17、Maven 3.9 和 Python 3。
echo 也可以下载 Windows x64 预览包，解压后直接使用。
:failed
popd
if not defined CI if not "%~1"=="--from-launcher" pause
exit /b 1
