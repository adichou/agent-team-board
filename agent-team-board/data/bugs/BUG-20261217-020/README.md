# BUG-20261217-020 依赖库调试：litenvi-node 调试模式关不掉（开关已显示关闭，node_modules 仍是本地链接）

- 状态：accepted（已接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T02:42:00.795Z
- 引入来源：REQ-20261216-004（依赖库本地调试模式：关闭动作只跑无参数 npm install，开关状态只读任务设置）

## 现象

在项目 idiom-defense 的设置页「依赖库调试」里，litenvi-node 这一行开关显示**未勾选**，提示栏也显示「已关闭 … 的调试模式」；但项目里 `node_modules/litenvi-node` 仍然是指向本地开发目录（`/Users/adichou/Documents/src/litenvi-node`）的链接，调试模式实际上没有退出。用户看到的就是「打开了以后关不掉」：开关已经显示关闭，没有可点的入口，链接却一直在。

登记时的现场（idiom-defense，2026-12-17 10:37）：

```
node_modules/litenvi-node -> ../../litenvi-node        （链接，建于 12-16 23:38）
任务设置 depDebug.deps: { "litenvi-node": false, "atb-eslint-plugin": false }
package.json：dependencies.litenvi-node 由已提交的 file:../litenvi-node 改成了 1.2.0（未提交）
package-lock.json：node_modules/litenvi-node 已是 npm 源条目（resolved registry），git 显示已修改
```

## 复现步骤

**已复现的核心路径（临时目录，2026-12-17，npm 10.9.0）：**

1. 新建项目，`package.json` 写 `"litenvi-node": "file:<本地开发目录>"`，执行 `npm install`。结果：`node_modules/litenvi-node` 成为本地链接，锁文件记有 link 条目（`"link": true`）。
2. 把 `package.json` 改成 `"litenvi-node": "1.2.0"`（与本地目录的版本号相同）。
3. 执行无参数 `npm install`——这正是设置页开关「关闭」时执行的动作。结果：**链接原样保留**，`ls -ld node_modules/litenvi-node` 仍是 `->` 加本地路径，锁文件里仍有 link 条目。

也就是说：只要链接是以 `file:` 写法装进来的，之后把清单改回正式版本，看板的「关闭」动作就解不开它。

**对照（未复现出问题）**：用 `npm install --no-save <本地目录>` 装入链接（即看板「打开」动作），再执行无参数 `npm install`，链接会被正常换回 npm 版本。

**登记现场的补充说明**：登记时对 idiom-defense 再走一次关闭通道（`POST /api/dep-debug/toggle`，on=false），这次链接被正常换回了 npm 版本（10:41）。现场与上面第 3 步的差异在锁文件——现场的锁文件已经是 npm 源条目，不再是 link 条目。所以用户当时遇到的链接，推断是在清单还写着 `file:../litenvi-node` 的阶段装入、并在清单改成 `1.2.0` 后被一次 `npm install` 保留下来的（现场锁文件的改写时间与此吻合）；那一次 npm 的日志已被后续安装覆盖，无法逐条对证。

**修复前的命令验证（2026-12-17，临时目录复刻上面三步后逐条试，npm 10.9）：** 关闭动作要真正换回 npm 版本，得选对命令。结果是只有定向更新 `npm update <库名>` 做到「换回普通目录、去掉锁文件里的 link 条目、`package.json` 逐字节不变」。

| 试的命令 | `node_modules/<库名>` | 锁文件 link 条目 | `package.json` |
| --- | --- | --- | --- |
| 无参数 `npm install`（现状的关闭动作） | 仍是链接 | 还在 | 不变 |
| 先删掉链接，再无参数 `npm install` | **链接被 npm 照锁文件重新建回来** | 还在 | 不变 |
| `npm uninstall --no-save <库名>` 再无参数 `npm install` | 仍是链接 | 有改动 | 不变 |
| `npm install --no-save <库名>@<版本>` | 换回普通目录 | 还在（残留） | 不变 |
| `npm install <库名>@<版本> --save-exact` | 换回普通目录 | 去掉 | 被改写（内容相同、排版变了） |
| **`npm update <库名>`** | **换回普通目录** | **去掉** | **逐字节不变** |

所以修复保留无参数 `npm install` 作为关闭动作（正常路径的行为不变），执行后回读检查：链接还在就用 `npm update <库名>` 定向恢复一次，再回读检查。锁文件在恢复后会有改动（去掉 link 条目），这是解除链接必须的，属于预期。

## 预期行为

#### EXPECT-01 关闭后恢复为 npm 版本

关闭调试模式后，`node_modules/<库名>` 必须是 npm 安装的普通目录，不应残留本地链接。

#### EXPECT-02 开关状态与真实状态一致

清单里一行显示的开关状态，应与 `node_modules` 的真实状态一致；链接还在时不能显示成「已关闭」。

#### EXPECT-03 解除不了链接时如实报失败

关闭后若无法解除链接，应当给出带库名的失败说明，而不是显示「已关闭」。

#### EXPECT-04 既有正常路径不受影响

现有「打开」「关闭」正常路径（`--no-save` 装入链接、无参数安装恢复）行为不变；SwiftPM 栈的 `swift package edit / end-edit` 不受影响。

## 验收标准

1. 链接由 `file:` 写法装入、清单改为正式版本后，执行关闭动作，`node_modules/<库名>` 恢复为 npm 安装的版本。
2. `node_modules/<库名>` 是本地链接而任务设置记为关闭时，清单该行显示为打开（或提示状态不一致），不显示「已关闭」。
3. 关闭动作结束仍检测到本地链接时，动作以失败说明拒绝，不提示「已关闭」。
4. 现有「打开」「关闭」正常路径（`--no-save` 装入链接、无参数安装恢复）行为不变；SwiftPM 栈的 `swift package edit / end-edit` 不受影响。
