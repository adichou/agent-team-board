# BUG-20261217-022 依赖库调试：打开一个库会冲掉另一个库的本地链接，开关显示打开而目录不是链接

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T06:28:35.415Z

## 现象

现象：设置页「依赖库调试」里 litenvi-node 与 atb-eslint-plugin 两个开关都显示打开，但 node_modules 下只有 atb-eslint-plugin 是本地链接，litenvi-node 是 npm 下载的普通目录（agent-team-board 项目，2026-12-17 14:24 实测，两者改动时间是同一秒）。

原因：打开动作是单独一条 npm install --no-save <开发目录>。npm 每执行一次这种命令，都会按 package.json 与锁文件把整个 node_modules 重新整理一遍，之前用同样方式装进去、但没有写进锁文件的其他链接会被一并撤掉。只有把所有要调试的库放进同一条命令里，npm 才会把它们都保留为链接。

真实 npm 复现（临时目录，2026-12-17，npm 10.9，两个本地目录 A、B，B 依赖 A）：
- 先 npm install --no-save A，再 npm install --no-save B：A 的链接被换回 npm 版本，只剩 B 是链接。
- 反过来先 B 后 A：B 的链接丢失，只剩 A 是链接。
- 两条单独命令之后再补一条 A：B 仍然丢失。
- 一条命令 npm install --no-save A B：两个都是链接。

关闭动作同理：无参数 npm install 也会撤掉其他库的链接（关闭一个库，另一个库的调试链接跟着没了）。

预期行为：
1. 打开一个库，不影响其他已打开的库：执行后所有开关为打开的库，node_modules 下都是本地链接。
2. 关闭一个库，只恢复这一个：其他开关为打开的库仍是本地链接。
3. 开关状态与 node_modules 真实状态一致；修复前，开关显示打开而目录不是链接时，不应继续显示打开。

复现步骤：
1. 项目 package.json 声明 A、B 两个依赖，且 B 依赖 A（或两者无依赖关系均可复现）。
2. 设置页打开 A 的调试开关，确认 node_modules/A 是链接。
3. 再打开 B 的调试开关。
4. 观察 node_modules：A 已变回 npm 下载的普通目录，两个开关都显示打开。

## 复现步骤

1.

## 期望行为
