# BUG-20261219-004 设置页已识别 NPM 但发布仍要求手动保存上架目标

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T17:04:17.449Z

## 问题现象

**先说结论**：看板判断「这个项目要不要发 npm」有两处互不相通的口径——设置页看项目 package.json（配置了包名和 publishConfig.registry 就自动选中并锁定 NPM），发布执行看的是另一处按项目手工保存的上架目标映射（releaseTargets，要点设置页的「保存」才会写进去）。用户不点保存，两处判定就分叉：设置页明明显示 NPM 已锁定，发布却按「未配置上架目标」把 npm 上传跳过。

- **用户报告与实证**：litenvi-node 的 package.json 已配置包名和 publishConfig.registry。设置页「上架目标」自动选中并锁定 NPM（REQ-20261210-009 的锁定展示），但发布 1.3.0（版本计划 BLD-20261218-001，发布运行 BPUB-7a937f92-2df3-47b8-a04d-21c858776c24）时第⑬步「发布到上架目标」被跳过，跳过说明为「未配置上架目标（npm / App Store），跳过发布」。该次运行 Git 发布与打包均成功、运行整体显示成功，但当时 npm 上没有 1.3.0——上传被静默跳过，用户事后核对仓库才发现包没发出去。
- **出现条件与频率**：项目 package.json 已配置有效 npm 发布信息，但用户从未在设置页点过「保存」（releaseTargets 映射里没有该项目键）。这类项目每次发布必现。
- **代码现状（两处判定各自的位置）**：设置页读取 GET /api/build-publish/config 时，前端按 npmPublishConfigured（package.json 识别结果）覆盖显示并锁定 NPM（scripts/web/actions/settings.mjs 的 displayTargetOf / releaseTargetPresentation）；发布执行第⑬步只查独立持久化的 releaseTargets 映射（scripts/lib/build-publish.mjs 的 f_publishStep → f_resolveTargetOf → build-publish-store 的 i_releaseTargetOf，映射缺省按 none 处理）。查询接口返回的 projectReleaseTarget 与前端显示值也不是同一个来源。

## 复现步骤

以下步骤在任意「package.json 已配置 npm 发布但从未保存过上架目标」的 JS / TS 项目上可稳定复现（实证样本：litenvi-node 1.3.0 发布运行 BPUB-7a937f92-2df3-47b8-a04d-21c858776c24）：

1. **准备环境与数据**：项目根 package.json 配置 name 与 publishConfig.registry（有效 npm 发布配置）；全局发布配置（`~/.agent-team-board/build-publish.json`）的 releaseTargets 映射里没有该项目键——即从未在设置页对当前项目点过「保存」。
2. **从实际入口执行操作**：打开看板设置页「上架目标」分区，观察 NPM 已被自动选中且 App Store / 不涉及选项禁用（锁定态），不点「保存」直接关闭；随后从版本计划页正常发起一键发布，等十三步动作清单执行完毕。
3. **记录出现问题的位置及结果**：发布运行第⑬步「发布到上架目标」显示「已跳过」，说明为「未配置上架目标（npm / App Store），跳过发布」；运行整体成功、Git 与打包步骤都完成，但 npm 上没有该版本——上传从未执行。同一时刻查询 GET /api/build-publish/config，返回的 projectReleaseTarget 是缺省 none，与页面锁定的 NPM 显示不一致。

## 预期行为

- **EXPECT-01 设置页查询接口按当前项目返回有效上架目标：npm 发布配置有效时查询直接返回 NPM，无需用户点击保存，也无需为了查询创建持久化映射**。前置环境：项目根 package.json 配置有效 npm 发布信息（name + publishConfig.registry）。用户操作：打开设置页「上架目标」分区（或查询 GET /api/build-publish/config）。预期结果：查询响应的 projectReleaseTarget 为 npm，与页面锁定显示同一口径；npmPublishConfigured 识别不变。查询本身不写配置文件、不产生保存请求。验收条件：releaseTargets 无该项目键时查询仍返回 npm；配置文件在查询前后一致。
- **EXPECT-02 发布执行复用查询所用的有效目标判定：查询返回 NPM 且其余发布条件满足时进入 npm 上传流程，不能因为没有手动保存目标而跳过**。前置环境：同 EXPECT-01（未保存目标），且版本计划、全量测试、打包等其余发布条件就绪。用户操作：从版本计划发起一键发布并等运行收尾。预期结果：第⑬步「发布到上架目标」真实执行 npm 上传（步骤说明为 包名@版本），npm publish 命令携带 main 打包产物与 package.json 声明的仓库地址、恰好执行一次，运行成功。验收条件：发布收尾时上传命令账本恰一笔 publish；全程没有调用保存接口，releaseTargets 映射仍未保存该项目键。
- **EXPECT-03 项目缺少 package.json、或 package.json 未配置有效 npm 发布信息时，查询与发布沿用已有的项目上架目标配置和默认行为**。前置环境：package.json 缺失，或缺 name / 缺 publishConfig.registry（npm 配置无效）。预期结果：查询返回存量保存的目标（从未保存过则缺省不涉及）；发布执行按同一目标判定——未配置 npm 时不进入上传（现状跳过口径不变）。验收条件：既有行为不回归，由既有用例承接（见条目 test-cases.md 用例统计）。
- **EXPECT-04 三类场景下设置页查询结果与发布实际选择一致，且全程不调用保存接口**。覆盖场景：①已配置 npm 且未保存目标；②已配置 npm 但存量保存目标与之不同（如历史保存过 App Store）；③未配置 npm 或没有 package.json。用户操作：分别在三类场景下查询并发布。预期结果：①②查询返回 npm、发布进入 npm 上传（存量不同也以有效目标为准，存量映射本身不被改写）；③查询与发布都按存量配置与默认行为。三类场景全程零保存请求。验收条件：逐场景核对查询返回与发布第⑬步的实际选择一致。

### 界面展示

不涉及界面改动。本单只对齐服务端两处判定口径，设置页界面不变：npm 配置有效的项目已按 REQ-20261210-009 锁定显示 NPM（本单修复后查询返回值与该显示一致），未配置项目的展示与交互均不变。
