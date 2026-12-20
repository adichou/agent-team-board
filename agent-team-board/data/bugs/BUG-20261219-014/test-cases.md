# test-cases — BUG-20261219-014 main 打包前在隔离工作树安装依赖

## 用例统计

- 总用例数：3（全部为本轮新登记的真实行为红灯用例；无占位、无护栏用例）。
- 按预期行为分组：
  - EXPECT-01（main 打包前在隔离工作树里安装依赖，打包成功并保留产物）：SC-01、SC-02。
  - EXPECT-02（安装失败时第⑨步失败并写明安装原因）：SC-03。
- 测试文件与方法：
  - `scripts/tests/ui/build/release-main-pack-install-bug-20261219-014.test.mjs`
    - `testMainPackInstallsDepsBeforePack`（SC-01）
    - `testMainPackUsesInstallWithoutLockfile`（SC-02）
    - `testMainPackFailsWhenInstallFails`（SC-03）
- 用例影响：本单为新行为（打包工作树安装依赖），无既有用例被修改或删除。核对范围：发布模块既有用例目录 `scripts/tests/ui/build/` 逐文件检索 main-pack / f_packToRunDir 相关断言——`release-run-steps-req-20261215-004.test.mjs` 的 SC-01 断言「只有 main 打包产物保留」，与本单行为兼容（修复后打包前多一次安装，产物与步骤结果不变），不受影响；其余发布用例不断言打包工作树内部命令序列，不受影响。dev 打包（f_devPackStep 在项目根、与 dev 全量测试同用 root 的 node_modules，口径一致）无同类缺陷，不新增用例。
- 环境与入口：ui 分区经 `i_openBoard` 装配（真实页面壳 + 生产前后端），用例直接请求发布运行接口（`POST /api/build-publish/from-build`、`POST /api/build-publish/run/<id>/start`）并读 run.json 观测；npm 命令（install/ci/test/view）与 git 推送经命令边界打桩，npm pack / publish 走环境内建本地版本包模式；命令账本 `liteChildProcess.t_calls()`（argv、cwd）作为「打包工作树里是否安装依赖」的独立观测面。
- 执行命令（本单关联用例，限定范围）：
  - `node --test scripts/tests/ui/build/release-main-pack-install-bug-20261219-014.test.mjs`
  - lint：`npx eslint scripts/tests/ui/build/release-main-pack-install-bug-20261219-014.test.mjs --max-warnings 0`
- 当前红绿结果（分析轮实测）：lint 0 错误 0 警告；3 例全部有效断言红灯——SC-01 / SC-02 失败于「打包工作树里应有依赖安装调用」（命令账本只有 root 与 main 测试工作树的安装，没有 pack 工作树的），SC-03 失败于「发布应失败收尾，实得 succeeded」（失败注入未命中，因当前实现不在打包工作树安装）。红灯均为未实现行为所致，非装配问题。

## 具体用例

### EXPECT-01 main 打包前在隔离工作树里安装依赖，打包成功并保留产物

复现回归与边界：有锁文件按锁文件装（npm ci）、无锁文件改用 npm install，均先于 npm pack；产物保留、隔离工作树清理。

#### 正常流程

##### SC-01 有锁文件时先 npm ci 再打包，产物保留、隔离目录清理

前置数据：dev / main 的 package.json 与 package-lock.json 均为 2.0.2（真实提交进 main），npm install/ci 全部成功。真实入口操作：创建发布运行并直接启动，等运行收尾。预期：发布成功（succeeded）、main-pack 步 done、发布运行目录保留 release-demo-2.0.2.tgz；命令账本中打包工作树（`pack-<运行号>` 目录）先有一次 `npm ci` 调用、后有一次 `npm pack` 调用（顺序断言）；运行结束后打包工作树目录不存在（lite-fs 独立观测）。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-main-pack-install-bug-20261219-014.test.mjs",
  "method": "testMainPackInstallsDepsBeforePack"
}
```

##### SC-02 无锁文件时打包工作树用 npm install

前置数据：dev / main 只有 package.json（2.0.2），无 package-lock.json。真实入口操作：同 SC-01。预期：发布成功、main-pack 步 done；打包工作树里的安装调用是 `npm install` 而不是 `npm ci`。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-main-pack-install-bug-20261219-014.test.mjs",
  "method": "testMainPackUsesInstallWithoutLockfile"
}
```

### EXPECT-02 安装失败时第⑨步失败并写明安装原因

#### 异常流程

##### SC-03 打包工作树安装失败时第⑨步失败、不产生产物

前置数据：同 SC-01；npm install/ci 在打包工作树（`/pack-` 目录）里回非零退出与 npm 错误输出。真实入口操作：创建发布运行并直接启动，等运行收尾。预期：运行失败（failed）、main-pack 步 failed 且错误含「安装依赖失败」；发布运行目录无 .tgz；打标签（tag）与推送（push）步未完成。

```code-ref-js
{
  "path": "scripts/tests/ui/build/release-main-pack-install-bug-20261219-014.test.mjs",
  "method": "testMainPackFailsWhenInstallFails"
}
```
