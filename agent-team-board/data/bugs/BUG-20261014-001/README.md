# BUG-20261014-001 项目面板 Windows 绝对路径被『以 / 开头』前端校验误拦

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260910-005（项目面板初始化/导入表单的前端路径前置校验硬编码 POSIX 语义，仅放行 `/` 开头路径）
- 创建：2026-10-14T01:47:30.946Z

## 现象

在 Status Board 项目面板（初始化/导入表单）输入 Windows 项目根路径（如 `C:\Users\me\my-project` 或 `C:/Users/me/my-project`）提交时，前端就地提示「路径必须是绝对路径（以 / 开头）」并被拒绝——请求根本未到达服务端。

服务端三处入口（`scripts/server.mjs` 的 `resolveProjectPath` / `resolveProjectRemovePath` / `resolveProject`）用的都是 `path.isAbsolute`，在 Windows 主机上本就认可盘符与 UNC 路径，属纯前端误拦。

## 复现步骤

1. 在 Windows 主机上运行 Status Board（`node scripts/server.mjs`）；
2. 打开项目面板，选择「初始化」或「导入」；
3. 输入 `C:\Users\me\my-project`（或 `C:/Users/me/my-project`）并提交；
4. 就地报错「路径必须是绝对路径（以 / 开头）」，输入保留，无网络请求发出。

临时规避：浏览器直接打开 `http://127.0.0.1:8888/?project=C:/Users/me/my-project` 深链（`resolveProject` 首次命中即登记，不经过该表单校验）；已被显式移出的项目不适用（隐式登记闸门，REQ-20260910-005）。

## 期望行为

- 前端前置校验放行三种绝对路径形态：POSIX `/path`、盘符 `C:\path` / `C:/path`、UNC `\\server\share\path`；相对路径仍在提交前就地拦截（输入保留）；
- 路径存在性、权限与最终归一继续由服务端 `path.isAbsolute` + `path.resolve`/`realpathSync` 判定，服务端逻辑不变；
- i18n 文案「路径必须是绝对路径（以 / 开头）」中英文同步去除「以 / 开头」限定（BUG-20260912-001 双语铁律），i18n 相关测试通过；
- Windows 主机上可经面板表单完成初始化/导入。

## 验收标准

1. `scripts/web/actions/app.mjs` 前置校验对 `/posix`、`C:\win`、`C:/win`、`\\server\share` 形态放行；`relative/path`、空路径仍就地拦截；
2. `scripts/web/i18n.js` 中英文文案不再限定「以 / 开头」，i18n 测试通过；
3. 服务端三处校验零改动（回归确认）；
4. `npm test` 全量通过；新增/修改函数分支覆盖率 100%（工具实测，报告写明范围与位置）。

## 关联

- `scripts/lib/testing-observer.mjs:15` 服务端硬编码 `projectRoot.startsWith('/')`，同类 POSIX 硬编码（属 REQ-20261007-001 测试采集域在途代码），建议随该域修复或另行登记；
- `scripts/server.mjs:375` `shortProject` 仅按 `/` 切分取末段，Windows canonical 根会整串显示（仅展示层）。
