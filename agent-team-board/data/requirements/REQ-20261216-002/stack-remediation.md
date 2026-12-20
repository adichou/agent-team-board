# 技术栈写死规则整改清单

- 归属条目：REQ-20261216-002（新增技术栈支持指导文档）
- 用途：后续做技术栈扩展时，按这张清单逐项分析要改哪里。指导文档的「发布流程按技术栈的差异」一节（SPEC-01-10）以本清单为依据。
- 来源：2026-12-16 对源码的一次只读扫描（发布 / 构建模块、测试 / 用例链路两部分），行号对应当日 dev。**行号和结论在动手前须按 SPEC-01-9 逐项与源码复核**；发现遗漏就补进本清单。
- 关联条目：BUG-20261216-018（清单对比补漏）、REQ-20261216-018（清单对比的文件识别规则改为读项目配置 + 接入者补充）、REQ-20261216-009（TypeScript 执行链路接入）、REQ-20261216-012（Swift 全链路接入）

## 怎么读这张清单

ATB 管理的是任意技术栈的项目，但源码里大量地方按「ATB 自己这个仓库」的样子写死了假设。这些假设可以归成三种：

| 假设类型 | 例子 | 换项目后的表现 |
| --- | --- | --- |
| 写死本仓库的目录和文件名 | 测试在 `scripts/tests/`、接口在 `commands/`、文档平铺在根目录 | **静默漏列**：功能看起来正常，实际什么都没统计到 |
| 写死 JS（Node）的工具链 | `npm test`、`node --test`、只解析 TAP 输出、只认 `package.json` | **静默跳过**或**报错**，两种混在一起，难排查 |
| 写死 ATB 自己的约定 | 测试文件名要含单号、用例要写成 `test()` / `it()`、文档名加 `_en` 后缀 | 统计不准，或把项目当成没登记用例而拦住上报 |

「影响方式」一栏的四种说法：**静默跳过**（不做这件事也不提示）、**静默按错误方式处理**（做了但按错的口径）、**报错**（直接失败，有提示）、**漏列 / 统计不到**（不拦截，但结果缺一块）。

---

## 一、技术栈探测与用例引用围栏（影响面最广）

所有下游环节都先问「这是哪种项目」「这条用例引用是哪种语言」，这两处的白名单决定其他环节能否启动。

| 位置 | 写死内容 | 影响 | 整改方向 |
| --- | --- | --- | --- |
| `scripts/lib/litenvi-policy.mjs:13-18` | 只认 `package.json`（Node）和 `Package.swift` / `*.xcodeproj` / `*.xcworkspace`（Swift） | TS 被当成 Node；Java、Go 等探测不到，提示「未识别到支持的技术栈」后照走流程 | 探测表按清单文件扩展（`pom.xml`、`build.gradle`、`go.mod`、`Cargo.toml`） |
| `scripts/lib/litenvi-policy.mjs:137-138` | 技术栈指引只有 `tech/node.md`、`tech/swift.md` | 其他栈没有开发指引 | 增栈时同步新增 `skills/*/tech/<lang>.md` |
| `scripts/lib/case-registration.mjs:39`、`refine-verification.mjs:213,221`、`worktree-verification.mjs:24-29`、`refine-spec-mapping.mjs:21`、`refine-store.mjs:605`、`cron-tasks.mjs:1052` | 用例引用围栏正则只有 `js\|swift`（六处各写一遍） | Java / TS 用 `code-ref-java` 登记的用例不算已登记，上报和规格映射被拦（报错） | 围栏白名单收口到一处，六处共用 |
| `scripts/web/case-ref.js:3,36` | 前端围栏正则是 `js\|java\|swift` | 前端能渲染 Java 引用卡片，后端不认——前后端白名单不一致 | 与后端共用同一个白名单 |
| `scripts/lib/case-source.mjs:14` | 语言扩展名表 `js: [.js,.mjs,.cjs]`、`java`、`swift`，**没有 ts / tsx / jsx** | `.ts` 文件报「扩展名与语言不符」（报错） | 加 TS；先用 JS 解析器处理 TS，或引入 TS 语法解析 |
| `scripts/lib/refine-verification.mjs:203-210` | 没有 `package.json` 时整个红灯核验静默跳过 | SwiftPM、Java 项目的红灯核验不执行也不提示 | 复用 `case-registration.mjs:48-64` 的双清单判定 |
| `scripts/lib/development-testing.mjs:3-4,40-41` | 明文声明「首期仅支持 Node.js」 | 非 Node 显式报错 | 已声明的限制，扩栈时放开 |
| `scripts/lib/task-settings.mjs:264` | `MEIT_STACKS = ['node-js']` | 其他栈开启时报错拒绝 | 按栈扩白名单 |
| `scripts/lib/skills-runtime.mjs:45-51` | 用 `package.json` 的 `name === 'agent-team-board'` 判断是不是本仓库 | 非 npm 项目一律走通用路径（可接受） | 可加标记文件兜底 |

