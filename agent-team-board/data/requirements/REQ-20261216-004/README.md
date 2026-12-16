# REQ-20261216-004 设置模块支持配置依赖库本地调试模式

- 状态：submitted（待人工接受）
- 创建：2026-12-15T23:55:40.259Z

## 背景

看板管理的项目（包括 ATB 本体自己）依赖一批生态内三方库：Node 项目在 package.json 里声明（如 litenvi-node、atb-eslint-plugin），SwiftPM 项目在 Package.swift 里声明（如 litenvi-swift）。当需要联调「还没发布到 npm / SwiftPM 仓库」的依赖代码时，要把项目里的依赖临时切到本地开发目录：

- Node 侧的手工口径已登记在本仓库 package.json 的「//」键里（REQ-20261106-003）：在项目根执行 `npm install --no-save ../litenvi-node ../atb-eslint-plugin`——只把链接装进 node_modules，清单与锁文件逐字节不变；恢复用 `npm ci` 或普通 `npm install`；登记里还写了本地目录要先装好自身依赖、链接只在执行命令的目录生效等一长串注意事项与核对方法（`ls -ld node_modules/<包名>` 看是否为符号链接）。
- SwiftPM 侧的机制是 `swift package edit <库名> --path <开发目录>` 临时联调、`swift package end-edit <库名>` 恢复（用户在条目描述中确认）。
- 依赖处于本地链接状态时，既有的依赖一致性防御预检（BUG-20261215-004，`scripts/lib/deps-consistency.mjs`）已把符号链接识别为「本地开发状态」豁免漂移核对，不会把调试态误报成版本漂移。
- 看板设置模块（任务设置 `runtime/tasks/settings.json` + 设置页左栏分区）已经是项目级开发配置的现有载体（并发度、测试运行器、V1/V2 模式、定时发布等分区都在这里）。

## 痛点

1. **切调试态全靠人工记命令、逐库手工执行**：哪个库在本地有开发目录要人工判断；`npm install --no-save` 的注意事项（先装好依赖、npm ci 后链接会被换回、怎么核对链接）靠人记；忘了某一库的命令或写错路径就要反复试错。
2. **Agent 没有可编程入口**：AI 开发需要未发布依赖的新能力时（例如 litenvi-node 加了新门面还没发版），只能请人手工操作或自行拼命令；操作结果（链接是否生效、清单锁文件是否被污染）也没有受控通道可核对。
3. **调试状态不可见、不可管理**：当前哪些库处于本地调试态，看板上没有任何展示；调试完忘记恢复，全量测试与发布验证就带着本地链接跑，验证结论会失真（链接指向的本地代码不在版本控制内）。

## 规格

统一约定：下文「项目」指看板当前管理的项目（设置与清单都按项目隔离）；「三方库」指项目清单声明的外部依赖包（npm 包 / SwiftPM 包）；「开发目录」指三方库父目录下与库名同名的本地检出目录；「栈」仅支持 js/ts（项目根有 package.json，走 npm）与 SwiftPM（项目根有 Package.swift，走 swift package 命令），xcode 工程暂不支持。「依赖清单」读取接口为 `GET /api/dep-debug/list`，返回 `{ stacks, xcodeOnly, deps }`——`stacks` 为检出的适用栈数组（`'node'`＝有 package.json、`'swiftpm'`＝有 Package.swift，都没有时为空数组）；`xcodeOnly` 为布尔（仅检出 .xcodeproj/.xcworkspace 工程而无 Package.swift 时 true）；`deps` 为逐库数组 `[{ name, stack, devDir, debug }]`（`devDir` 为开发目录绝对路径或 null，`debug` 为布尔；数组按清单分组内声明顺序，dependencies 先于 devDependencies、url 声明先于 path 声明）。开关动作接口为 `POST /api/dep-debug/toggle`（载荷 `{ name, on }`）：成功 200，失败非 200 且响应带人话说明。以上字段名为实现合同，用例按此断言。

