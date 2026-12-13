# 测试用例 — REQ-20261213-005 检视报告将 JSON、YAML 和 TOML 文件纳入配置变更

> TDD 流程：本文件登记的用例是本单新行为（四类扩展名归入「配置变更」）的红灯用例，
> 当前未实现、断言红灯是预期；开发按 README 规格实现后跑绿。护栏行为（现有识别、
> 依赖检查等不回归的口径）并入 SPEC-02 的用例断言，不单独登记护栏用例。

## 用例统计

- 总用例数：4（全部为真实行为用例——走真实看板「代码检视」生成管线与内存 Git 关联提交的黑盒用例；无占位、无未实现桩）。
- 当前结果：4 例红灯（`AssertionError`，均失败在「新扩展名文件未进配置变更清单」这一特性缺口上）；红灯是本单未实现行为的开发输入，不是装配或加载错误。

| 规格维度 | 用例编号 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| SPEC-01 四类扩展名归入配置变更（汇总 + 逐笔、状态与行级差异） | SC-01、SC-02 | 2 | `scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` / `testConfigExtensionsClassifiedAsConfig`、`testConfigExtensionModifyAndDelete` |
| SPEC-02 现有配置识别与 package.json 检查保留 | SC-03 | 1 | 同文件 / `testExistingConfigRecognitionPreserved` |
| SPEC-03 检视范围边界不变 | SC-04 | 1 | 同文件 / `testBoardDataAndUncommittedExcluded` |

- 用例影响与变更说明：本轮全部为新增（本单新行为），无既有用例修改或删除。核查范围：`scripts/tests/ui/requirements/` 下全部既有检视报告用例（per-commit-req-20261201-002、commit-filter-direction-bug-20261202-032、report-summary-ok-marks-req-20261211-008 等）——它们提交的配置只有 `eslint.config.mjs` 等现有识别形态，断言不依赖「新扩展名不在配置变更」，本单实现后不受影响，故无受影响既有用例。
- 本轮执行命令：`node --test scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs`（限定本单文件；开发验证另跑 `npm run lint` 与本单关联用例）。

## 具体用例

### SPEC-01 四类扩展名归入配置变更

规格原文：四类扩展名归入配置变更：关联提交中新增、修改或删除的文件，路径以 `.json`、`.yaml`、`.yml` 或 `.toml` 结尾的（小写后缀，与现有 `*.config.*` 识别同口径），凡在检视范围内（边界见 SPEC-03）都归入「配置变更」分类——汇总视图：摘要行「配置变更」计数（新增 N · 修改 M · 删除 K，逐笔口径）与界面数据载荷的配置文件清单（含文件净状态 新增/修改/删除 与行级差异）都包含这些文件；逐笔视图：「详情」弹层的逐笔清单与落盘 `dev-changes.md` 的「配置变更」小节都包含，按该笔相对父版本展示行级差异——新增文件展示新增行，修改文件展示删改行，删除文件展示被删内容。

#### 正常流程

##### SC-01 四种扩展名新增进配置变更（汇总与逐笔）

- 对应规格：SPEC-01（新增形态）。
- 前置数据：内存仓库种子 package.json；一笔含单号提交新增 `config/app-settings.json`、`deploy/ci.yaml`、`deploy/pipeline.yml`、`build/Cargo.toml`（内容为多行真实配置形状，非单行短语）。
- 真实入口操作：条目详情基本信息点「代码检视」生成报告，读界面数据载荷（dev-changes-json 围栏）、落盘 `dev-changes.md`「配置变更」小节、摘要区「配置变更」行与「详情」弹层。
- 明确预期：四条路径进入汇总配置清单（JSON 状态「新增文件」、行级差异含新增行内容）与逐笔清单（该笔状态「新增文件」、`lines.added` 含该笔新增行）；落盘小节列出四条路径与新增内容；摘要行计数「新增 4 · 修改 0 · 删除 0」；详情弹层可见四条路径。
- 独立观测：载荷与落盘报告是独立于页面渲染的持久化事实；输入事实另以 `git.i_isCommitted` 核对提交树。
- 实际文件/方法：`scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs` / `testConfigExtensionsClassifiedAsConfig`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs",
  "method": "testConfigExtensionsClassifiedAsConfig"
}
```

#### 异常流程

##### SC-02 JSON 修改与 TOML 删除同进配置变更

- 对应规格：SPEC-01（修改与删除形态）。
- 前置数据：仓库种子（基线提交）已有 `config/app-settings.json` 与 `build/tools.toml`；一笔含单号提交修改 JSON（改值并新增一行）、删除 TOML。
- 真实入口操作：同 SC-01 从基本信息「代码检视」生成报告。
- 明确预期：JSON 净状态「修改文件」且行级差异同时含被删旧值与替换新值；TOML 净状态「删除文件」且行级差异为被删内容、无新增行；逐笔清单同时含两者（删除文件状态「删除文件」、`lines.removed` 含被删行）；落盘小节列出两个文件与被删内容；摘要行计数「新增 0 · 修改 1 · 删除 1」。
- 独立观测：载荷与落盘小节；输入事实以提交树核对（修改后文件在树、被删文件不在）。
- 实际文件/方法：同文件 / `testConfigExtensionModifyAndDelete`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs",
  "method": "testConfigExtensionModifyAndDelete"
}
```