## 二、测试文件识别与基线

| 位置 | 写死内容 | 影响 | 整改方向 |
| --- | --- | --- | --- |
| `scripts/lib/commit-store.mjs:24-39` | 测试路径前缀写死 `scripts/tests/`；设置读不到时 `:43-51` 退回这个前缀 | 其他目录的测试文件静默不算测试 | 兜底改为告警；测试目录按栈自动探测 |
| `scripts/lib/test-baseline.mjs:33,47-50,147` | 基线只留存 `scripts/tests` | Swift / 其他栈的测试文件**不留基线**，已确认用例保护对它们不生效（静默不保护） | 留存范围改用统一的「是否测试文件」判定 |
| `scripts/lib/case-protection.mjs:55-86` | 只解析 JS 的 `test()` / `it()` | Swift 已有用例被改动不受保护检查约束 | 基线覆盖后补 Swift 用例级比对 |
| `scripts/lib/case-registration.mjs:34-35,268-271` | JS 测试文件 = `.mjs/.cjs/.js` 且在 `scripts/tests`；Swift = `testDirs` 或 `Tests/` | 其他栈的改动静默不在检查范围 | 扩展名集合与语言白名单统一 |
| `scripts/lib/case-registration.mjs:37`、`cron-tasks.mjs:1075-1082` | 测试文件名要含单号（`-req-…` / `-bug-…`） | 不按此命名的项目，用例归属与失败归属降级到「文件名含单号」 | 命名约定可配置 |
| `scripts/lib/case-registration.mjs:186-209` | dry-run 范围写死 `scripts/tests` | 无基线时对 Swift 列不出可疑用例 | 复用测试目录声明 |
| `scripts/lib/case-source.mjs:197-239`、`case-registration.mjs:105-137` | 只认 `test()` / `it()` 具名注册的用例 | ava、tap 等形态的用例静默解析不到（不算开发新增，静默放行） | 用例识别器按运行器扩展 |
| `scripts/lib/case-source.mjs:92-111` | Swift 用例只认 `test` 前缀方法和 `@Test` | Quick / Nimble 的 `it("…")` 统计不到 | 注明支持范围或支持 DSL |

## 三、测试运行命令与结果解析

**这是 JS 项目换测试运行器也会踩的坑**：命令和解析都只认 `node --test` 的 TAP 输出。