- **SPEC-01 设置入口与布局**：设置页左栏「任务流程」之后新增「依赖库调试」分区（左栏按钮文案「依赖库调试」，面板容器 id="settings-deps"）。面板自上而下为：① 机制说明文字（写明 js/ts 用 `npm install --no-save` 本地联调、SwiftPM 用 `swift package edit` 临时联调、xcode 项目暂不支持）；② 「三方库父目录」配置行——文本输入框（id="depParentDir"，aria-label「三方库父目录」，支持绝对路径或项目根相对路径如 `../`，显示绝对路径）+ 该分区「保存」按钮（id="depSave"）+ 就近状态文字（id="depStatus"，role="status"，保存成功含「已保存」、失败显示服务端原因且已填值保留可改后重试）；③ 「依赖清单」区（id="depList"，带「刷新」按钮 id="depRefresh"）——打开面板与点「刷新」时按当前父目录实时识别并逐库一行展示：库名、栈标记（Node / SwiftPM）、开发目录识别结果（完整路径或「未识别到开发目录」）与该库调试开关（checkbox，aria-label「调试模式：<库名>」；未识别到开发目录或父目录未配置时禁用）。布局与交互形态见「界面展示」。
- **SPEC-02 任务设置 depDebug 分区：存储、缺省与校验**：任务设置（`runtime/tasks/settings.json`）新增 `depDebug` 分区 `{ "parentDir": "<三方库父目录，字符串，空串=未配置>", "deps": { "<库名>": true|false } }`（deps 只记各库调试开关，缺键＝从未操作过＝关闭；关闭保留 false 记录）；`GET /api/tasks/settings` 恒带出归一后的 depDebug 分区——从未保存与分区损坏（形态非法，如 parentDir 非字符串、deps 值非布尔）都按缺省 `{ parentDir: '', deps: {} }` 透出、不报错；保存走 `POST /api/tasks/settings` 的 depDebug 局部提交（子键缺省保値），parentDir 必须是字符串（显式空串视为清除）、deps 必须是「库名→布尔」对象，任一非法时保存整体拒绝（HTTP 400，说明指明 depDebug 与原因）、不落盘，其他分区不受影响。
- **SPEC-03 依赖清单识别（js/ts，package.json）**：项目根存在 package.json 时按 Node 栈列出依赖——取 `dependencies` 与 `devDependencies` 两个分组的包名（`file:` / `link:` 开头的本地路径写法不是三方库，排除；带作用域的包按完整名逐级目录识别，如 `<父目录>/@scope/name`）；父目录已配置时对每个包名识别开发目录：`<父目录>/<包名>` 存在且其下有 package.json 即识别为该库开发目录（展示完整路径），否则「未识别到开发目录」；父目录未配置时全部依赖显示未识别；识别结果每次现算、不落盘。
- **SPEC-04 依赖清单识别（SwiftPM）与 xcode 项目不支持**：项目根存在 Package.swift 时按 SwiftPM 栈解析依赖——剔除注释后扫描 `.package(url: ...)` 声明，库名取仓库地址末段并去掉 .git 后缀（按 SwiftPM 识别规则小写归一）；`.package(path: ...)` 本地路径声明已是本地目录、不列入清单；开发目录识别与 Node 栈同规则（`<父目录>/<库名>` 存在且其下有 Package.swift）；项目仅有 .xcodeproj / .xcworkspace 工程而无 Package.swift 时（xcode 项目）本单不支持——`stacks` 为空、`xcodeOnly` 为 true、清单为空并在面板展示「xcode 项目暂不支持依赖库本地调试」说明，不提供任何开关。
- **SPEC-05 打开调试模式（js/ts：npm install --no-save）**：对「在清单中、已识别到开发目录、当前关闭」的库打开调试模式（设置页开关或 Agent 接口）：先在项目根执行 `npm install --no-save <开发目录>`；命令成功（退出码 0）后该库开关落盘 true（`depDebug.deps.<库名>`），package.json 与 package-lock.json 逐字节不变（--no-save 口径），node_modules/<库名> 由 npm 换成指向开发目录的本地链接（本地代码改动即生效；链接态被既有依赖一致性预检豁免，BUG-20261215-004 口径）；执行失败（命令非 0）或前置不满足（库不在清单、父目录未配置、无开发目录）时动作以失败说明拒绝（含库名与原因），开关保持关闭、不产生半截状态。
- **SPEC-06 关闭调试模式（js/ts：npm install 恢复）**：对已开启调试的库关闭调试模式（设置页开关或 Agent 接口）：先在项目根执行 `npm install`（无参数，按清单与锁文件重装——仓库 package.json「//」登记的恢复口径，本地链接被换回 npm 安装版本）；命令成功后该库开关落盘 false，node_modules/<库名> 不再是指向开发目录的符号链接，package.json 与 package-lock.json 逐字节不变；执行失败时以失败说明拒绝，开关保持开启、不误报已恢复。
- **SPEC-07 调试模式开关（SwiftPM：swift package edit / end-edit）**：SwiftPM 库的调试开关走 swift package 临时联调——打开在项目根执行 `swift package edit <库名> --path <开发目录>`，关闭执行 `swift package end-edit <库名>`；命令成功后开关落盘 true / false（同 SPEC-05 / SPEC-06 口径），Package.swift 逐字节不变；失败拒绝不置位同 SPEC-05。
- **SPEC-08 Agent 接口（atb deps 命令）**：atb CLI 新增 deps 命令组供 Agent 查询与打开/关闭（命令须同步登记进看板命令注册表 scripts/lib/cli-registry.mjs，经注册表同步测试）：`atb deps list [--json]` 输出当前项目依赖清单与调试状态——文本形态逐库一行（库名、栈、开发目录有无、调试开/关），`--json` 输出与 `GET /api/dep-debug/list` 同构的 JSON；`atb deps debug <库名> --on|--off` 打开/关闭调试模式，与设置页开关同一通道（同一落盘、同一机制命令）——成功回显执行结果并以退出码 0 结束，失败（库不在清单、未识别开发目录、机制命令失败）输出人话原因并以非 0 退出码结束、设置不变。
- **SPEC-09 边界与幂等**：重复打开已开启的库、重复关闭已关闭的库按幂等处理（重跑机制命令或跳过皆可，最终「开关落盘状态 + node_modules 实际链接状态」一致、不报错）；父目录配置了不存在的路径时全部依赖未识别、开关禁用、不报错；项目既无 package.json 也无 Package.swift 也无 xcode 工程时清单为空（stacks 空数组、deps 空数组、xcodeOnly false）并提示未识别到 js/ts/swift 技术栈；从未保存 depDebug 分区的存量项目按全关缺省运行、行为不变。

