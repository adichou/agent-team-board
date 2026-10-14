# 设计 — BUG-20261014-001 项目面板 Windows 绝对路径被『以 / 开头』前端校验误拦

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20260910-005（项目面板初始化/导入表单的前端路径前置校验硬编码 POSIX 语义——`raw.startsWith('/')`，仅放行 `/` 开头路径，未覆盖 Windows 盘符/UNC 形态）

核验与佐证：

- `atb list` 核验 REQ-20260910-005「支持项目管理」真实存在（状态 done）；
- 该条目 `ui-demo.html` 即含同款 `startsWith('/')` 校验与「以 / 开头」提示，口径随实现带入；
- 服务端同域入口（`server.mjs` `resolveProjectPath` / `resolveProjectRemovePath` / `resolveProject`）注释均标 REQ-20260910-005，用的是平台自适应的 `path.isAbsolute`，无此问题；
- 引入提交：`6f2ead6`（含 REQ-20260910-005 的聚合提交，`git log -S "路径必须是绝对路径（以 / 开头）"` 命中）；该校验后经 REQ-20261007-001 View–Action 下沉移至 `scripts/web/actions/app.mjs`（现 `submitProjForm`，约 521 行）。

## 根因分析

浏览器端没有 Node `path` 模块，「绝对路径」的前置 UX 校验被写成 POSIX 硬编码 `raw.startsWith('/')`；服务端三处入口用 `path.isAbsolute`（Node 在 Windows 上为 win32 语义，认可 `C:\foo`、`C:/foo`、`\\server\share`）。前后端口径不一致：Windows 主机上合法的绝对路径在发出请求之前就被前端拒绝。校验本意只是「空路径 / 相对路径提交前就地提示（输入保留），存在性与权限由服务端校验结果反馈」，确定性判定从来都在服务端。

## 方案

前端把确定性判定继续留给服务端，前置校验降级为宽松的「疑似绝对路径」门（覆盖 POSIX、盘符、UNC 三形态）：

```js
// app.mjs submitProjForm：替换 raw.startsWith('/')
if (!/^(?:\/|[a-zA-Z]:[\\/]|\\\\)/.test(raw)) {
  projNotice('路径必须是绝对路径', true);
  return;
}
```

配套改动：

- `scripts/web/i18n.js`：中文键「路径必须是绝对路径（以 / 开头）」改为「路径必须是绝对路径」，EN 译文同步（BUG-20260912-001），跑 i18n 相关测试；
- 服务端零改动。

**开源选型（REQ-20260909-015）**：自研理由——单个正则的路径形态判定，无引入开源库必要（引入成本高于自研），不新建 licenses.md。

**测试口径（TDD）**：先在 `scripts/tests/` 新增/扩展用例跑红——`/posix`、`C:\win`、`C:/win`、`\\server\share` 放行；`relative/path`、`C:` 后无分隔符的畸形输入、空路径仍拦截；i18n 双语键同步断言。实现后跑绿，新增/修改函数分支覆盖率 100%。

## 风险与边界

- 误放行形似路径（如 `C:relative`）由服务端 `path.isAbsolute` + 存在性校验兜底报错，无越权风险（路径仍须落在主机文件系统内且目录存在才登记）；
- 注册表 canonical 逻辑不变：`path.resolve`/`realpathSync` 在 win32 自动归一为反斜杠根，`?project=` 深链与 `encodeURIComponent` 拼接（`app.mjs` 项目 URL）对 `\` 编码无碍；
- 本单范围仅项目面板表单前置校验与文案；`testing-observer.mjs` 的同类硬编码（属在途 REQ-20261007-001 域）与 `shortProject` 按 `/` 切分的展示问题不在本单范围（见 README「关联」）；
- 涉及 UI：完善阶段按 BUG-20260908-017 须产出条目目录内可交互 `ui-demo.html`（对照展示缺陷现象与期望修复后状态）并链接。