| 位置 | 写死内容 | 影响 | 整改方向 |
| --- | --- | --- | --- |
| `scripts/lib/tap-parse.mjs:11-44` | 失败行 `not ok` + node:test 的 YAML 失败块 | jest / vitest / pytest 输出解析不出失败用例（漏列：不重跑、不提明细 Bug、用例数显示「—」） | 解析器按运行器注册 |
| `scripts/lib/test-rerun.mjs:66-72`、`case-run.mjs:80,94,248-260`、`cron-tasks.mjs:1118-1159`、`worktree-verification.mjs:196-199` | 单用例重跑 / 运行写死 `node --test --test-name-pattern` | 非 node:test 的 JS 运行器下 `case-run` 的通过判定恒为失败（静默按错误方式处理） | 重跑命令随运行器配置 |
| `scripts/lib/case-run.mjs:63-69` | 非 `.py` / `.swift` 一律按 JS 处理 | `.java` / `.ts` 点「运行用例」报「扩展名与语言不符」 | 按扩展名显式路由，给出「不支持的语言」 |
| `scripts/lib/case-run.mjs:50-56` | Python 不支持单用例，只能整文件跑 | 显式报错 | 可接 `pytest -k` |
| `scripts/lib/confirm-store.mjs:172-179,289-303,344-362` | 运行器只有 node / python / swift 三种；进度解析四种输出格式 | `.java` / `.ts` 在范围内也跳过并注明；jest 默认输出进度恒为 0 | 运行器注册表 |
| `scripts/lib/confirm-store.mjs:368-388` | Swift 目标名只从 `Tests/<Target>/` 路径推 | **没有读取**设置里的 `swiftTargets` / `testDirs`，与 `swift-cases.mjs` 的三层推导不一致；声明目录下的 Swift 文件被跳过 | 改用 `swift-cases.mjs` 同一个推导函数 |
| `scripts/lib/swift-cases.mjs:125-127`、`refine-verification.mjs:165-176` | 靠 `✔` / `✘` 行识别 Swift 用例 | `swift test` 换输出格式时零匹配判失败 | 解析与 reporter 解耦 |
| `scripts/lib/refine-verification.mjs:132-161` | 红灯判定要 `ERR_ASSERTION` 断言码 | 非 node:test 的红灯报「不是有效断言红灯」 | 红灯判定按运行器注册 |
| `scripts/lib/batch.mjs:1495-1502` | 全量命令：有 `Package.swift` 走 swift，否则一律 `npm test` | Java / Go 项目 `npm test` 报错，整轮失败 | 命令选择表按栈扩展（`gradle test`、`mvn test`） |
| `scripts/lib/batch.mjs:1592-1612`、`worktree-verification.mjs:276-291` | 失败重跑只对 `npm` 发起；失败明细只解析 `node --test` | Swift 全量失败不重跑、失败没有用例名 | Swift 失败解析落地后接入 |
| `scripts/lib/batch.mjs:335,1080,1235` | 提示词里写「全量测试（npm test）」 | Swift 项目提示词与实际命令不符 | 文案改为「项目全量测试命令」 |

## 四、覆盖率与静态检查

| 位置 | 写死内容 | 影响 | 整改方向 |
| --- | --- | --- | --- |
| `scripts/lib/case-coverage.mjs:39,45` | 运行范围只取 `code-ref-js`；没有就抛错 | Swift-only 条目点覆盖率直接 400 报错 | 换成 js / swift 双围栏 |
| `scripts/lib/case-coverage.mjs:100-101,156-160,424-438` | 只有 `node --test --experimental-test-coverage` 一条路，输出标记也是 node:test 的 | Swift / Java 没有覆盖率能力 | 按栈选工具（`swift-cov`、JaCoCo）或禁用入口并说明 |
| `scripts/lib/case-dev-changes.mjs:662-671,888`、`cron-tasks.mjs:1042-1070` | 「用例总数」和失败归属索引只读 `code-ref-js` | Swift 条目有登记却统计不到用例总数；Swift 失败归属退化 | 换双围栏 |
| `scripts/lib/refine-verification.mjs:110-129` | lint = 项目本地的 npm ESLint | 无 ESLint 的 JS 项目报「ESLint 无法启动」 | lint 命令按栈选择 |
| `scripts/lib/worktree-verification.mjs:177-194,252-256` | lint = `npm run lint`；没有 `package.json` 静默跳过 | SwiftPM 的 `atb-lintest` 在这里跑不了（`batch.mjs` 侧有） | 复用全量命令的选择逻辑 |
| `scripts/lib/case-dev-changes.mjs:103-140` | 公开导出面按 JS `export` 语法和 `i_` / `pkg_` / `t_` 前缀判定 | 非 JS 文件的公开接口统计不到 | 前缀约定配置化；按栈取公开声明 |