### SPEC-02 现有配置识别与 package.json 检查保留

规格原文：现有配置识别与 package.json 检查保留：`eslint.config.mjs`、`.gitignore`、`hooks/` 下文件、`*.config.(mjs|js|cjs)` 照旧归入配置变更；根目录 `package.json` / `package-lock.json` 维持现有依赖明细与入口字段检查，不因扩展名再归入配置文件清单（依赖明细以一个 package.json 特殊项并入配置变更，现状口径）；子目录同名 `package.json` 按普通配置文件处理（归入配置变更，不做依赖解析）。

#### 正常流程

##### SC-03 现有配置识别与 package.json 检查保留（混合提交）

- 对应规格：SPEC-02；并交叉验证 SPEC-01（新扩展名在混合提交中同样归入）。
- 前置数据：种子已有 `eslint.config.mjs` 与含依赖、bin 的根 `package.json`；一笔含单号提交同时修改 eslint.config.mjs、修改根 package.json（新增依赖 diff@9.0.0 + 改 bin 指向）、新增 `deploy/extra.yml`、新增子目录 `tools/package.json`。
- 真实入口操作：同前从基本信息「代码检视」生成报告，读载荷与摘要行。
- 明确预期：eslint.config.mjs 照旧归配置变更（状态「修改文件」）；根 package.json 不出现在配置文件清单，而依赖明细含新增依赖（diff@9.0.0，dependencies 段）、入口字段登记 `"bin"` 变更；子目录 package.json 与 extra.yml 按普通配置归入（状态「新增文件」）；逐笔清单含 eslint.config.mjs 与 package.json 依赖特殊项（deps.added 含 diff）；摘要行计数「新增 2 · 修改 2 · 删除 0」（依赖特殊项恒为修改）。
- 独立观测：payload 的 config / deps / entryFields / timeline 各面相互独立，不靠单一返回字段自证。
- 实际文件/方法：同文件 / `testExistingConfigRecognitionPreserved`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs",
  "method": "testExistingConfigRecognitionPreserved"
}
```

### SPEC-03 检视范围边界不变

规格原文：检视范围边界不变：看板数据目录（`agent-team-board/` 下的文件，条目说明文档除外）不因新扩展名进「配置变更」——条目目录内的四类扩展名文件（如附件 JSON）维持「看板数据不入代码变更分类」现状；未进入检视提交范围的文件（含未提交的工作区改动）不进报告；已由 `.gitignore` 排除的运行数据（`agent-team-board/runtime/`）本就不进提交范围，行为不变。

#### 正常流程

##### SC-04 看板数据目录与未提交文件不进配置变更

- 对应规格：SPEC-03。
- 前置数据：一笔含单号提交同时新增项目配置 `config/real.json` 与条目附件 `agent-team-board/data/requirements/<单号>/attachments/extra.json`；另写入 `config/draft.toml` 但不暂存不提交。
- 真实入口操作：同前从基本信息「代码检视」生成报告，读载荷、逐笔清单与落盘小节。
- 明确预期：汇总配置清单含 `config/real.json`、不含附件 JSON 与未提交文件；逐笔清单只含 `config/real.json`；落盘「配置变更」小节不含 `extra.json` 与 `draft.toml`。
- 独立观测：输入事实以提交树核对（draft.toml 不在树、附件在树），输出以载荷、逐笔与落盘小节三面核对。
- 实际文件/方法：同文件 / `testBoardDataAndUncommittedExcluded`。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/config-classify-req-20261213-005.test.mjs",
  "method": "testBoardDataAndUncommittedExcluded"
}
```

## 未覆盖范围

- 运行数据（`agent-team-board/runtime/`）：由根 `.gitignore` 排除、不会进入任何提交，检视报告只读提交范围，该类文件天然不出现在报告中；为覆盖而把它强行提交反而违背项目规则，故不设用例（README SPEC-03 以规格表述该边界）。
- 大写扩展名（如 `.JSON`、`.Yaml`）：规格明确仅匹配小写后缀，与现有 `*.config.*` 识别同口径；「大写不归入」是现状即满足的护栏口径，按登记合同护栏用例不登记进条目用例。
