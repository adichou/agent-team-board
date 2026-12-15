# BUG-20261215-010 npm 两步验证「浏览器验证」立即失败：script: tcgetattr/ioctl: Operation not supported on socket（stdin 为套接字），且误报为账号不支持

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-15T00:09:13.743Z

## 现象

发布到 npm 需要两步验证时点「用安全密钥完成验证（浏览器验证）」，面板立即显示「网页验证未完成：script: tcgetattr/ioctl: Operation not supported on socket。该账号可能仅支持验证器验证码，请改用验证码方式」。实际是 macOS 的 script 命令在标准输入为套接字时直接报错退出，npm 根本没有被启动；账号本身支持网页验证。根因：i_startNpmWebAuth 用 Node spawn 默认 stdio 启动 script，而 Node 的 pipe 在 macOS 上是 Unix 套接字对。

## 复现步骤

1.

## 期望行为