## 五、合回时的依赖处理

| 位置 | 写死内容 | 影响 | 整改方向 |
| --- | --- | --- | --- |
| `scripts/lib/worktree.mjs:967-974` | 只比对 `package.json`、`package-lock.json`、`npm-shrinkwrap.json` 判断依赖是否变了 | `Package.resolved`、`build.gradle` 变化不触发重装（静默跳过） | 依赖清单按栈扩展 |
| `scripts/lib/worktree.mjs:1060,1170` | 依赖安装写死 `npm install` | SwiftPM 没有 `swift package resolve` | 安装命令按栈选择 |

## 六、定时测试任务

| 位置 | 写死内容 | 影响 | 整改方向 |
| --- | --- | --- | --- |
| `scripts/lib/cron-tasks.mjs:1717-1727,1848-1882` | 只读 `package.json` 的 `lint` / `test:coverage` 脚本；缺了就判失败并自动提 Bug | Swift / Java 项目**每轮失败并自动提 Bug**（报错型） | 按栈选择命令源，或对不适用的栈给「不适用」 |
| `scripts/lib/cron-tasks.mjs:1739-1742,1909-1932,2032-2035` | 默认脚本和两段编排写死 `eslint .`、`node --test`、TAP reporter | 只适用 Node | 默认命令按栈生成 |

## 七、发布流程十三步

步骤顺序对所有项目一样，但每一步的实现只按「JS 项目 + dev/main 双分支 + 文档在根目录」写。逐项：

| 步骤 | 位置 | 写死内容 | 非 JS / 非 dev-main 项目的表现 | 整改方向 |
| --- | --- | --- | --- | --- |
| ① 版本号已写入 | `build-publish.mjs:389-414` | 只核对 `package.json`、锁文件、`.claude-plugin` / `.zcode-plugin` 清单；`package.json` 缺失直接判失败 | 非 Node 项目**必然失败** | 版本写入位置由项目配置声明 |
| ② 依赖已发布 | `build-publish.mjs:418-432`、`build-dep-versions.mjs:8-16` | `npm view` 查 npm；SemVer；`file:` / `link:` 依赖 | 非 Node 静默跳过；Maven / SPM 依赖报「无法确认」拦发布 | 依赖检查器按包管理器可插拔 |
| ③ 版本号与远端无冲突 | `build-publish.mjs:436-452` | `npm view <name>@<version>` + `refs/tags/v<版本>` | 非 npm 项目靠 E404 分支绕过 | 目标不存在时明确跳过该子检查 |
| ⑤ dev 全量测试 | `build-publish.mjs:461-491` | `npm ci` / `npm install` + `npm test`；重跑用 `--test-name-pattern` | 非 npm 无法装依赖（报错）；非 TAP 输出不重跑（漏列） | 测试运行器由项目设置声明 |
| ⑥ ⑨ 打包 | `build-publish.mjs:495,555` | `npm pack`；没有 `package.json` 跳过 | 非 Node 项目两步静默跳过；没有 Xcode 归档实现 | 打包命令按上架目标声明 |
| ⑦ 合并 | `build-publish.mjs:507-521`、`build-git.mjs:291`、`git-flow.mjs:54` | 当前分支必须是 `dev`；`refs/heads/dev` 写死 | 非 dev 工作流无法发布（报错） | 源分支由项目设置声明 |
| ⑩ 打标签 | `build-publish.mjs:570-577` | `v<版本号>` | 其他标签约定被改成 ATB 口径（静默按错误方式处理） | 标签模板可配置 |
| ⑪ 推送 | `build-publish.mjs:608-617` | 推 `dev`、`main` 到名为 `origin` 的远端 | 没有 `origin` 或 `dev` 报错 | 远端名与分支清单可配置 |
| ⑬ 发布 | `build-publish.mjs:671-684`、`build-publish-api.mjs:22-23` | 只有 npm 真正实现；App Store 目标静默跳过 | App Store 上传走另一条「内测 / 上架」流程，不在这一步 | App Store 接线或文档说明 |
| main 全量测试 | `build-main-test.mjs:35-38,92-95,108-122` | 只看 `package.json` 的 `test` 脚本；`npm ci`；TAP 汇总 | SwiftPM / Java 的 main 全量测试**静默跳过** | 与 `batch.mjs` 的全量命令选择同源 |
| 版本号格式 | `build-store.mjs:191,213-223`、`web/actions/build.mjs:247-254`、`web/build.js:697`、`build-publish-store.mjs:96` | 只接受 `x.y.z`（前端建议值也是）；上架发行版本号却是另一套宽松规则 | 日期版本、带 build 号的项目无法建计划；两处规则不一致 | 版本号规则统一、可声明 |
| 主分支名 | `build-store.mjs:25`、`scheduled-release.mjs:264`、`build-publish-store.mjs:19`、`web/actions/build.mjs:805,811`、`web/build.js:791,800-803` | 缺省 `main`，部分回退写死 | `master` 项目多数已兜底，文案仍说「main」 | 回退统一走主分支解析；文案用解析结果 |
| 网页验证 | `build-publish.mjs:266,336` | npm 网页验证依赖 macOS 的 `script` 命令 | 非 macOS 不可用 | 标注平台限制 |

