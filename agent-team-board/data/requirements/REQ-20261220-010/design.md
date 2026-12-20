# 设计 — REQ-20261220-010 发布模块的发布前检查需要检查当前目录是否有未提交的非条目文档

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

一键发布第④步「检查 dev 是干净的」与第⑦步合并前复核共用 `scripts/lib/release-stability.mjs` 的 `i_assertDevClean(dataDir, root)`，目前只做两件事：条目状态判定（`f_unstableReasons`）与在途 AI 任务判定（`f_inFlightTasks`）。项目根工作区是否有未提交的非条目文档完全不看；而收口三分法允许未提交的根文档留在主仓差异里，发布（dev 合并进 main）不会带上它们，风险在发布后才暴露。

## 方案

改动集中在 `scripts/lib/release-stability.mjs` 的 `i_assertDevClean` 单一入口，两个调用点（第④步 `f_devCleanStep`、第⑦步 `f_mergeStep` 的合并前复核）自动获得同一口径，无需各自修改。

1. **取工作区状态**：经 lite-child_process 命令边界（与 `build-publish.mjs` 的 `f_git` 同一 `git` 命令面，测试用内存 Git 可执行）在 `root` 运行 `git status --porcelain -uall`，超时沿用模块内既有上限量级（60 秒，与 `f_mergeStep` 内的 `rev-parse` 一致）。
2. **非 git / 取不到即跳过（SPEC-04）**：命令退出码非 0、超时或被信号打断（对齐 `f_gitUnknown` 的判定形态）时返回「无法检查」结论，不产生阻塞项；非 git 仓库 `status` 本身退出码非 0，同一分支覆盖。
3. **过滤条目目录（SPEC-02）**：porcelain 每行路径去掉引号与 `XY` 状态码后，判断相对 `root` 的 posix 形式路径是否落在 `agent-team-board/data/requirements/<编号>/` 或 `agent-team-board/data/bugs/<编号>/` 之内（前缀匹配；板根相对目录沿用 `core-base.mjs` 的 `i_BOARD_REL_DIR` 常量，不散落字符串字面量）。`runtime/` 已在 .gitignore，porcelain 不会出现，无需额外排除。
4. **组装阻塞项（SPEC-01 / SPEC-05）**：剩余路径按 porcelain 顺序生成「未提交的非条目文档/文件 <路径>」文案，最多点名 10 个、超出以「等 N 个」收尾；与既有条目、在途任务阻塞项合并进同一条「dev 不干净，暂不能发布（N 项）」错误。
5. **通过时 detail（SPEC-02）**：无阻塞时在既有返回文案「无进行中条目与在途 AI 任务」后追加「；无非条目的未提交文档」（跳过场景追加「；未能检查未提交文档（非 git 仓库或 git 不可用）」）。

### 不做的事

- 不区分「文档」与「源码」：凡不在条目目录内的未提交路径一律点名，避免维护文件类型白名单（标题里的「非条目文档」按「非条目的工作区文件」口径落地）。
- 不自动提交、不自动暂存任何文件；只拦截并点名，处理权留给人。
- 不改 `f_unstableReasons`：版本稳定性判定（自动创建发布检查需求的触发面）保持只看条目状态，不引入工作区状态——工作区随时会变，驱动稳定性重判会频繁抖动。

**开源选型（REQ-20260909-015）**：本单不引入任何新依赖；git 状态读取用现有命令边界，无成熟开源库需要引入。

## 风险与边界

- **既有测试夹具的未跟踪条目文档**：`release-run-steps-req-20261215-004.test.mjs` 等用例的种子条目文档未提交进内存 Git，属条目目录豁免范围，既有用例预期不受影响；已按被测入口反查调用 `i_assertDevClean` 的测试文件（`release-run-steps-req-20261215-004.test.mjs`、`release-check-auto-accept-req-20261218-013.test.mjs` 及本单新用例），夹具里的脏路径均在条目目录或被 gitignore，无受影响用例需修订。
- **性能**：`status --porcelain -uall` 在大仓库上可能略慢，发布流程本身串行执行十三步，每次发布最多执行两次（第④步与第⑦步），可接受。
- **点名字数**：脏文件极多时错误信息按 10 个截断 + 总数，控制在既有错误信息 600 字截断口径内。
