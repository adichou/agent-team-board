# REQ-20261203-001 测试复验按文件类型选择运行器：支持 Swift Testing / XCTest 与 Python，不再对非 JS 用例执行 node --test

- 状态：submitted（待人工接受）
- 创建：2026-12-03T02:30:01.834Z
- 发现来源：cam-media-man 项目 REQ-20261021-001 收口时在「待人工确认提交」卡住（详见「背景」的复现记录）

## 背景

看板在「开发收口提交不完整」时会把条目挂起为「待人工确认提交」。人工在 Status Board 任务页处理时有两种操作会运行测试（REQ-20261110-002 起只跑本单涉及的用例）：

- **重新核验**：`scripts/lib/confirm-store.mjs` 的 `i_verifyCommitConfirm`；
- **确认并继续**：同文件的 `i_confirmCommitContinue`，测试通过才恢复队列。

两处都调用 `i_runProjectTestsAsync`，实际命令固定是 `node --test <涉及用例文件…>`。「涉及用例」的判定（`f_involvedTestFiles`）取自两路：提交消息带本单号的提交所触及的测试文件，以及仍留在工作区的本单候选路径。这里「测试文件」的口径是仓库根相对路径以 `scripts/tests/` 开头（`scripts/lib/commit-store.mjs` 的 `i_TEST_PATH_PREFIX`）。

除了确认闭环，单用例运行（`scripts/lib/case-run.mjs`）同样固定用 `node --test --test-name-pattern`。

看板本身是 Node 项目，所以这套口径在本仓库自用没问题。但看板也用来管理其他技术栈的项目，例如 Xcode 工程 cam-media-man（Swift 为主，`scripts/tests/` 下另有一个 Python 回归脚本）。

### 复现记录（2026-12-03，cam-media-man，条目 REQ-20261021-001）

1. 该单收口提交的 test 组包含 `scripts/tests/test_folder_localization.py`（一个 Python 脚本，内部用 swiftc 编译生产代码后跑 XCTest）。
2. 人工点「确认并继续」，核验未通过，原因是：`测试未通过（node --test scripts/tests/test_folder_localization.py 退出码 1）：提交后内容验证失败`。
3. 同一脚本用正确方式运行是通过的：`python3 scripts/tests/test_folder_localization.py` 退出码 0，5 个用例全部通过。
4. Node 实际报的是 `SyntaxError: Unexpected string`（把 Python 源码当 JavaScript 解析）。
5. 因为复验范围取自 git 历史，这个文件只要在该单的提交里，之后每次确认都会重复失败；看板与 CLI 都没有跳过或替换测试命令的入口。

## 痛点

- **非 Node 项目的条目确认永远过不去**：本单提交过任何非 JS 测试文件，「确认并继续」就会以退出码 1 失败。内容其实已经全部入库，条目却一直停在「待人工确认提交」。
- **挂起有连带影响**：挂起期间批量开发通道有防呆判断（`scripts/lib/batch.mjs` 的 `i_waitingDevelopConfirms`），项目级取单会受影响；要解开只能改项目的测试目录去迁就工具，或修工具。
- **Swift 测试目前根本不在复验范围内**：Xcode 工程的测试通常放在 `Tests/`、`<目标名>Tests/` 或 SwiftPM 的 `Tests/<包名>/` 下，不在 `scripts/tests/`，既不会被收口分到 test 组，也不会被复验执行。随着看板管理 Swift 项目变多，「确认后内容是否完好」这一步对 Swift 单实际上是空的。
- **用例进度也无法识别**：看板靠解析 TAP 输出逐条上报用例进度，Swift Testing / XCTest 与 Python 的输出格式不同，即使换了运行器，现有的进度识别也读不出用例。

期望的结果：复验时按文件类型选对运行器，Swift 与 Python 的本单用例能真实执行并据实判定；判定不了的情况如实说明，不再出现「用错工具执行后报失败」的假结论。

## 规格

以下为登记时的草案，接受后由完善阶段补齐用例与细节。2026-12-03 人工已拍板三处取舍：测试目录「自动推断 + 回退声明」兼有、复验可自动启动模拟器、`atb report` 记录 scheme / destination 算在本单范围；对应内容已写进各项规格。

### 正常流程

#### SPEC-01 测试文件的识别不再只看 `scripts/tests/`

收口分组与复验范围所用的「测试文件」判定，需要能认出其他技术栈的测试位置。至少覆盖：

- 现有口径：仓库根相对路径以 `scripts/tests/` 开头（本仓库与 Node 项目，行为不变）；
- SwiftPM：`Package.swift` 所在目录下的 `Tests/<目标名>/`；
- Xcode 工程：`.xcodeproj` / `.xcworkspace` 中 product type 为 unit-test / UI-test 的 target 所含的源文件（含同步目录组 `PBXFileSystemSynchronizedRootGroup`）。

识别方式为两者兼有（2026-12-03 人工确认）：先尝试解析工程文件自动推断；推断不出或推断结果不唯一时，回退到项目在看板任务设置里的声明（测试目录、测试 target、运行命令）。两者都没有时按 SPEC-05 如实说明，不猜。

声明入口放在 Status Board 任务页的项目设置分区，与「批量任务」分区并列；字段、保存方式与界面布局在完善阶段给出。

#### SPEC-02 按文件类型选择运行器