## 八、发布文档体系

| 位置 | 写死内容 | 影响 | 整改方向 |
| --- | --- | --- | --- |
| `scripts/lib/publish-flow.mjs:41,56,61,77` | 发布文档固定为 README / CHANGELOG / FEATURES / AGENTS / GUIDE / LICENSE | 其他文档名不进总结、审核、翻译、校对（漏列）；`customDocs` 可部分缓解，但上限 20 且不支持子目录 | 标准类可配置 |
| `scripts/lib/publish-flow.mjs:194-219` | 文档必须平铺在仓库根；语言变体用 `_en` 后缀 | `docs/` 子目录、`.en.md` 点号命名的项目被拒（报错「非发布文档文件」） | 命名与目录模板由项目声明 |
| `scripts/lib/publish-flow.mjs:240-244` | 要求 README 互链 CHANGELOG、FEATURES、GUIDE | 无此结构的项目提示词不适用 | 链接要求随文档清单生成 |
| `scripts/lib/publish-flow.mjs:301,319` | 提示词里写死 `agent-team-board/data/requirements/<ID>/` 和 `node scripts/atb.mjs` | 其他布局或全局安装时子代理找不到路径 | 由服务端注入实际路径和入口 |
| CHANGELOG 读取 | `release-inspect.mjs:104-124`、`beta-flow.mjs:96-97,234` | **两套独立实现**：前者只认 `## ` 二级标题、只读根目录；后者认一至三级标题；英文版只有前者读 | 版本段落定位不一致；What's New 只读中文根目录 | 收敛为一个函数 |
| `scripts/lib/release-stability.mjs:92-98` | 自动生成的发布检查需求里写「版本号写入 package.json、锁文件、插件清单」「核对七类文档」「LICENSE 默认 MIT」 | 非 Node 项目的 AI 发布检查按错误清单执行；非 MIT 项目协议被写错（静默按错误方式处理） | 清单与协议由项目设置注入模板 |
| `scripts/lib/build-store.mjs:243-247` | 新计划默认带 `GUIDE.md` 门禁 | 非 ATB 文档体系的项目多出一道门禁 | 缺省值由项目设置决定 |
| `scripts/lib/build-git.mjs:485` | 文档图片排除目录写死 `scripts`、`commands`、`skills`、`hooks`、`.zcode-plugin` 等 | 其他项目恰好有同名目录时图片被静默排除 | 排除清单由项目声明 |
| `scripts/lib/build-git.mjs:566-568` | 文档名缺省回退到旧的点号命名（`README.en.md`） | 与现行 `_en` 命名不一致 | 移除缺省回退，改为必传 |

