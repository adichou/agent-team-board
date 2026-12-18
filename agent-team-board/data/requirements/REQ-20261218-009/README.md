# REQ-20261218-009 废弃 MEIT（模拟环境）开关与技术栈白名单

- 状态：submitted（待人工接受）
- 创建：2026-12-17T17:26:28.520Z

## 背景

任务设置的「开发测试规范」数据分区里有两个开关：皮下 TDD 和 MEIT（模拟环境）。打开 MEIT 后，Agent 开发测试时用模拟库代替真实环境。

MEIT 设置里有一项“技术栈”，白名单只有 `node-js`（`scripts/lib/task-settings.mjs` 的 `MEIT_STACKS`），其他栈开启时直接报错拒绝。技术栈改由 ATB 自动识别（REQ-20261218-002）后，这一项已经没有意义；经确认，MEIT 开关整体废弃。

历史上还有一条配套链路：MEIT 开启前看板会调 `POST /api/development-testing/validate` 做库选择核验（唯一调用方是看板开发测试规范界面动作层的 `validateMockEnvironmentSelection`），`scripts/lib/development-testing.mjs` 是这条核验的服务端合同模块。MEIT 开关删除后，这条链路没有存在意义。

## 痛点

1. MEIT 的“技术栈”要人工选，且只允许 Node，与自动识别重复并冲突。
2. 开关占用设置界面空间，但实际只有一种合法取值。
3. 增栈指南还在教人扩展 `MEIT_STACKS` 白名单——照着做会扩一个即将废弃的白名单。

## 规格

### 正常流程

- **SPEC-01 设置数据废弃**：任务设置不再有 `developmentTesting.meit` 分区，`MEIT_STACKS` 白名单、`meit.stack` 与 `meit.library` 字段一并删除；`developmentTesting` 只剩 `subcutaneousTdd`。皮下 TDD 开关的读取、保存行为不变。
- **SPEC-02 校验随开关删除**：MEIT 开启前的库选择校验、库来源校验（`local` / `github`）、库地址与版本字段校验随开关删除；`POST /api/tasks/quality` 保存 `developmentTesting` 时不再做 MEIT 开启核验，也不再回填库核验结果。
- **SPEC-03 提示词同步**：`testing-policy.mjs` 生成的规范文档去掉「模拟环境（MEIT）：开 / 关」一行及其开启后的库说明子行（两处生成物：`docs/testing-policy.md` 正文与 AGENTS.md 托管区块）；皮下 TDD 的提示词行不变。
- **SPEC-04 界面动作层同步**：看板前端动作层去掉 MEIT 模型与接线（`scripts/web/actions/settings.mjs` 的 `meit` 模型字段、库选择核验动作、保存时拼进请求的 `meit` 字段、设置页打开时的 MEIT 并行加载），看板发出的保存请求不再携带 `meit` 字段。`scripts/web/i18n.js` 现状没有 MEIT 词条，删除后同样不得新增。
- **SPEC-07 撤销库选择核验接口**：`POST /api/development-testing/validate` 路由整体移除，不做兼容响应；`scripts/lib/development-testing.mjs` 校验模块随单删除。撤销后旧客户端向该路径发请求落入未匹配分支，收到标准 404，无特殊状态与字段。已有同类先例：`/api/eslint/settings` 随 REQ-20261031-001 代码规范去配置化整体移除。前后端同仓同版本分发，不存在独立发版的旧客户端。

### 异常流程

- **SPEC-05 兼容已保存的设置**：已保存的设置里仍有 `meit` 字段时，读取不报错，按废弃字段忽略；下一次保存设置后该字段不再写入。
- **SPEC-06 保存请求带 meit**：旧版界面发来的保存请求（`/api/tasks/quality` 或 `/api/tasks/settings` 通道）带 `meit` 字段时忽略该字段，其余字段照常保存，不报错。

### 托管文档与指南同步（人工已确认）

- **SPEC-08 同步清理面向用户的说明**：`testing-policy.mjs` 生成器去掉“模拟环境（MEIT）”行（两处，与 SPEC-03 同一改动）、AGENTS.md 托管区块模板与增栈指南 `skills/references/stack-support.md` 的 MEIT 说明（`MEIT_STACKS` 白名单句，技术栈承接方改写为自动识别）一并清理。已保存项目的托管文档（`docs/testing-policy.md`、AGENTS.md 托管区块）在下一次保存设置时更新，不做即时迁移——托管文档的更新机制就是保存设置时同步，即时迁移需新增一次性扫描所有已注册项目的写路径，超出本单范围且与“文档为保存时快照”的既有语义一致；提示词侧每次实时生成，删行即即时生效。

### 界面设计

#### 界面展示

看板「任务设置 → 开发测试规范」保留皮下 TDD 开关和本区保存操作。读取期间显示加载提示，读取失败时提供重试入口。开关改动后显示待保存状态；保存成功后确认已保存，保存失败时保留用户选择以便重试。布局与状态切换见 [交互演示](./ui-demo.html)。

## 验收标准

- [ ] 含 `meit` 字段的旧设置文件读取不报错，重新保存后字段消失（SPEC-01 / SPEC-05）
- [ ] 保存请求带 `meit` 字段时其余字段正常保存，请求不报错（SPEC-06）
- [ ] `POST /api/development-testing/validate` 返回标准 404，`development-testing.mjs` 模块删除（SPEC-07 / SPEC-02）
- [ ] `atb refine next` 与 `atb loop prompt` 输出不含 MEIT 一行，皮下 TDD 一行不变（SPEC-03）
- [ ] 看板发出的开发测试规范保存请求不再含 `meit` 字段；中英文下都不出现 MEIT 相关文案（SPEC-04）
- [ ] 增栈指南不再引用 `MEIT_STACKS`；保存设置后托管文档不再含 MEIT 行（SPEC-08）
- [ ] 相关现有用例更新后通过，i18n 测试通过

## 边界与分工

- 本单可独立于技术栈单文件接入的各单实施。
- 皮下 TDD 开关保持不变；`quality.enforceChangedBranch100` 开关与 `/api/tasks/quality` 路由（仅保存 quality 时）保持不变。
- 历史上 MEIT 相关的条目文档不改写；已保存项目的托管文档不做即时迁移（SPEC-08）。
