@echo off
title ClinData 临床科研数据系统
echo 正在启动服务器...
cd /d "%~dp0"
node server.js
pause