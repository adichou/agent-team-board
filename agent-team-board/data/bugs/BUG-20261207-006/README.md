# BUG-20261207-006 命令行接口文档初稿把 bin 命令文件内容当 JS 执行，shell 包装脚本（bin/atb）取不到 --help

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-07T12:41:19.761Z

## 现象

发布文档的 API 接口文档检测在生成命令行初稿 API-bin.md 时，把 package.json bin 指向的文件内容读出来交给 node -e 执行。bin/atb 是 POSIX sh 包装脚本而不是 JS，执行必然语法错误，初稿里 atb 一节只剩「未获取到 help（退出码 1：[eval]:2）」，整份命令行用法为空。

## 复现步骤

1.

## 期望行为