### 界面设计

新分区沿用设置页既有左栏 + 单屏面板形态与现有样式（`.settings-nav` / `.settings-panel`、既有按钮与输入框风格），不新增主题：

- **布局**：面板自上而下为「机制说明」灰字段、「三方库父目录」配置行（输入框 + 保存 + 就近状态文字）、「依赖清单」区（刷新按钮 + 逐库行：库名与栈标记、识别结果路径或未识别说明、行尾调试开关）。
- **状态**：① 正常——父目录已配置、清单逐库展示识别结果，有开发目录的库开关可用；② 空/未配置——父目录为空或路径不存在，全部库显示「未识别到开发目录」、开关禁用，并提示先配置父目录；③ 加载——打开面板与刷新时清单区显示「正在加载依赖清单…」过渡态，完成后替换为清单；④ 失败——清单读取或开关动作失败时就近红字提示原因（如刷新失败、npm 安装失败），已展示内容保留、可重试；⑤ 不支持——xcode 项目显示「xcode 项目暂不支持依赖库本地调试」说明，无清单无开关。
- **交互**：开关点击即执行打开/关闭（动作进行中开关禁用防重复提交，完成后更新行内状态与就近状态文字）；保存父目录成功后就近提示「已保存」并自动刷新清单。

#### 界面展示

