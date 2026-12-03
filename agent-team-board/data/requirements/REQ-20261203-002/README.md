# REQ-20261203-002 启用 ESLint 未定义名字检查（no-undef），防止删除模块后遗留悬空引用

- 状态：submitted（待人工接受）
- 创建：2026-12-03T07:55:18.151Z

## 描述

## 问题

本项目连续两次出现同一类缺陷：删除模块时留下了对已删除代码的引用，运行时才报「某某 is not defined」。一次是 BUG-20261202-031（server.mjs 里残留的 ReleaseConflictError），一次是 BUG-20261203-007（beta-apple.mjs 残留 4 个被删函数和常量，导致内测推送接口全部 500）。两次都没被 npm run lint 发现，因为项目 ESLint 配置没有启用「未定义名字」检查（no-undef 规则）。

## 目标

运行 npm run lint 时，只要源码引用了一个在任何地方都没定义的名字，lint 就报错并指出文件与行号，让这类问题在提交前被发现，而不是等到页面报 500。

## 范围

1. 为项目源码启用 no-undef 检查，覆盖 scripts/lib、scripts 根目录脚本、scripts/web（前端脚本按浏览器全局环境声明 window、document 等）、hooks 与 commands 目录下的脚本。
2. Node 与浏览器的内置全局（Buffer、process、console、setTimeout、fetch、document 等）按运行环境正确声明，不能误报；也不能为了让检查通过而关闭规则、加忽略项或缩小扫描范围。
3. 启用后清理规则立刻查出的现存问题：目前已知 scripts/web/app.js:75 引用了已不存在的 f_renderBanner，需先确认它的实际影响（是否是一条已经失效的调用路径）再修复，不能只是删掉引用让 lint 变绿。
4. 规则加在哪里由开发评估后写入 design.md：本项目的 eslint.config.mjs 是调用 atb-eslint-plugin 的公共工厂生成的，如果该插件已提供开关就优先用开关；如果要改插件本身，需先交回人工决定是否跨仓库改。

## 验收

- 人为在某个源码文件里引用一个不存在的名字，npm run lint 失败，输出里包含该文件路径、行号和「is not defined」。
- 去掉这个人为错误后，npm run lint 通过，npm test 全量通过。
- 修复后用规则扫描全部源码，不再有指向已删除代码的引用。

## 验收标准

- [ ] （待补充）
