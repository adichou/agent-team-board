# BUG-20261014-001 项目面板 Windows 绝对路径被『以 / 开头』前端校验误拦

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-10-14T01:47:30.946Z

## 现象

现象：在 Status Board 项目面板（初始化/导入表单）输入 Windows 项目根路径（如 C:\Users\me\my-project 或 C:/Users/me/my-project）提交时，前端提示『路径必须是绝对路径（以 / 开头）』并被拒绝；请求根本未到达服务端。

根因：scripts/web/actions/app.mjs submitProjForm 中前置校验硬编码 raw.startsWith('/')（POSIX 语义），浏览器端没有 Node path.isAbsolute 可用；而服务端三处入口（server.mjs resolveProjectPath/resolveProjectRemovePath/resolveProject）均用 path.isAbsolute，在 Windows 主机上本就认可盘符路径，属前端误拦。

影响：Windows 主机上无法通过面板表单初始化/导入项目。规避：?project= 深链直达服务端注册可用（resolveProject 首次命中即登记）。

期望：前端前置校验放行 POSIX / 开头、盘符（C:\ 或 C:/）与 UNC（\\server）三种绝对路径形态，确定性判定继续由服务端 path.isAbsolute 承担；i18n 文案『路径必须是绝对路径（以 / 开头）』中英文同步去除『以 / 开头』限定。

## 复现步骤

1.

## 期望行为