可交互演示见 [ui-demo.html](./ui-demo.html)（浏览器直接打开）：演示设置页「依赖库调试」面板——父目录配置行、依赖清单（Node / SwiftPM 两栈样例：识别到开发目录的库开关可用、未识别的库禁用）、正常/空（未配置父目录）/加载/刷新失败/xcode 不支持五种状态切换，以及调试开关打开成功与失败两种反馈。

### 验收条件

- [ ] 设置页左栏出现「依赖库调试」分区；面板含机制说明、父目录配置行（保存 + 就近反馈）与依赖清单区，逐库展示库名、栈、识别结果与调试开关（SPEC-01）
- [ ] 父目录保存落盘 depDebug 分区并回显；从未保存与损坏形态按 `{ parentDir: '', deps: {} }` 缺省透出；非法形态整体拒绝（400）不落盘、其他分区不受影响（SPEC-02）
- [ ] Node 栈清单识别：dependencies + devDependencies 逐库识别 `<父目录>/<包名>`（须含 package.json），file:/link: 排除；SwiftPM 清单识别 url 声明（末段去 .git）、排除 path 声明；xcode 项目展示不支持说明（SPEC-03 / SPEC-04）
- [ ] 打开调试（Node）：执行 `npm install --no-save <开发目录>`，成功后开关落盘 true、清单与锁文件逐字节不变；关闭执行 `npm install`，链接恢复 npm 版本、开关 false（SPEC-05 / SPEC-06）
- [ ] SwiftPM 开关：打开执行 `swift package edit <库名> --path <开发目录>`、关闭执行 `swift package end-edit <库名>`，Package.swift 不变（SPEC-07）
- [ ] `atb deps list --json` 输出清单与调试状态；`atb deps debug <库名> --on|--off` 与设置页同一通道，成功退出码 0、失败非 0 且说明原因、设置不变（SPEC-08）
- [ ] 失败不置位（机制命令失败、库不在清单、无开发目录时开关状态不变且有说明）；重复开关幂等；父目录不存在、空技术栈项目行为符合 SPEC-09（SPEC-05 / SPEC-09）
- [ ] 新增界面文案中英文同步（scripts/web/i18n.js），i18n 相关测试通过；deps 命令登记进 cli-registry.mjs（注册表同步测试通过）（仓库约定）

## 备注（给开发的交接锚点）

- 任务设置分区范式照既有分区实现（宽松读归一 + 局部保存整体拒绝）：`scripts/lib/task-settings.mjs`（参照 `concurrency` / `scheduledRelease` 分区）；服务路由参照 `scripts/server.mjs` 的 `/api/tasks/settings`（GET / POST）段。
- 新增服务路由建议：`GET /api/dep-debug/list` 与 `POST /api/dep-debug/toggle`（识别与开关的核心逻辑建议独立成 `scripts/lib/dep-debug.mjs` 之类模块，CLI 与服务共用）。
- 设置页分区注册点：`scripts/web/app.js` `f_paintSettingsView`（左栏按钮与面板 section）；文案双语言同步 `scripts/web/i18n.js`（BUG-20260912-001 口径）。
- CLI 新命令登记：`scripts/lib/cli-registry.mjs`（注册表与 atb.mjs 命令面双向比对测试会核验遗漏）；命令分发在 `scripts/atb.mjs`。
- 清单解析先例：栈判定与 Swift 清单注释剔除正则见 `scripts/lib/litenvi-policy.mjs`（`f_detectStacks` / `f_swiftManifestUsesLitenvi`）；依赖一致性预检对符号链接的豁免见 `scripts/lib/deps-consistency.mjs`（调试态与之衔接，不改动该口径）。
- Node 恢复口径的仓库登记原文见根 package.json「//」键（本地开发链接节：`npm install` / `npm ci` 后链接换回 npm 版本）。
- 影响通道清单、场景登记与未覆盖范围登记见 [test-cases.md](./test-cases.md)；用例与规格逐项映射同文档。
