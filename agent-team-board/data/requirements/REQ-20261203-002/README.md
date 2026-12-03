# REQ-20261203-002 启用 ESLint 未定义名字检查（no-undef），防止删除模块后遗留悬空引用

- 状态：submitted（待人工接受）
- 创建：2026-12-03T07:55:18.151Z

## 问题

本项目连续两次出现同一类缺陷：删除或搬移模块时留下了对已删除代码的引用，运行时才报「某某 is not defined」。一次是 BUG-20261202-031（server.mjs 里残留悬空的 ReleaseConflictError，版本类接口的业务报错全部变成 500）；一次是 BUG-20261203-007（release-apple.mjs 拆出 beta-apple.mjs 时漏搬 2 个常量和 2 个私有函数，内测推送一发起就报「DEFAULT_APP_REPO is not defined」）。两次都没被 npm run lint 发现，因为项目 ESLint 配置没有启用「未定义名字」检查（no-undef 规则）。

同类问题还有一个更近的实例：scripts/web/app.js 第 75 行仍引用已不存在的 f_renderBanner（REQ-20261201-005 删除文件模块时遗留，调用链核实结论见 design.md）。

## 目标

运行 npm run lint 时，只要源码引用了一个在任何地方都没定义的名字，lint 就报错并指出文件与行号，让这类问题在提交前被发现，而不是等到页面报 500。

## 规格

- **SPEC-01 未定义名字检查的启用与覆盖**：npm run lint 对项目全部受管 JS 源码启用 ESLint 核心规则「no-undef（未定义名字）」检查，覆盖 scripts 根目录脚本、scripts/lib、scripts/web 与 scripts/tests；hooks/ 与 commands/ 目录当前没有脚本文件（只有 JSON 与 markdown），接线按目录通配生效，今后这些目录出现 JS 脚本自动纳入检查。规则查出未定义名字时 npm run lint 失败，输出包含所在文件路径、行号和「'名字' is not defined」字样，让问题在提交前被定位。
- **SPEC-02 运行环境内置全局如实声明、不误报**：Node 环境文件（scripts 根目录脚本、scripts/lib、scripts/tests）声明 Node 内置全局（process、Buffer、console、setTimeout、fetch 等），浏览器环境文件（scripts/web）声明 window、document 等浏览器全局；两类内置全局在源码中的既有真实用法都不得被误报为未定义。不得为了让检查通过而关闭规则、添加忽略项（eslint-disable、ignores 等）或缩小扫描范围。
- **SPEC-03 启用时查出的存量悬空引用逐个核实后修复**：规则启用后立刻查出的现存问题必须逐个核实实际影响再修复，不能只删掉引用让 lint 变绿。已知问题：scripts/web/app.js 第 75 行引用了已不存在的 f_renderBanner（核实结论见 design.md：定义随 REQ-20261201-005 删除文件模块一并移除，当前调用路径不可达，属死代码遗留）。清理完成后用规则扫描全部源码，不再有指向已删除代码的引用。
- **SPEC-04 接线位置先评估，改公共工厂先交人工**：规则加在哪里由开发评估后写入 design.md；评估结论：本仓库 eslint.config.mjs 调用的 atb-eslint-plugin 公共工厂没有 no-undef 与全局声明的现成开关。接线优先复用工厂既有开关，工厂没有适用开关时在本仓库 eslint.config.mjs 内追加配置块完成；两条途径都不改 atb-eslint-plugin 插件仓库——若评估后确需修改插件公共工厂（跨仓库改动），本条目在实施前停下交人工决定，未获同意不得动插件。

### 范围外

- 不引入 TypeScript 或 lint 之外的静态检查手段，不改变 no-undef 之外其他 lint 规则的现有行为。
- f_renderBanner 死链清理只处理悬空引用与已断链路，不恢复文件模块的任何业务功能（删除该模块是 REQ-20261201-005 的既定决策）。
- 不给 hooks/、commands/ 目录预置当前不存在的脚本。

## 验收

- （SPEC-01）人为在某个源码文件里引用一个不存在的名字，npm run lint 失败，输出里包含该文件路径、行号和「is not defined」；去掉人为错误后 lint 通过，npm test 全量通过。
- （SPEC-02）Node 与浏览器内置全局在源码中的既有真实用法不被误报；没有靠关闭规则、加忽略项或缩小扫描范围换来的通过。
- （SPEC-03）规则红态能抓到 scripts/web/app.js 第 75 行的 f_renderBanner；逐个核实后清理，修复后用规则扫描全部源码，不再有指向已删除代码的引用。
- （SPEC-04）接线位置与评估结论记录在 design.md；除人工明确同意外，不发生 atb-eslint-plugin 仓库的改动。

## 验收标准

- [ ] SPEC-01 人为引入未定义名字时 npm run lint 失败，输出含文件路径、行号与「is not defined」（用例 SC-1.1）
- [ ] SPEC-01 移除人为错误后 npm run lint 通过，npm test 全量通过（用例 SC-1.2 / SC-1.3）
- [ ] SPEC-02 scripts/web 的 window、document 等浏览器全局与 Node 侧 process、Buffer、console、setTimeout、fetch 等内置全局均不被误报（用例 SC-2.1 / SC-2.2）
- [ ] SPEC-03 规则红态清单包含 scripts/web/app.js 第 75 行的 f_renderBanner；清理后全源码扫描无指向已删除代码的引用，lint 与 npm test 通过（用例 SC-3.1 ~ SC-3.3）
- [ ] SPEC-04 接线只落在本仓库 eslint.config.mjs（或工厂既有开关），未改动 atb-eslint-plugin 仓库；评估结论已写入 design.md（用例 SC-4.1）
- [ ] SPEC-02 / SPEC-04 未通过关闭规则、新增忽略项（eslint-disable / ignores）或缩小扫描范围换取 lint 通过（用例 SC-4.2）
