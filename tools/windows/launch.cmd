@echo off
rem Entered from cinema.cmd / preview.cmd with the installation directory pushed.
if exist "runtime\" goto bundled
if not exist "front\dist\index.html" goto build
if not exist "backen\target\backen-0.0.1-SNAPSHOT.jar" goto build
if not exist "front\node_modules\vite\package.json" goto build
goto source

:build
call build-windows.cmd --from-launcher
if errorlevel 1 goto failed

:source
node front\scripts\preview-local.mjs --open --reuse %*
if errorlevel 1 goto failed
goto done

:bundled
if not exist "runtime\node\node.exe" goto missing
if not exist "runtime\java\bin\java.exe" goto missing
if not exist "front\dist\index.html" goto missing
if not exist "backen\target\backen-0.0.1-SNAPSHOT.jar" goto missing
"runtime\node\node.exe" front\scripts\preview-local.mjs --open --reuse %*
if errorlevel 1 goto failed

:done
popd
exit /b 0

:missing
echo 请将闪闪小站的完整压缩包解压到本地文件夹，再重新打开。
:failed
popd
if not defined CI pause
exit /b 1