## 九、清单对比

这一节由 REQ-20261216-018 跟踪整改，这里只记录现状。

| 位置 | 写死内容 | 影响 |
| --- | --- | --- |
| `release-inspect.mjs:28-31` | 配置 = `package.json`、锁文件、`.mcp.json`、`hooks/hooks.json`、两个插件清单 | 其他项目配置组恒为空 |
| `release-inspect.mjs:35` | 接口 = `commands/`、`scripts/atb.mjs`、根目录 `API*.md` | 其他项目接口组恒为空；不看内容，「对外导出的方法」没有实现 |
| `release-inspect.mjs:39-40` | 文档 = 根目录七类 + 根目录 `skills/` | 子目录文档、`plugin/skills/` 不列入 |
| `release-inspect.mjs:54,76-77` | 基准分支 `main` 对 `dev`，`dev` 不可配置 | 没有 `dev` 分支的项目三组全空 |
| `case-dev-changes.mjs:148-214,358-379` | 开发变更报告的入口面、依赖、配置白名单同样写死（`bin/`、`hooks/*.json`、`scripts/*.mjs`、`eslint.config.mjs` 等） | 非 npm 项目接口与配置统计不准 |

## 十、Apple 内测 / 上架

| 位置 | 写死内容 | 影响 | 整改方向 |
| --- | --- | --- | --- |
| `scripts/lib/beta-apple.mjs:649-651` | 上传一律 `--type ios` | macOS / tvOS 应用按 iOS 参数上传（静默按错误方式处理，**风险最高**） | 类型随 target 的 SDK 推导 |
| `scripts/lib/beta-apple.mjs:760-770`、`beta-flow.mjs:490-493` | 优先取 `iphoneos` 的应用 | 非 iOS 应用要显式选择 | 同上 |
| `scripts/lib/beta-apple.mjs:854-861` | `xcodebuild -project … -configuration Release`，版本号注入 `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION` | 非 Xcode 工程结构定位失败（报错）；版本号不在这两个设置处时被打包期覆盖 | 工程与版本注入方式可配置 |
| `scripts/lib/beta-apple.mjs:872-881` | 导出后只找 `.ipa` | macOS 的 `.pkg` / `.app` 找不到产物（报错） | 产物类型随平台 |
| `scripts/lib/beta-apple.mjs:800-833` | 素材按 `<素材仓>/<sku>/screenshots` 组织；`encryptionDeclared` 恒为真 | 素材目录约定不符时报错；加密声明实际不校验 | 素材布局可配置；接入 Info.plist 读取 |
| `scripts/lib/beta-apple.mjs:741-744` | `<素材仓>/app.yaml` 做 Bundle ID → SKU 映射 | 没有时静默无映射，回退默认 | 文档说明或迁入设置 |
| `scripts/lib/beta-apple.mjs:564-600`、`beta-flow.mjs:973` | 项目根 `ExportOptions.plist` 优先，否则自动生成 | 可接受 | 路径入配置 |

## 十一、设置与前端里的小项

