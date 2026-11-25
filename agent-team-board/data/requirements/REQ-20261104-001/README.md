# REQ-20261104-001 插件分发时需要过滤插 scripts/tests/ 等目录

- 创建：2026-11-04T08:38:38.584Z

## 背景

本仓库本身是一个插件产品。`atb pack <输出目录>` 会把整个仓库拷贝成一份插件分发产物，供 ZCode / Codex 双宿主按各自官方插件机制安装使用（skills、commands、hooks、scripts 等随包）。为了让产物干净，打包实现（scripts/lib/plugin-pack.mjs，REQ-20260916-007 建立）已经维护了一份排除清单：看板数据 `agent-team-board/`、根 `AGENTS.md`、`node_modules/`、`electron/`、`output/`、`dist/`、`coverage/`、`.git` 与日志文件不进包；skills 完整随包；打包完成后还会自检产物里没有混入这些路径。

仓库的开发期测试代码集中在 `scripts/tests/`（Node 内置 test runner 的用例、夹具与测试辅助）。这些文件只在本仓库开发时使用，与插件安装、运行无关——插件的运行入口是 `scripts/atb.mjs` 及其 `scripts/lib`、`scripts/web` 等生产代码。当前排除清单没有覆盖 `scripts/tests/`，`atb pack` 会把它原样拷进分发包。

## 痛点

- 分发产物混入开发测试代码：使用方拿到的插件包里有开发测试文件与夹具，包体积无谓变大；这些文件对安装和运行没有任何作用，还容易让使用方误以为需要保留或执行它们。
- 分发口径不一致：同为开发期产物，`coverage/` 已按「开发产物不进包」的口径排除（REQ-20261031-004），而体量更大的 `scripts/tests/` 仍然进包，每次打包都在重复同一个口径漏洞。

希望的结果：`atb pack` 的产物不再包含 `scripts/tests/`，开发测试代码只留在仓库里。

## 规格

以下规格从「分发产物不应包含开发测试代码」推导。SPEC-01 是标题明确要求的核心范围；标题中「等目录」除 `scripts/tests/` 外还包含哪些未见用户逐项确认，扩展候选见「待确认范围」，不属于本轮验收。

### 正常流程

1. **SPEC-01 打包排除开发测试目录**：前置条件——插件根为当前仓库，输出目录为空且不在插件根内（既有规则不变）。插件根下存在 `scripts/tests/`（含 `bin/`、`config/`、`export/`、`lib/`、`ui/` 等全部子目录与文件）时执行 `atb pack <输出目录>`，打包成功（退出码 0），产物中不存在 `scripts/tests/`——该目录整棵不进包。
2. **SPEC-01 生产文件不受影响**：`scripts/` 下的生产文件（`scripts/atb.mjs`、`scripts/lib/`、`scripts/web/`、`scripts/server.mjs` 等）照常随包且内容逐字节一致；skills 完整随包与其余既有排除项（`agent-team-board/`、`AGENTS.md`、`node_modules/`、`electron/`、`output/`、`dist/`、`coverage/`、`.git`、日志）的口径不变。
3. **SPEC-03 排除结果可观察**：pack 成功输出的「排除：」清单中能看到 `scripts/tests` 被排除，并以路径形式（`scripts/tests`）呈现，与别处同名 `tests` 目录区分。
4. **SPEC-03 自校验兜底**：打包完成后的产物自检把 `scripts/tests` 视为违禁路径——若因实现缺陷混入产物，打包应报自校验失败退出，而不是静默通过。

### 异常流程

1. **SPEC-02 同名目录不误伤**：排除范围仅限插件根相对路径 `scripts/tests`。其他位置的同名 `tests` 目录（如 `skills/<技能>/tests/`、`commands/tests/`）不属于排除对象，应照常随包；若产物缺失这些文件，视为实现缺陷。
2. **SPEC-02 目录缺失不报错**：插件根下没有 `scripts/tests/` 时（例如其他项目树复用打包逻辑），打包正常完成，不因缺失该目录报错，「排除：」清单相应不含该项。
3. **既有拒绝行为不变**：输出目录非空 → 拒绝打包并说明，原有文件不动；输出目录位于插件根内 → 拒绝。这些行为不因本需求改变。

### 待确认建议（不属于本轮验收）

标题「等目录」的其余成员未经用户确认，以下开发期内容目前会进包，是否一并排除等待人工拍板后再扩展，本单不实现、不预设：

- IDE / 多宿主开发工作区目录：`.idea/`、`.vscode/`、`.claude/`、`.codex/`、`.trae/`、`.zcode/`
- 开发期杂项：`eslint.config.mjs`（lint 配置）、`.npmrc`、`package-lock.json`、各处 `.DS_Store`

### 验收条件

- [ ] SC-01 内存插件树打包：`scripts/tests/` 全部子目录与文件不进包；`scripts/` 生产文件与 skills 内容逐字节保留；「排除：」清单以 `scripts/tests` 路径形式列出（对应 SPEC-01、SPEC-03）。
- [ ] SC-02 同名目录与缺失场景：`skills/<技能>/tests/`、`commands/tests/` 照常随包且内容不变；无 `scripts/tests/` 的插件树打包成功不报错（对应 SPEC-02）。
- [ ] SC-03 真实插件根打包：产物中不存在 `scripts/tests`；`scripts/atb.mjs`、`scripts/lib/`、`scripts/web/`、skills 完整在包；既有排除项仍不进包（对应 SPEC-01）。

### 与既有实现的衔接（供开发参考）

- 排除判定当前集中在 `scripts/lib/plugin-pack.mjs` 的 `f_PACK_EXCLUDES`（仅匹配插件根第一段名称）与 `f_isExcludedAnywhere`；`scripts/tests` 是第二层路径，需要按插件根相对路径匹配，拷贝与自校验（`f_verifyPack`）两处口径需同步。
- `atb pack` 的帮助文案（scripts/atb.mjs 内 pack 分支）与产物输出的排除清单（`excludedNames`）应同步体现新排除项；文案改动只涉及 CLI 输出字符串，不涉及 web 界面 i18n。

### 界面与执行边界

本单只改变命令行打包产物与输出提示，不改变产品网页布局、控件或交互。成功输出继续显示目标目录和打包统计，并明确列出已排除路径；已有拒绝情形继续用非零退出码和可读错误说明原因。测试与依赖均沿用项目现有装配，本轮分析不修改生产实现。

#### 界面展示

[打开打包交互演示](./ui-demo.html)。演示左侧展示插件输入文件树，右侧展示打包反馈和输出树，顶部可切换有无测试目录、合法同名目录及输出非空场景。点击“执行打包”先显示加载状态，点击“完成本次打包”后显示成功或失败；“清空演示”回到未执行空态。成功反馈列出排除的 scripts/tests 并保留生产文件；非空输出失败时保留原有文件。此演示用于审阅终端输出和产物变化，不是新增产品网页入口，不执行真实文件操作。