复验执行前把涉及文件按类型分组，各组用各自的运行器：

| 文件类型 | 运行器 | 单文件/单用例定位方式 |
| --- | --- | --- |
| `.mjs` / `.js` / `.cjs`（现状） | `node --test <文件…>` | 不变 |
| Swift Testing / XCTest（Xcode 工程） | `xcodebuild test -only-testing:<Target>/<套件>/<用例>` | 按 target 与文件内 suite 归并 |
| Swift Testing / XCTest（SwiftPM） | `swift test --filter <表达式>` | 同上 |
| `.py` | `python3 <文件>`；文件内使用 unittest 时可用 `python3 -m unittest <文件.用例>` | 按文件 |

验收要点：

- 每组记录实际执行的命令（结果对象的 `cmd`），多组时能看出每组各自的命令与退出码；
- 退出码为 0 才算通过，非 0 时失败文案写明是哪一组、哪条命令；
- 现有结果对象结构（`cmd` / `exitCode` / `ok` / `tail` / `skipped`）对调用方保持兼容，看板展示与 i18n 文案同步中英文；
- 本仓库自身的 `npm test` 口径与现有用例行为不变。

#### SPEC-03 Swift 复验的目标与模拟器选择

Xcode 工程的测试需要 scheme 与 destination。

- 优先使用本单上报时记录的 scheme / destination：`atb report` 新增 `--scheme`、`--destination` 两个可选参数，写入 test-report 与运行账本，复验从账本读取（在本单范围内，2026-12-03 人工确认）。两者都缺省时继续按下面的顺序推断；
- 没有记录时：只有一个含测试的 scheme 就用它；多个时回退到项目声明（SPEC-01）；仍无法确定则如实报「无法确定 scheme」并提示如何声明，不猜；
- destination 默认取当前已启动的 iOS 模拟器，没有已启动的则取首个可用的 iPhone 模拟器；macOS 目标用 `platform=macOS`。

复验允许自动启动模拟器（2026-12-03 人工确认）：需要 iOS 模拟器而没有已启动的时，复验自行启动所选模拟器。「未经要求不启动模拟器」只约束开发 Agent，人工点「重新核验 / 确认并继续」视为明确要求。测试结束后不主动关闭模拟器（草案默认，完善阶段可调整）。

#### SPEC-04 用例进度识别

看板确认过程的用例进度（`onTestCase` 旁路）需要能识别 Swift Testing 与 XCTest 的输出（`xcodebuild` 的 `Test Case '-[Target.Suite test]' started/passed/failed` 行，以及 `swift test` 的 `✔/✘` 行）和 Python unittest 的 `... ok` / `FAILED` 行。识别不了的格式不伪造用例条数，只给出整体结论。

### 异常流程

#### SPEC-05 无法识别或无法执行的文件

- 自动推断与项目声明都给不出测试目录：涉及的 Swift 文件无法归到任何 target，按「无法执行」处理，失败文案提示到项目设置声明；
- 文件类型在分组表之外（按「跳过并说明」处理）：复验不执行它，结果里列出被跳过的文件与原因，整体不因此判失败，也不判通过后隐瞒；
- 运行器不存在（例如机器上没有 `xcodebuild`、`swift`、`python3`）：该组判失败，失败文案指出缺少的命令，提示安装或人工在终端执行；
- 编译失败、测试崩溃、超时：按现有口径判失败，保留输出尾部作为证据；超时与进程组终止沿用现有实现（BUG-20260918-004、BUG-20260922-005 的口径不变）。

#### SPEC-06 现有行为保持

- 本仓库及其他 Node 项目的确认闭环，命令、结果结构、看板展示与 i18n 均与现在一致；
- `i_TEST_PATH_PREFIX` 仍决定收口时 test 组与业务组的划分；SPEC-01 若扩大了「测试文件」范围，收口分组随之变化的部分需要在 design 里写明，并以本仓库现状为回归基线。

### 验收条件

- [ ] 在一个含 Python 测试文件的项目里，对本单提交过的 `.py` 用例复验时以 Python 运行，通过则确认成功，失败文案指向 Python 命令；
- [ ] 在 Xcode 工程里，本单提交过的 Swift 测试文件能被识别为测试文件，复验时以 `xcodebuild test -only-testing:` 执行并据实判定；
- [ ] 在 SwiftPM 包里，同上，以 `swift test --filter` 执行；
- [ ] Node 项目的复验命令与结果和现在一致，本仓库 `npm test` 全量通过；
- [ ] 自动推断不出测试目录时，使用项目在看板设置里的声明；两者都没有时给出明确提示；
- [ ] `atb report --scheme` / `--destination` 记录的值被复验采用；未记录时按推断顺序选择，无法确定时如实说明；
- [ ] 需要时复验能自动启动 iOS 模拟器并完成测试；
- [ ] 运行器缺失、scheme 无法确定、格式无法识别三种情况各有明确文案，不出现假失败或假通过；
- [ ] 看板新增文案中英文同步。

## 关联

- REQ-20261110-002：确认闭环只跑本单涉及用例（本单在其之上扩展运行器）；
- REQ-20261101-001：JS 单用例真实运行（`case-run.mjs`，同样写死 Node）；
- cam-media-man 项目 REQ-20261021-001：发现本问题的条目。