| 位置 | 写死内容 | 说明 | 整改方向 |
| --- | --- | --- | --- |
| `scripts/lib/task-settings.mjs:285-290` | `testing.scheme` / `testing.destination` 两个字段**全仓库没有任何读取方** | 为 xcodebuild 预留的死配置；Java / Go 没有对应声明字段 | 删除或接通；运行器声明改成通用「命令模板」 |
| `scripts/lib/testing-evidence.mjs:109-127` | 全量结果字段含 `nodeVersion` 等 node:test 专属项 | 其他栈的数据展示不到（按「未统计」呈现，不误判通过） | 结构通用化 |
| `scripts/web/build.js:510-511,551` | 文案写死「来自 CHANGELOG.md」「以 main 为基准，列出 dev 相对 main」 | 路径或分支不同时误导 | 文案参数化 |
| `scripts/web/build.js:154-187` | 分支泳道图按 `main` / `dev` 字面判断 | 其他分支名标注失真（仅旧数据路径） | 标注为历史口径 |
| `scripts/lib/litenvi-policy.mjs:158-170` | 对基础提示词做字面替换（`npm test 全量通过` 等） | 基础文案一改，替换静默落空 | 锚点收敛到常量 |

---

## 各语言目前能走到哪一步

| 环节 | JS（node:test） | TS | Swift（SwiftPM） | Java |
| --- | --- | --- | --- | --- |
| 技术栈探测 | 可用 | 当作 Node | 可用 | 探测不到 |
| 用例引用围栏 | 可用 | 无（按 JS 写则文件不被识别） | 可用 | 后端不认（前端能渲染） |
| 分析红灯核验 | 可用 | 走 Node 流程 | 可用 | 静默跳过 |
| 用例登记检查 | 可用 | `.ts` 不算测试文件 | 可用 | 静默跳过 |
| 已确认用例保护 | 可用 | 不可用 | **不受保护** | 不可用 |
| 单用例运行 | 可用 | 报错 | 可用 | 报错 |
| 覆盖率 | 可用 | 入口报错 | **入口报错** | 入口报错 |
| 合回验证 | `npm run lint` + node:test | 同左 | 可用（lint 跑不了） | **空转通过** |
| 合回后全量 | `npm test`，失败重跑 | 同左 | `swift test`，不重跑 | `npm test` 报错 |
| 定时测试 | 可用 | 可用 | **每轮失败并提 Bug** | 每轮失败并提 Bug |
| 发布前 main 全量 | 可用 | 可用 | **静默跳过** | 静默跳过 |
| 发布十三步 | 可用 | 可用 | ①必然失败 | ①必然失败 |
| 清单对比 | 只对本仓库形态准确 | 同左 | 三组基本为空 | 三组基本为空 |

## 建议的整改顺序

按「影响面 ÷ 改动量」排，前四项做完后，其他项目至少能正确启动流程并如实提示：

1. **围栏白名单与技术栈探测收口到一处**（第一节）。六处正则各写一遍，是多数「被拦」或「静默跳过」的根源；改一处即可同时解开。
2. **测试运行器与结果解析按栈注册**（第三节）。把「全量命令、单用例命令、重跑命令、输出解析」四件事做成一张按栈查的表，发布、合回、定时三处共用。
3. **测试文件识别与基线去掉 `scripts/tests` 兜底**（第二节）。否则 Swift 已确认用例一直没有保护。
4. **发布流程的版本写入位置、依赖检查、打包、分支名改为项目配置声明**（第七节）。现在非 Node 项目第一步就失败。
5. **发布文档体系与 CHANGELOG 读取收敛**（第八节）。两套 CHANGELOG 解析先合并。
6. **清单对比的识别规则**（第九节）由 REQ-20261216-018 处理。
7. **Apple 上传类型与产物**（第十节）：`--type ios` 是唯一会「静默按错误方式处理并产生外部后果」的一处，建议提前。
8. **定时任务对非 npm 项目的行为**（第六节）：每轮自动提 Bug 噪音大，可先改成「不适用」。

## 扫描未覆盖的范围

- `scripts/server.mjs` 的路由层未逐行核对，只看了与发布、测试相关的入口。
- 前端 `scripts/web/` 只查了构建发布页和用例引用渲染，其他页面的技术栈假设未查。
- `atb-eslint-plugin` 不在本仓库，它的规则对非 JS 项目是否适用未确认。
- `cron-tasks.mjs` 只核对了与发布链路共用的部分。
