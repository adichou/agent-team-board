// ESLint flat config（REQ-20261031-001）：以 ESLint 承载边界守卫——blackbox 页面黑盒禁令、
// f_/pkg_/t_ 方法隔离访问、定义侧访问级别分级、测试依赖来源角色、R5 测试质量约束、R6 静态契约、
// R7 交互边界、R8 通配符导入禁令、R10 模块体系统一、R11 package.json 政策、依赖分组联查、
// 依赖循环、受管路径登记与生产侧吞错检查。
// 选版记录（Node 22.12.0 引擎约束，见条目 README/design）：eslint 9.39.4；
// eslint-plugin-playwright 2.12.2（missing-playwright-await/no-wait-for-timeout/no-force-option，
// 逐条验证本仓 node:test + @playwright/test 绑定与 fixture.page 形态后启用）；
// eslint-plugin-package-json 0.91.2 + @eslint/json 0.14.0（1.x 需 Node >=22.22，不可用）；
// eslint-node-test 1.0.1 需 eslint>=10.4（ESLint 10 需 Node>=22.13.1）→ 不采用，R5 检查目标
// 由 lint-rules/test-quality.mjs 与 case-comments.mjs 自研承接。不整体套插件推荐配置。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import globals from 'globals';
import pluginPlaywright from 'eslint-plugin-playwright';
import pluginPackageJson from 'eslint-plugin-package-json';

import prefixBoundary from './lint-rules/prefix-boundary.mjs';
import testSources from './lint-rules/test-sources.mjs';
import blackboxPage from './lint-rules/blackbox-page.mjs';
import testQuality from './lint-rules/test-quality.mjs';
import caseComments from './lint-rules/case-comments.mjs';
import functionBodyBans from './lint-rules/function-body-bans.mjs';
import manifestSources from './lint-rules/manifest-sources.mjs';
import methodAccessComment from './lint-rules/method-access-comment.mjs';
import managedPaths from './lint-rules/managed-paths.mjs';
import dependencyGroups from './lint-rules/dependency-groups.mjs';
import errorHygiene from './lint-rules/error-hygiene.mjs';
import accessLevels from './lint-rules/access-levels.mjs';

