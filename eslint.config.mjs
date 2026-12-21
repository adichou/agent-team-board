// agent-team-board 的 ESLint 入口：接入 atb-eslint-plugin 公共工厂（仓库布局契约 v2）——
// 布局事实全部走默认（项目内全域受管，测试 scripts/tests、共享代码 scripts/lib、依赖
// node_modules、八层内置忽略），规则按模板逐条启用。
// scripts/web 由公共工厂声明浏览器全局，其余受管 JS 默认使用 Node 全局。
// REQ-20261213-001：仅为执行浏览器回调的测试文件补充实际使用的全局名字。
// 导出的 createConfig() 供内存夹具装配同一套配置。
import { createConfig as createLayoutConfig } from 'atb-eslint-plugin/config.mjs';
// REQ-20261218-002 SPEC-07：本地栈识别边界规则在本仓库实现（项目内 plugin 对象注入，
// 不经 atb-eslint-plugin 提供、不新增插件条目）。
import { i_atbLocalPlugin } from './scripts/lint/atb-local-plugin.mjs';

export function createConfig() {
  return [
    ...createLayoutConfig({
      // Agent hook 的 JSON 配置参与守护检查，其中声明的脚本作为 bin 测试入口。
      hooksDir: 'hooks',
      // 交付给 Agent 的开发技能文件登记为 config 分区可测配置（skills/<name>/SKILL.md → config/<name>.test.mjs 守护，不强制每个技能都有守护）。
      skillsDir: 'skills',
      // UI 分区接线：Status Board 服务经 atb serve 启动（入口文件 ∈ bin 声明）
      uiTest: { startup: 'atb serve' },
      // 测试用例紧邻注释必须带 REQ-/BUG- 条目编号（BUG-20261127-006 恢复迁移前检查）
      requireItemNumberInTest: true,
      // REQ-20261208-005：浏览器环境代码目录——scripts/web 整目录声明浏览器内置全局 + 语言内置，
      // 不混 Node 全局；no-undef 检查由工厂默认启用（error）。
      browserDir: 'scripts/web',
      // REQ-20261217-001：页面全局正式接线登记（atb/no-unregistered-browser-global-export）——
      // scripts/web 受管源码对 window/globalThis 写自定义接口仅限本清单，登记入口仅在其登记
      // 文件内放行写入；用途说明含消费方，详见条目 README「背景」盘点表。
      browserGlobalEntries: [
        {
          file: 'scripts/web/i18n.js',
          property: 'ATBI18N',
          description: 'i18n 文案与翻译入口（window 与 globalThis 双通道，后者供 Node 测试直测）；消费方：build.js、md-rich.js、case-ref.js、actions/build.mjs',
        },
        {
          file: 'scripts/web/md-rich.js',
          property: 'ATBMdRich',
          description: 'Markdown 富文本渲染入口（双通道）；消费方：app.js（globalThis 可选链调用 enhance）',
        },
        {
          file: 'scripts/web/case-ref.js',
          property: 'ATBCaseRef',
          description: '用例引用渲染入口（双通道）；消费方：app.js（globalThis 可选链调用）',
        },
        {
          file: 'scripts/web/diff-view.js',
          property: 'ATBDiffView',
          description: '差异视图渲染入口（双通道）；消费方：app.js、build.js',
        },
        {
          file: 'scripts/web/doc-view.js',
          property: 'ATBDocView',
          description: '文档视图入口（双通道）；消费方：app.js',
        },
        {
          file: 'scripts/web/build.js',
          property: 'pkg_ATBBuild',
          description: '构建页逻辑入口（经典脚本，无法 import）；消费方：app.js、actions/board.mjs、actions/app.mjs',
        },
        {
          file: 'scripts/web/commands.js',
          property: 'pkg_ATBCommands',
          description: '命令页逻辑入口（经典脚本，无法 import）；消费方：app.js、actions/app.mjs',
        },
        {
          file: 'scripts/web/actions/bridge.mjs',
          property: 'ATBActions',
          description: '业务 action 桥接入口：bridge.mjs 以对象字面量聚合各域 action 挂到 window 供经典脚本委托；消费方：app.js、commands.js、build.js、doc-view.js（actions/*.mjs 模块间互调已改具名导入，不经此全局）',
        },
        {
          file: 'scripts/web/actions/http.mjs',
          property: 'boardPerf',
          description: 'devtools 诊断只读出口：暴露详情耗时记录的冻结快照（getter 访问器，无 setter）；消费方：浏览器测试 perf-cmd-log-bug-20261203-005 与人工 devtools 排障（只读不写）',
        },
      ],
    }),
    // REQ-20261214-014：atb-eslint-plugin 1.2.0 新增的 bin 覆盖守护暂不启用。它要求用例命名为
    // <入口名>-<后缀>-tests.mjs 且经静态调用图确认调用入口；本仓库 bin 用例按
    // <前缀>-<单号>.test.mjs 命名、经命令名 atb 启动，没有用例能匹配，启用即恒报错。
    // 规则改为接受本仓库口径后再恢复（atb-eslint-plugin 侧另行登记）。
    { rules: { 'atb/no-missing-bin-tests': 'off' } },
    // REQ-20261210-001：内部库导入边界由项目显式接线（公共配置不承担）。
    {
      files: ['scripts/lib/**/*.{js,mjs,cjs}'],
      rules: { 'atb/no-business-imports-in-lib': 'error' },
    },
    // REQ-20261218-002 SPEC-07：栈识别收敛边界——scripts/lib 内、stack-support 以外不允许按
    // 测试文件扩展名或栈清单文件名判断技术栈（识别统一收敛到 stack-support/lang-router）；
    // 现有违规登记在 allowedFiles 豁免清单，由后续条目逐个消除。
    {
      plugins: { 'atb-local': i_atbLocalPlugin },
      files: ['scripts/lib/**/*.{js,mjs,cjs}'],
      ignores: ['scripts/lib/stack-support/**'],
      rules: {
        'atb-local/no-stack-detection-outside-stack-support': ['error', {
          allowedFiles: [
            // 现有违规（实现时按真实 lint 扫描登记，REQ-20261218-002 SPEC-07）：
            'scripts/lib/litenvi-policy.mjs',
            'scripts/lib/beta-apple.mjs',
            'scripts/lib/case-dev-changes.mjs',
            'scripts/lib/case-registration.mjs',
            'scripts/lib/case-run.mjs',
            'scripts/lib/case-source.mjs',
            'scripts/lib/confirm-store.mjs',
            'scripts/lib/cron-tasks.mjs',
            'scripts/lib/dep-debug.mjs',
            'scripts/lib/release-inspect.mjs',
            'scripts/lib/swift-cases.mjs',
            'scripts/lib/swift-mode.mjs',
          ],
        }],
      },
    },
    // REQ-20261221-005 SPEC-02 / SPEC-03：公共接口清单一致性——arch/stack-public-api.json、
    // lang-router.mjs 实际导出、i_stackOf 实际装配三方比对，版本号 / 必选分组与方法 / 扩展名
    // 冲突检查由本规则承担（原启动门禁的三项检查迁入，启动门禁已删）。整个栈目录都在检查
    // 范围内：扩展名比对需要读到各语言 code-parser 的声明。
    {
      plugins: { 'atb-local': i_atbLocalPlugin },
      files: ['scripts/lib/stack-support/**/*.mjs'],
      rules: {
        'atb-local/stack-api-manifest-consistency': 'error',
      },
    },
    {
      files: [
        'scripts/tests/ui/requirements/feedback-shot-req-20261210-008.test.mjs',
        'scripts/tests/ui/requirements/requirements-create.test.mjs',
      ],
      languageOptions: { globals: { DataTransfer: 'readonly', document: 'readonly' } },
    },
    {
      // BUG-20261212-009：上架目标代创建用例的等待回调在页面内执行，实际使用 document。
      files: [
        'scripts/tests/ui/setting/npm-create-desc-no-item-ids-bug-20261212-009.test.mjs',
      ],
      languageOptions: { globals: { document: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs',
      ],
      languageOptions: { globals: { MouseEvent: 'readonly', NodeFilter: 'readonly', document: 'readonly', requestAnimationFrame: 'readonly', window: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs',
        'scripts/tests/ui/tasks/confirms.test.mjs',
        // BUG-20261217-022：「保存」按钮位置的断言在页面内比较文档顺序，实际使用 document 与 Node。
        'scripts/tests/ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs',
      ],
      languageOptions: { globals: { Node: 'readonly', document: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/bin/tasks/beta-board-ui-bug-20261211-002.test.mjs',
        'scripts/tests/lib/lite-board.mjs',
        'scripts/tests/lib/req-selectors.mjs',
        // BUG-20261217-005：等待回调在页面内执行，实际使用 document（装配同构上方 20261211-008 文件）。
        'scripts/tests/ui/board/serve-assembly-slow-load-bug-20261217-005.test.mjs',
        'scripts/tests/ui/board/serve-boot-frozen-clock-bug-20261211-008.test.mjs',
        'scripts/tests/ui/build/build-layout-req-20261207-004.test.mjs',
        'scripts/tests/ui/project/project-init.test.mjs',
        'scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs',
        'scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs',
        'scripts/tests/ui/requirements/detail-copy-icon-req-20261124-003.test.mjs',
        'scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs',
        'scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs',
        'scripts/tests/ui/requirements/parked-flag-layout-bug-20261126-008.test.mjs',
        'scripts/tests/ui/requirements/rail-actions-paths-req-20261204-006.test.mjs',
        'scripts/tests/ui/requirements/worktree-drawer-req-20261125-005.test.mjs',
        'scripts/tests/ui/setting/i18n-toast.test.mjs',
        'scripts/tests/ui/setting/settings-homepage-offline-req-20261210-006.test.mjs',
        'scripts/tests/ui/setting/settings-layout-req-20261031-001.test.mjs',
        'scripts/tests/ui/setting/settings-release-target-bug-20261204-010.test.mjs',
        'scripts/tests/ui/setting/settings-release-target-npm-req-20261210-009.test.mjs',
        'scripts/tests/ui/setting/settings-target-project-isolation.test.mjs',
        'scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs',
        'scripts/tests/ui/site/site-i18n.test.mjs',
        'scripts/tests/ui/tasks/confirm-copy-questions-req-20261128-002.test.mjs',
        'scripts/tests/ui/tasks/cron-stage-view-req-20261204-001.test.mjs',
        'scripts/tests/ui/tasks/project-scope-ui-bug-20261211-002.test.mjs',
        // BUG-20261214-002：等待回调在页面内执行，实际使用 document（装配同构上方 20261211-002 文件）。
        'scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs',
      ],
      languageOptions: { globals: { document: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs',
        'scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs',
        'scripts/tests/ui/requirements/req-row-actions.test.mjs',
        'scripts/tests/ui/requirements/req-ui-demo-ai-blockers.test.mjs',
        'scripts/tests/ui/requirements/req-ui-demo.test.mjs',
        'scripts/tests/ui/site/layout-req-20261124-001.test.mjs',
        'scripts/tests/ui/site/search-icon-bug-20261128-009.test.mjs',
        'scripts/tests/ui/site/site-layout.test.mjs',
        'scripts/tests/ui/site/site-poll-badge.test.mjs',
        'scripts/tests/ui/tasks/confirm-foot-layout-branch-bug-20261204-008.test.mjs',
        'scripts/tests/ui/tasks/confirm-foot-layout-bug-20261204-008.test.mjs',
      ],
      languageOptions: { globals: { document: 'readonly', getComputedStyle: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/ui/requirements/dev-changes-tips-bug-20261202-005.test.mjs',
        'scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs',
        'scripts/tests/ui/requirements/requirements-detail.test.mjs',
      ],
      languageOptions: { globals: { document: 'readonly', getComputedStyle: 'readonly', window: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/ui/build/release-desc-bug-20261208-002.test.mjs',
        'scripts/tests/ui/setting/settings.test.mjs',
        // 配置回归用 lintText 模拟此文件，探针的浏览器回调使用 document。
        'scripts/tests/ui/tasks/sleep-clock-probe.test.mjs',
        'scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs',
      ],
      languageOptions: { globals: { document: 'readonly', requestAnimationFrame: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/ui/requirements/drawer-tabs-row.test.mjs',
        'scripts/tests/ui/requirements/pending-highlight-req-20261124-005.test.mjs',
        'scripts/tests/ui/requirements/requirements-list.test.mjs',
        'scripts/tests/ui/site/disabled-controls.test.mjs',
        'scripts/tests/ui/tasks/cron-stage-qa-req-20261204-001.test.mjs',
        'scripts/tests/ui/tasks/cron-stage-verdict-bug-20261207-003.test.mjs',
      ],
      languageOptions: { globals: { getComputedStyle: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/ui/tasks/board-confirm-ledger-bug-20261202-002.test.mjs',
        'scripts/tests/ui/tasks/confirms-legacy-cache-bug-20261207-005.test.mjs',
      ],
      languageOptions: { globals: { location: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/ui/project/project.test.mjs',
        'scripts/tests/ui/requirements/uncovered-source-req-20261124-006.test.mjs',
        'scripts/tests/ui/tasks/cron-tab-load-bug-20261212-006.test.mjs',
        'scripts/tests/ui/tasks/cron-tasks-result-link-i18n-req-20261204-002.test.mjs',
        'scripts/tests/ui/tasks/cron-tasks-result-req-20261204-002.test.mjs',
      ],
      languageOptions: { globals: { requestAnimationFrame: 'readonly' } },
    },
    {
      files: [
        'scripts/tests/ui/requirements/requirements-document-rules.test.mjs',
        'scripts/tests/ui/site/board-isolation-bug-20261117-001.test.mjs',
        'scripts/tests/ui/tasks/perf-cmd-log-bug-20261203-005.test.mjs',
      ],
      languageOptions: { globals: { window: 'readonly' } },
    },
  ];
}

export default createConfig();
