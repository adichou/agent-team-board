# BUG-20261222-016 依赖库调试未覆盖条目工作区：Agent 在 worktree 开发 JS/TS 条目时仍用已发布版本的三方库

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-22T13:12:41.856Z

## 现象

设置页「依赖库调试」开启某库后，只在项目根执行 npm install --no-save <库目录>；认领条目创建的 git worktree 有独立的 node_modules，安装的是清单锁定版本的实体目录，调试链接不会带入。Agent 在工作区开发依赖该库新版本的条目时，用的是旧版已发布包，出现「主仓 lint 通过、工作区 lint 崩溃或结果不同」。实例：litenvi-node REQ-20261213-001，主仓 atb-eslint-plugin 已是软链接，工作区仍是已发布 1.3.0，lint 因不支持 envEntries 参数直接崩溃。期望：Agent 在 worktree 开发 JS/TS 条目时，若条目依赖的库在依赖库调试设置中已开启，则在工作区内用 npm install --no-save 安装该库本地目录的链接，库目录从设置模块的依赖库调试设置项（三方库父目录 + 库名）获取。

## 复现步骤

1.

## 期望行为
