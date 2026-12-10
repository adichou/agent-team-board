# 测试用例 — REQ-20261104-001 插件分发排除开发测试目录

## 用例统计

本轮登记 **2 个待实现行为用例**，均为实际 CLI 黑盒断言红灯，无占位、跳过或待办。关联运行共 5 例，另 3 例为既有绿灯护栏，仅保留执行，不登记为新行为。开发前后用例数量不因本轮增强断言而增加；本轮修改 1 例，新增 0 例、删除 0 例。

| 规格维度 | 登记用例 | 数量 | 实际文件与方法 |
| --- | --- | --- | --- |
| SPEC-01 排除测试并保留生产文件；关联 SPEC-03 排除清单 | SC-01 | 1 | `scripts/tests/bin/commands/plugin-pack-req-20261104-001.test.mjs` / `test_Agent_打包排除scripts_tests目录并保留生产文件` |
| SPEC-01 真实插件树上的排除与保留 | SC-03 | 1 | `scripts/tests/bin/commands/plugin-pack.test.mjs` / `test_Agent_打包插件并验证分发内容` |

### 既有用例影响与修订依据

先核查实际输入和断言，再作以下修订。用户确认的是排除插件根的 `scripts/tests`，不是排除所有同名目录；其他候选目录尚未确认，不扩展测试预期。

| 编号与名称 | 实际文件/方法 | 规格变化及输入、预期影响 | 本轮动作及原因 |
| --- | --- | --- | --- |
| SC-01 内存插件树排除测试并保留生产文件 | `plugin-pack-req-20261104-001.test.mjs` / `test_Agent_打包排除scripts_tests目录并保留生产文件` | 输入不变，生产文件应逐字节保留；既有仅逐字节检查部分文件 | 修改：补齐所有生产种子文件的内容校验，目录排除和输出清单断言全部保留 |
| SC-03 真实插件树打包 | `plugin-pack.test.mjs` / `test_Agent_打包插件并验证分发内容` | 已按 SPEC-01 加入 `scripts/tests` 禁入断言及 `scripts/lib`、`scripts/web` 保留断言 | 保留此前分析修订，不削弱原有 skills、宿主清单及 README 内容断言 |
| 未登记护栏：同名目录/缺失目录 | `plugin-pack-req-20261104-001.test.mjs` / `test_Agent_打包不误伤同名tests目录且缺失不报错` | SPEC-02 不改变合法同名目录和缺失时的成功结果 | 保留；实际通过，不作为新行为红灯登记 |
| 未登记护栏：既有排除、非法输出 | `plugin-pack.test.mjs` / `test_Agent_对内存插件树执行打包排除规则`、`test_Agent_打包拒绝非空和插件根内的输出目录` | 旧排除项、非空输出拒绝和插件内输出拒绝不变 | 保留；实际通过，避免需求扩大排除范围或破坏原文件 |

两个文件均属 bin 分区，由 `package.json.bin.atb` 声明的 `scripts/atb.mjs` 驱动：`i_createMockAgent().run(['pack', ...])` 经 lite-child_process/lite-cmd-node 真实执行 CLI。内存树以 lite-fs 播种，lite-process 控制 cwd，finally 撤销门面；真实插件树场景复用 i_openBoard 的隔离环境，输出只落内存卷，不替换打包函数。

验证命令：`node --test scripts/tests/bin/commands/plugin-pack-req-20261104-001.test.mjs scripts/tests/bin/commands/plugin-pack.test.mjs`；静态扫描：`npm run lint`。分析阶段记录的红灯日志位置见 design.md；红灯预期为产物仍含 `scripts/tests`，不是装配失败。

**实现后的结果（2026-11-25 开发阶段）**：两个文件共 6 例全部通过——SC-01、SC-03 由红灯转绿，3 个既有护栏保持绿，另有开发阶段补充的 1 个护栏；`npm run lint` 退出码 0。

**开发阶段补充的护栏用例**：`test_Agent_打包帮助说明列出scripts_tests排除项`，在 `plugin-pack-req-20261104-001.test.mjs` 里。分析交接提到帮助文案要同步体现新排除项，但当时没有独立用例，开发时补上。它没有单独的红灯阶段，做了反向验证：把帮助文案里的新排除项拿掉，该例变红。它现在是绿灯，所以不用 code-ref-js 引用块登记，只在下方「护栏用例」里用文字说明。本轮新增 1 例，没有删除用例，没有改动既有断言。

未覆盖：SPEC-03 自校验失败分支没有独立用例；正常 CLI 不提供“拷贝结束后注入违禁文件”入口，不替换内部拷贝/校验函数伪造该分支。打包为同步本地操作，本单不增加取消、异步超时或并发契约。

## 具体用例

### SPEC-01 精确排除测试并保留生产文件

#### 正常流程

##### SC-01 内存插件树打包排除 scripts/tests 并保留生产文件

前置：内存插件树包含根 README、scripts 下生产入口/库/页面/服务、skills，以及 scripts/tests/bin、lib、fixtures、ui 中的测试文件。输出 `/mock/plugin-distribution` 起初不存在。

操作：从 Agent CLI 执行 `atb pack /mock/plugin-distribution`。预期：退出 0；独立读取输出树，文件集合恰好为生产集合，全部生产文件内容与输入一致；`scripts/tests` 不存在；命令排除清单以 `scripts/tests` 路径呈现。除输出树外不应改动源文件。关联 SPEC-03 清单可观察性。

```code-ref-js
{"path":"scripts/tests/bin/commands/plugin-pack-req-20261104-001.test.mjs","method":"test_Agent_打包排除scripts_tests目录并保留生产文件"}
```

##### SC-03 真实插件根打包产物不含 scripts/tests

前置：真实仓库源码可读，输出落隔离内存目录，输出起初不存在。操作：Agent 执行相同 pack CLI。预期：退出 0；输出树不含 `scripts/tests`，原有数据、依赖、Git、桌面和覆盖率产物排除保持；生产入口、库、页面、宿主清单和全部技能文件保留。技能内容逐文件与源码对照，README 语言资源沿用既有断言，不因本需求改变。

```code-ref-js
{"path":"scripts/tests/bin/commands/plugin-pack.test.mjs","method":"test_Agent_打包插件并验证分发内容"}
```

#### 异常流程

本单未改变的非空输出拒绝、插件根内部输出拒绝以及同名目录/缺失测试目录行为，保留在上述关联运行的护栏中，不登记重复红灯用例。自校验失败分支的未覆盖原因见统计部分。

### 护栏用例（开发阶段补充）

#### SC-04 帮助说明列出 scripts/tests

执行 `atb pack --help` 和 `atb --help`。预期两处都成功，并且 pack 的排除说明里都能看到 `scripts/tests`，与实际排除口径一致；说明文字里漏掉新排除项时该例失败。

文件：`scripts/tests/bin/commands/plugin-pack-req-20261104-001.test.mjs` · 方法：`test_Agent_打包帮助说明列出scripts_tests排除项`
