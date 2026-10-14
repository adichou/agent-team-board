# BUG-20261014-002 项目初始化被 git init 环境性失败整体阻断

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20260911-009（initData 首步即 ensureDevWorkflow，git init 失败整体抛错且注释明确「不做静默降级」）
- 创建：2026-10-14T02:09:48.843Z

## 现象

Windows 用户在非 git 项目根（`D:\MINI-CRM`）点「初始化」，整体失败：

```
git init失败：D:/MINI-CRM/.git: Permission denied
```

看板完全不可用——数据目录一行代码都没落地。该机器上 node 侧写文件正常（注册表、深链登记都成功），只有 git 建 `.git` 被拒，属环境性失败（目录 ACL / 杀毒软件或「勒索防护」按进程拦截 git 等场景）。

## 复现步骤

1. Windows 主机，选一个可写但 git 被安全软件拦截（或 ACL 受限）的非 git 目录作为项目根；
2. 项目面板点「初始化」；
3. toast 报 `git init失败：… Permission denied`，初始化整体失败，看板不可用。

## 期望行为

- 服务端 `core.initData` 对 git 工作流失败（git init / 创建 dev / 切分支）降级放行：看板数据目录照常创建，错误经 `onGitWorkflowError` 回调显式上报（非静默）；
- 前端初始化成功后经既有只读 `/api/git/branch-state` 复核就绪态：未就绪 toast `⚠ Git 工作流未就绪：<恢复指引>`（检查目录写权限与杀毒/勒索防护、或终端手动 git init 后于设置页启用 dev 分支），看板照常切换可用；复核通道失败不阻断成功呈现；
- git 正常时行为与验收口径完全不变（初始化后当前分支 dev）；
- 恢复路径不变：修复环境后终端 `git init` → 设置页「Git 工作流」启用（`/api/git/init-dev` 既有入口）；
- 服务端 `/api/init` 与 handleApi 保持零改动（REQ-20261007-001 路由外置先例）。

## 边界（本单不做）

- CLI `atb init` 的降级同口径提示：降级后 CLI 初始化不再失败（阻塞已解除），但其「Git 工作流已就绪：当前分支 dev」固定提示行在降级场景下不准确——该行位于 `atb.mjs` main() 巨函数（约 2100 行、上千分支）内，任何改动都会把整个 main 拖进覆盖率铁律的 100% 门槛，需先做结构拆分（独立工程单）。误导仅限「git 失败 + 用 CLI 初始化」场景的一次性提示，面板（主入口）不受影响。
- 原始 git stderr（如 `Permission denied`）不进前端 toast——恢复指引已可行动，细节保留在服务端回调通道与终端。

## 验收标准

1. 模拟 git init 失败（非法 `.git` 文件阻断 / 只读目录）时 `core.initData` 不抛错、看板数据目录完整创建、`onGitWorkflowError` 回调收到含 `git init` 的错误；只读根目录的 fs 真实失败仍抛出（不吞真实失败）；
2. `gitReadinessOf` 纯规则三态正确：dev 仓库就绪、仓库非 dev 分支指引设置页、非 git（含空载荷）指引环境排查；
3. `gitWorkflowReview`/`initProject` 分支矩阵（就绪/未就绪/通道失败/切换/早退/失败透传）全部覆盖；
4. i18n：静态键「路径必须是绝对路径」同步 EN；动态键「⚠ Git 工作流未就绪：◇」入 EN_DYNAMIC；i18n 卡点测试通过；
5. `npm test` 全量通过；新增/修改函数分支覆盖率以 istanbul 实测（报告见 test-report）。

## 关联

- BUG-20261014-001（同机用户先撞上的前端路径校验误拦，已一并修复）；
- REQ-20260911-009 的「不做静默降级」口径在本单收窄为「git 可用时初始化后必须落在 dev；git 环境性失败时降级并显式告知」——依据是系统其余链路（autoCommitForRun / workingTreeSnapshot / captureManualTreeSnapshot / commitItemCreation）均已存在「非 git 项目跳过」降级口径，初始化是唯一硬门槛。