// 外部：默认使用真实仓库根；测试可为内存项目创建相同的完整规则配置。
// createConfig 同时具名导出（内存夹具经 file URL 导入装配同规则配置）并默认导出真实仓库配置。
export function createConfig(REPO_ROOT = path.dirname(fileURLToPath(import.meta.url))) {

  const atbPlugins = {
    atb: {
      rules: {
        'prefix-boundary': prefixBoundary,
        'test-sources': testSources,
        'blackbox-page': blackboxPage,
        'test-quality': testQuality,
        'case-comments': caseComments,
        'function-body-bans': functionBodyBans,
        'manifest-sources': manifestSources,
        'method-access-comment': methodAccessComment,
        'managed-paths': managedPaths,
        'dependency-groups': dependencyGroups,
        'error-hygiene': errorHygiene,
        'access-levels': accessLevels,
      },
    },
  };

  // R4/R7 测试依赖来源角色（按当前仓库盘点；例外文件在 roles.exceptionFiles 登记理由）：
  const testRoles = [
    // 覆盖率归属夹具（REQ-20261107-001 TAB-07）：复制进页面套件临时项目经 lite-cmd-eslint
    // 执行真实配置（内存卷 + 命令门面 + eslint 安装入口），授权清单与 lint 集成角色同口径。
    {
      name: 'coverage-rule-fixture',
      files: ['scripts/tests/requirements/fixtures/coverage-rule.fixture.mjs'],
      allowedBuiltins: ['assert', 'fs', 'path', 'test', 'url'],
      allowedPackages: {
        'litenvi-node': ['lite-fs.mjs', 'lite-child_process.mjs', 'lite-cmd-eslint.mjs'],
      },
      allowedThirdParty: [],
      allowedLocalPrefixes: ['scripts/tests/'],
      forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
      banNativeHttp: true,
      banNativeChildProcess: true,
      requireResolvableTargets: false,
    },
    // 真实规则消费集成：仅为该文件授权三个公共内存门面，不豁免接口权限或其他文件。
    {
      name: 'plugin-integration-test',
      files: ['scripts/tests/lint/plugin-integration-req-20261031-001.test.mjs'],
      allowedBuiltins: ['assert', 'path', 'test', 'url'],
      allowedPackages: {
        'litenvi-node': ['lite-fs.mjs', 'lite-child_process.mjs', 'lite-cmd-eslint.mjs'],
      },
      allowedThirdParty: [],
      allowedLocalPrefixes: ['scripts/tests/'],
      forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
      banNativeHttp: true,
      banNativeChildProcess: true,
      requireResolvableTargets: false,
    },
    // 文件角色命令验收：只为该文件授权内存文件系统、子进程及 ESLint 安装入口，不放宽接口权限。
    {
      name: 'lint-role-command-test',
      files: ['scripts/tests/lint/roles-req-20261031-001.test.mjs'],
      allowedBuiltins: ['assert', 'fs', 'path', 'test', 'url'],
      allowedPackages: {
        'litenvi-node': ['lite-fs.mjs', 'lite-child_process.mjs', 'lite-cmd-eslint.mjs'],
      },
      allowedThirdParty: [],
      allowedLocalPrefixes: ['scripts/tests/'],
      forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
      banNativeHttp: true,
      banNativeChildProcess: true,
      requireResolvableTargets: false,
    },
    // ESLint 规则自证用例（REQ-20261031-001）：被测对象即 lint-rules/ 自研规则与其归因工具，
    // 不要求装配入口。
    {
      name: 'rule-test',
      files: ['scripts/tests/lint/**/*.test.mjs'],
      allowedBuiltins: ['assert', 'crypto', 'fs', 'module', 'os', 'path', 'test', 'url'],
      allowedPackages: {},
      allowedThirdParty: ['eslint', '@eslint/json'],
      allowedLocalPrefixes: ['scripts/tests/', 'lint-rules/', 'eslint.config.mjs'],
      forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
      banNativeHttp: true,
      banNativeChildProcess: true,
      requireResolvableTargets: false,
    },
    // 世界装配层：服务启动所需生产入口按职责窄范围放行（lite-board 引导 atb.mjs；dispatch-world
    // 以 core.claim/report 作为 worker CLI 替身；mock-agent 复制守卫模块装钩子夹具）。装配文件
    // 为显式固定清单，本地允许范围覆盖其生产入口导入。
    {
      name: 'assembly',
      files: ['scripts/tests/lite-board.mjs', 'scripts/tests/mock-agent.mjs', 'scripts/tests/tasks/dispatch-world.mjs', 'scripts/tests/tasks/service-lifecycle.test.mjs'],
      allowedBuiltins: ['assert', 'crypto', 'fs', 'module', 'net', 'os', 'path', 'test', 'url'],
      allowedPackages: {
        'litenvi-node': ['lite-browser.mjs', 'lite-browser-timer.mjs', 'lite-child_process.mjs', 'lite-cmd-git.mjs', 'lite-cmd-mgr.mjs', 'lite-cmd-node.mjs', 'lite-fs.mjs', 'lite-http.mjs', 'lite-process.mjs', 'lite-server.mjs'],
      },
      allowedThirdParty: ['@playwright/test'],
      allowedLocalPrefixes: ['scripts/tests/', 'scripts/lib/', 'scripts/web/', 'scripts/atb.mjs'],
      forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
      banNativeHttp: true,
      banNativeChildProcess: true,
      requireResolvableTargets: false,
    },
    // 库接口契约测试：i18n 词典契约经生产 web/i18n.js 验证公共接口；batch-receipt 以生产 core/batch
    // 进程内驱动批量回执；codex-adapter 直测生产适配器（非页面黑盒，登记为契约角色）；
    // demo-embed 路由直测生产演示内嵌路由与演示文件判定（REQ-20261107-003）。
    {
      name: 'contract',
      files: ['scripts/tests/i18n/*.test.mjs', 'scripts/tests/batch/batch-receipt.test.mjs', 'scripts/tests/tasks/codex-adapter.test.mjs', 'scripts/tests/requirements/req-ui-demo-embed-routes.test.mjs'],
      allowedBuiltins: ['assert', 'crypto', 'fs', 'module', 'net', 'os', 'path', 'test', 'url'],
      allowedPackages: {
        'litenvi-node': ['lite-fs.mjs', 'lite-child_process.mjs', 'lite-cmd-mgr.mjs', 'lite-http.mjs', 'lite-server.mjs', 'lite-cmd-node.mjs', 'lite-process.mjs', 'lite-timer.mjs', 'lite-browser.mjs'],
      },
      allowedThirdParty: ['@playwright/test'],
      allowedLocalPrefixes: ['scripts/tests/', 'scripts/lib/', 'scripts/web/', 'scripts/'],
      forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
      banNativeHttp: true,
      banNativeChildProcess: true,
      requireResolvableTargets: false,
    },
    // 静态守卫用例（源码文本/公共文件核验，不驱动业务）：skill 描述与回执提示文案。
    {
      name: 'static-test',
      files: ['scripts/tests/skill/*.test.mjs'],
      allowedBuiltins: ['assert', 'fs', 'os', 'path', 'test', 'url'],
      allowedPackages: { 'litenvi-node': ['lite-fs.mjs'] },
      allowedThirdParty: [],
      allowedLocalPrefixes: ['scripts/tests/'],
      forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
      banNativeHttp: true,
      banNativeChildProcess: true,
      requireResolvableTargets: false,
    },
    // 页面/CLI 黑盒用例（经区域 util 或直接使用装配入口）：R4 依赖来源 + R7 交互边界 + 必需装配入口。
    {
      name: 'page-test',
      files: ['scripts/tests/**/*.test.mjs'],
      allowedBuiltins: ['assert', 'crypto', 'fs', 'module', 'net', 'os', 'path', 'test', 'url'],
      allowedPackages: {
        'litenvi-node': ['lite-browser.mjs', 'lite-browser-timer.mjs', 'lite-child_process.mjs', 'lite-cmd-git.mjs', 'lite-cmd-mgr.mjs', 'lite-cmd-node.mjs', 'lite-fs.mjs', 'lite-http.mjs', 'lite-process.mjs', 'lite-server.mjs', 'lite-timer.mjs'],
      },
      allowedThirdParty: ['@playwright/test'],
      allowedLocalPrefixes: ['scripts/tests/'],
      forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
      forbiddenLocalPrefixes: ['scripts/lib/', 'scripts/web/', 'scripts/atb.mjs', 'scripts/server.mjs', 'scripts/state-guard.mjs'],
      requireEntry: ['scripts/tests/lite-board.mjs', 'scripts/tests/mock-agent.mjs'],
      entryExceptionFiles: ['scripts/tests/tasks/codex-adapter.test.mjs'],
      banNativeHttp: true,
      banNativeChildProcess: true,
      requireResolvableTargets: true,
      // R7 明确角色例外（文件 + 能力 + 理由）：
      // - confirm-diff：原生 spawnSync(/usr/bin/git diff --no-index) 计算真实 diff 夹具——差异渲染
      //   基准须来自真实 git 输出，lite 内存 git 不含 diff --no-index；依赖面已盘点登记。
      exceptionFiles: ['scripts/tests/tasks/confirm-diff.test.mjs'],
    },
    // 测试本地 helper（区域 util / 播种 / 门面包装）：同页面依赖政策，无必需入口要求。
    {
      name: 'test-helper',
      files: ['scripts/tests/**/*.mjs'],
      allowedBuiltins: ['assert', 'crypto', 'fs', 'module', 'net', 'os', 'path', 'test', 'url'],
      allowedPackages: {
        'litenvi-node': ['lite-browser.mjs', 'lite-browser-timer.mjs', 'lite-child_process.mjs', 'lite-cmd-git.mjs', 'lite-cmd-mgr.mjs', 'lite-cmd-node.mjs', 'lite-fs.mjs', 'lite-http.mjs', 'lite-process.mjs', 'lite-server.mjs', 'lite-timer.mjs'],
      },
      allowedThirdParty: ['@playwright/test'],
      allowedLocalPrefixes: ['scripts/tests/'],
      forbiddenSpecs: ['litenvi-node/environment.mjs', 'litenvi-node/playwright.mjs'],
      forbiddenLocalPrefixes: ['scripts/lib/', 'scripts/web/', 'scripts/atb.mjs', 'scripts/server.mjs', 'scripts/state-guard.mjs'],
      banNativeHttp: true,
      banNativeChildProcess: true,
      requireResolvableTargets: false,
    },
  ];

  const prefixBoundaryBase = {
    repoRoot: REPO_ROOT,
    packageRoots: { 'litenvi-node': '../litenvi-node' },
  };
  const accessLevelsBase = {
    repoRoot: REPO_ROOT,
    packageRoots: { 'litenvi-node': '../litenvi-node' },
    testPatterns: ['scripts/tests/**'],
  };
  const dependencyGroupsBase = {
    repoRoot: REPO_ROOT,
    packageRoots: { 'litenvi-node': '../litenvi-node' },
    toolPatterns: ['lint-rules/**'],
  };

  // R8 通配符导入禁令选择器（所有 JS 分区统一携带）
  const r8Selector = {
    selector: 'ImportNamespaceSpecifier',
    message: "禁止 'import * as' 通配符导入（R8）：按实际使用的公共导出写具名导入，模块以默认导出提供接口时用默认导入",
  };

  // 生产与工具共同检查（R2/R3/R9/R10/SC-LINT-ROLE-016~021/025~027/049）：边界守卫、定义侧
  // 分级与依赖分组联查。
  // atb/error-hygiene（生产侧吞错，SC-LINT-ROLE-020）规则已实现（lint-rules/error-hygiene.mjs），
  // 本轮暂不接线：仓库生产代码存量 185 处空/仅注释 catch（71 空 + 114 仅注释，scripts/lib 119、
  // server 36、actions 20、scripts 顶层 10）均为带理由的兜底语义，按「存量违规清零、不设长期
  // 豁免」口径需先完成逐处语义迁移再启用，避免机械改写改变 CLI 兜底行为。
  const productionCommonRules = {
    'atb/prefix-boundary': ['error', { ...prefixBoundaryBase, testFiles: [] }],
    'atb/access-levels': ['error', accessLevelsBase],
    'atb/dependency-groups': ['error', dependencyGroupsBase],
  };
  // 无用代码与未定义全局（SC-LINT-ROLE-018/019/026）：本轮先在核心生产分区（scripts/lib 与
  // 浏览器动作模块）启用；scripts 顶层入口、lint-rules、根配置与测试分区受已确认用例的哨兵
  // 夹具约束（SC-LINT-ROLE-001/002 以「恰好一个预设错误」核验各分区），待哨兵夹具修订后再
  // 全量铺开。no-unused-vars 不设下划线整体忽略（存量 `_` 命名按违规修正）。
  const productionStrictRules = {
    ...productionCommonRules,
    'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
    'no-unused-expressions': ['error', { allowShortCircuit: true, allowTernary: false }],
    'no-unreachable': 'error',
    'no-undef': 'error',
  };

  const config = [
    // ---------- 全局忽略：依赖、构建产物、运行数据、条目文档与三方压缩件 ----------
    {
      ignores: [
        'node_modules/**', 'coverage/**', 'output/**', 'image/**', 'agent-team-board/**',
        'dispatch/**', '.zcode/**', '**/*.min.js', 'bin/**',
      ],
    },

    // ---------- JS 基线：内部导入禁令 + R8 通配符导入禁令 + 受管路径登记 + 方法注释 ----------
    {
      files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
      languageOptions: { ecmaVersion: 'latest' },
      plugins: atbPlugins,
      rules: {
        // R3：所有角色均禁止导入兼容期 _ 内部导出，按原导出名检查以防改名绕过。
        'no-restricted-imports': ['error', {
          patterns: [{
            group: ['**'],
            importNamePattern: '^_',
            message: '禁止导入内部导出（_ 前缀，R3）：请使用公共接口或按权限声明的接口',
          }],
        }],
        'no-restricted-syntax': ['error', r8Selector],
        'no-unsafe-finally': 'error',
        // SC-LINT-ROLE-004：未登记角色的受管 JavaScript 明确报错，不静默放行（受限包目录除外）。
        'atb/managed-paths': ['error', {
          repoRoot: REPO_ROOT,
          managedPatterns: ['scripts/**', 'lint-rules/**', 'eslint.config.mjs', 'commands/**', 'hooks/**'],
          packagePatterns: ['litenvi-node/**'],
        }],
        // R3 权限分类注释：仅受限包内实现文件受检（规则自守卫），库实现文件由其仓库同规则核验。
        'atb/method-access-comment': ['error', {
          repoRoot: REPO_ROOT,
          packageRoots: { 'litenvi-node': 'litenvi-node' },
        }],
      },
    },

    // ---------- 浏览器 ESM 动作模块（scripts/web/actions/*.mjs）：浏览器全局（R10） ----------
    {
      files: ['scripts/web/actions/**/*.mjs'],
      languageOptions: {
        sourceType: 'module',
        globals: { ...globals.browser },
      },
      plugins: atbPlugins,
      rules: productionStrictRules,
    },

    // ---------- 浏览器经典脚本（scripts/web/*.js）：script 上下文 + 浏览器全局（R10） ----------
    {
      files: ['scripts/web/**/*.js'],
      languageOptions: {
        sourceType: 'script',
        globals: { ...globals.browser },
      },
      plugins: atbPlugins,
      rules: {
        // R6 批量任务迁移剥离的静态契约（D8/Q5/T3）：
        'no-restricted-syntax': ['error', r8Selector,
          {
            selector: "Identifier[name='queueNewBatch'], Identifier[name='deleteBatchById']",
            message: '批量任务迁移后前端禁残留 queueNewBatch/deleteBatchById 标识符（R6）',
          },
          {
            selector: "Literal[value=/data-del-batch|排队新批次|删除本批次|排队批次（/]",
            message: '批量任务迁移后前端禁残留批次文案/属性（R6）',
          },
          {
            selector: "Literal[value=/\\/api\\/batch\\/delete/]",
            message: '删除仅 CLI：前端禁引用 /api/batch/delete（R6）',
          },
        ],
        'atb/function-body-bans': ['error', {
          functions: [{
            names: ['renderBatchDrawer', 'bindBatchDrawer'],
            banLiterals: ['^<h2>任务</h2>$'],
            banIdentifierPatterns: ['^batchClose$'],
          }],
        }],
      },
    },

    // ---------- Node 生产与工具代码（.mjs/.cjs）：R2/R3/R9 消费侧 + 定义侧分级 + 依赖联查 ----------
    {
      files: ['scripts/**/*.mjs', 'lint-rules/**/*.mjs', 'scripts/**/*.cjs', 'lint-rules/**/*.cjs'],
      ignores: ['scripts/tests/**', 'scripts/web/actions/**'],
      languageOptions: {
        sourceType: 'module',
        globals: { ...globals.node },
      },
      plugins: atbPlugins,
      rules: {
        ...productionCommonRules,
        'no-restricted-syntax': ['error', r8Selector, {
          selector: "VariableDeclaration[declarations.0.init.type='MemberExpression'][declarations.0.init.object.name='batch'][declarations.0.init.property.name='unfinishedBatches']",
          message: 'server.mjs 禁 `const queue = batch.unfinishedBatches` 构造（R6 D8/Q5）',
        }],
      },
    },

    // ---------- CommonJS 分区（.cjs）：sourceType commonjs + Node 全局（R10/SC-LINT-ROLE-007/011） ----------
    {
      files: ['scripts/**/*.cjs', 'lint-rules/**/*.cjs'],
      languageOptions: {
        sourceType: 'commonjs',
        globals: { ...globals.node },
      },
    },

    // ---------- 核心生产严格分区（scripts/lib）：无用代码与未定义全局（SC-LINT-ROLE-018/019/026） ----------
    {
      files: ['scripts/lib/**/*.mjs', 'scripts/lib/**/*.cjs'],
      languageOptions: {
        sourceType: 'module',
        globals: { ...globals.node },
      },
      plugins: atbPlugins,
      rules: productionStrictRules,
    },

    // ---------- 根工具配置（eslint.config.mjs）：与 lint-rules 同判工具分区（SC-LINT-ROLE-027） ----------
    // 依赖分组联查不在此分区启用：配置装载生态（globals/插件）由真实清单 devDependencies 声明，
    // 内存最小清单夹具不声明装载器生态，按已确认用例口径以 scripts/ 与 lint-rules/ 为联查范围。
    {
      files: ['eslint.config.mjs'],
      languageOptions: {
        sourceType: 'module',
        globals: { ...globals.node },
      },
      plugins: atbPlugins,
      rules: {
        'no-undef': 'error',
        'atb/prefix-boundary': ['error', { ...prefixBoundaryBase, testFiles: [] }],
        'atb/access-levels': ['error', accessLevelsBase],
      },
    },

    // ---------- UMD 双入口（R10）：splitter.js 按浏览器 classic + CommonJS 能力处理 ----------
    {
      files: ['scripts/web/splitter.js'],
      languageOptions: {
        sourceType: 'script',
        globals: { ...globals.browser, module: 'writeable', exports: 'writeable', define: 'writeable', require: 'writeable' },
      },
    },

    // ---------- 测试与 helper（scripts/tests/**）----------
    {
      files: ['scripts/tests/**/*.mjs'],
      languageOptions: {
        sourceType: 'module',
        globals: { ...globals.node },
      },
      plugins: { ...atbPlugins, playwright: pluginPlaywright },
      rules: {
        // R2/R3/R9 消费侧（测试角色）：t_ 测试接口可用；f_/_ 跨文件与内部接口禁用
        'atb/prefix-boundary': ['error', { ...prefixBoundaryBase, testFiles: ['scripts/tests/**'] }],
        // R4/R7 依赖来源角色 + 必需装配入口 + 中转链
        'atb/test-sources': ['error', { repoRoot: REPO_ROOT, roles: testRoles }],
        // R1 页面黑盒形态禁令（标识符绊线 + 别名归因 + route 桩 + 业务捷径）
        'atb/blackbox-page': ['error', {
          repoRoot: REPO_ROOT,
          forbiddenIdentifiers: ['actionFixture', 'bootBoardActionEnvironment'],
          forbiddenMemberNames: ['actionFixture', 'bootBoardActionEnvironment', 'action', 'exports'],
          routeStub: true,
          businessEntryNames: ['ATBActions'],
          fetchWriteInEvaluate: true,
          banDirectHttp: true,
          syntheticClick: true,
          exceptionFiles: [
            // 模块资源服务：page.route 注入 lite-browser-timer 资源（非业务伪造桩）
            'scripts/tests/build/browser-module-resources.mjs',
            // 同源幂等复核：页面同源重放确认 POST 与只读健康探测（R5 既有场景）
            'scripts/tests/tasks/confirm-multi-instance.test.mjs',
            // 禁用/busy 门控守卫探针：显式验证服务端状态守卫不依赖事件路径（R5 边界输入既有场景）
            'scripts/tests/requirements/requirements-batch.test.mjs',
            'scripts/tests/tasks/confirms.test.mjs',
            'scripts/tests/tasks/dispatch.test.mjs',
          ],
        }],
        // R5 测试质量约束（eslint-node-test 不可用，自研承接；存量已修正，合法清理角色放行）
        'atb/test-quality': ['error', {
          repoRoot: REPO_ROOT,
          testRunnerSource: 'node:test',
          assertSource: 'node:assert/strict',
          expectSource: '@playwright/test',
          allowedTestOptions: ['concurrency', 'timeout', 'skip', 'todo', 'only', 'signal', 'plan'],
          injectMemberName: 't_inject',
          assertionHelperNames: ['t_gitFace', 'confirmRecord', 'readItems', 'readState', 'statusOf', 'confirmTasks'],
          exceptionFiles: [],
        }],
        // R5 SC 用例注释归属
        'atb/case-comments': ['error', {
          repoRoot: REPO_ROOT,
          testRunnerSource: 'node:test',
          assertSource: 'node:assert/strict',
          expectSource: '@playwright/test',
          allowSingleUnnumberedExpect: true,
          assertionHelperNames: ['t_gitFace', 'confirmRecord', 'readItems', 'readState', 'statusOf', 'confirmTasks'],
          exceptionFiles: [],
        }],
        // R5 异步等待 / 固定睡眠 / force 选项：playwright 插件（已验证 fixture.page/locator 别名形态）
        'playwright/missing-playwright-await': ['error', { includePageLocatorMethods: true }],
        'playwright/no-wait-for-timeout': 'error',
        'playwright/no-force-option': 'error',
        'no-empty': ['error', { allowEmptyCatch: false }],
      },
    },

    // ---------- R11 package.json 静态检查（独立 JSON 分区，不与 JS 混套） ----------
    {
      files: ['package.json'],
      plugins: { 'package-json': pluginPackageJson, atb: atbPlugins.atb },
      languageOptions: { parser: pluginPackageJson.configs.recommended.languageOptions.parser },
      rules: {
        'package-json/valid-name': 'error',
        'package-json/valid-version': 'error',
        'package-json/valid-type': 'error',
        'package-json/valid-scripts': 'error',
        'package-json/valid-dependencies': 'error',
        'package-json/valid-devDependencies': 'error',
        'package-json/valid-optionalDependencies': 'error',
        'package-json/valid-peerDependencies': 'error',
        'package-json/valid-exports': 'error',
        'package-json/valid-files': 'error',
        'package-json/unique-dependencies': 'error',
        'package-json/restrict-dependency-ranges': ['error', [{
          rangeType: 'pin',
          forDependencyTypes: ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'],
        }]],
        'atb/manifest-sources': ['error', {
          localWhitelist: [{ name: 'litenvi-node', spec: 'file:../litenvi-node' }],
        }],
      },
    },
  ];

  return config;
}

export default createConfig();
