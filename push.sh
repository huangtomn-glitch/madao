#!/bin/bash
# 一键推送：先在 github.com 建好 huangtomn-glitch/madao 空仓库（不要 README），再运行本脚本
set -e
cd "$(dirname "$0")"
git remote set-url origin git@github.com:huangtomn-glitch/madao.git 2>/dev/null || git remote add origin git@github.com:huangtomn-glitch/madao.git
git push -u origin main
echo "pushed: https://github.com/huangtomn-glitch/madao"
