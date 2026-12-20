// REQ-20260920-004 命令模块命令注册表 —— 看板「命令」页的唯一事实源。
// 设计（条目 design.md）：命令清单采用集中注册表而非 `atb help` 文本解析——help 面向人读
//（折行 / 散文说明），解析脆弱；注册表是结构化数据，服务端白名单校验与前端表单渲染直接消费，
// 与 CLI 的同步性由测试兜底（scripts/tests/req-20260920-004.test.mjs C1：注册表与 atb.mjs
// 实际命令面双向比对，无虚构无遗漏）。
// 范围恒定排除三组（README「已核实的现状与范围」）：Oncall 咨询（oncall）、讨论（disc）、
// 增长（growth）——由专用深链视图与专用回执流程承载，不经通用命令模块下发。
// 命令名与参数保持 CLI 原文不翻译；分组名 / 说明 / 参数标签为中文原文，前端经 i18n.js
// 词典翻译（BUG-20260912-001 口径，词条同步维护在 scripts/web/i18n.js）。
//
// REQ-20260922-001 AI Agent 工作流命令在看板隐藏：agentOnly 标记（组级或命令级）的命令
// 由 Agent 会话创建 / 领取 / 回执 / 调度（RUN-ID / 批次 ID / 会话标识等上下文只存在于
// Agent 会话），人工经界面执行无意义或无上下文。隐藏仅看板展示层：注册表仍包含全部命令
//（findCommand 白名单查找、CLI 同步测试口径不变，隐藏不得以「从注册表删除命令」实现）；
// 看板命令清单（visibleGroups → GET /api/cli/commands）与网页下发（validateRunRequest
// 拒绝 agentOnly）双过滤，Agent 在终端 / 各会话中以 CLI 照常使用。

// 排除组前缀：生成与校验恒定排除，任何命令 token 序列不得以此开头
const i_EXCLUDED_PREFIXES = ['oncall', 'disc', 'growth'];

// 参数形态：{ label, required, placeholder, flag }
// - 无 flag：位置参数（按声明顺序拼接，如 show 的 ID）；
// - 有 flag：带值旗标（表单值渲染并下发为 `--flag 值`，如 refine done 的 --summary），
//   CLI 语义上必填的旗标在此声明 required，前端必填校验与命令预览统一走同一份数据。
const f_CLI_GROUPS = [
  {
    id: 'data',
    label: '数据与分发',
    commands: [
      {
        name: 'init',
        desc: '初始化 agent-team-board/（data 用户数据 + runtime 应用数据）',
        needsBoard: false,
      },
      {
        name: 'migrate',
        desc: '旧布局（docs/agent-team-board/）一键迁移到新布局（幂等，不自动提交）',
        danger: true,
        needsBoard: false,
      },
      {
        name: 'rebuild',
        desc: '从 git 历史重建条目状态（clone 后恢复看板；仅 runtime 条目状态为空时允许，对 git 只读）',
        danger: true,
        long: true,
      },
    ],
  },
  {
    id: 'item',
    label: '条目生命周期',
    commands: [
      {
        name: 'new req',
        desc: '创建需求（缺省状态 submitted）',
        args: [{ label: '标题', required: true, placeholder: '一句话标题' }],
        options: '--desc 描述 · --accept 一步创建并接受',
      },
      {
        name: 'new bug',
        desc: '创建 Bug（一律独立 Bug，引入来源写 design.md）',
        args: [{ label: '标题', required: true, placeholder: '一句话标题' }],
        options: '--desc 描述 · --accept 一步创建并接受',
      },
      {
        name: 'claim',
        desc: '认领条目（accepted/planned → in-progress，原子锁）',
        args: [{ label: 'ID', required: true, placeholder: 'REQ-20260920-004' }],
        options: '--by 会话标识',
        agentOnly: true, // REQ-20260922-001：Agent 常规状态操作（根 AGENTS.md），与人工命令同组，看板隐藏
      },
      {
        name: 'rename',
        desc: '更改待接受条目标题与描述（仅待接受；--desc - 从 stdin 读多行）',
        args: [
          { label: 'ID', required: true, placeholder: 'REQ-20260920-004' },
          { label: '新标题', required: true, placeholder: '新标题（可省略仅改描述）' },
        ],
        options: '--desc 描述',
      },
      {
        name: 'delete',
        desc: '删除待接受条目（目录整体移除，不可恢复；一并清理关联工作区及专属且已提交的测试文件）',
        args: [{ label: 'ID', required: true, placeholder: 'REQ-20260920-004' }],
        danger: true,
      },
      {
        name: 'status',
        desc: '变更状态；accepted/planned/done 仅限人工在终端（或本界面）执行',
        args: [
          { label: 'ID', required: true, placeholder: 'REQ-20260920-004' },
          { label: '状态', required: true, placeholder: 'submitted|accepted|planned|in-progress|done' },
        ],
        options: '--force 越过未答项的确认完成拦截',
        danger: true,
      },
      {
        name: 'report',
        desc: '写 test-report.md 并标记待人工确认完成（开发收口，提交由系统自动完成）',
        args: [{ label: 'ID', required: true, placeholder: 'REQ-20260920-004' }],
        options: '--framework 名称 · --summary 摘要 · --by 会话 · --run RUN-ID',
        agentOnly: true, // REQ-20260922-001：Agent 常规状态操作（根 AGENTS.md），看板隐藏
      },
      {
        name: 'move',
        desc: '移动 Bug 归属（改挂需求或改独立）',
        args: [{ label: 'BUG-ID', required: true, placeholder: 'BUG-20260920-001' }],
        options: '--req REQ-ID | --standalone',
      },
      {
        name: 'prune-locks',
        desc: '清理失效认领锁（条目不在办 / 不存在 / 已过期）',
        options: '--dry-run 预览不删除',
        danger: true,
      },
    ],
  },
  {
    id: 'batch',
    label: 'AI 开发',
    agentOnly: true, // REQ-20260922-001：主调度建批 / worker 领取回执，整组看板隐藏
    commands: [
      { name: 'batch create', desc: '创建 AI 开发批次（有未结束批次时排队接续）' },
      { name: 'batch next', desc: 'worker 领取本批一项（原子预留 + 项目实施互斥）', options: '--batch ID · --by 会话' },
      { name: 'batch check', desc: '主调度最小核对（当前项 / 计数 / nextAction）', options: '--batch ID' },
      { name: 'batch summary', desc: '批次摘要（续接 / 看板用：当前执行、计数、提示词）', options: '--batch ID' },
      { name: 'batch pause', desc: '暂停 / 恢复后续领取（不停止在途执行）', options: '--off 恢复 · --batch ID' },
      { name: 'batch records', desc: '执行记录分页', options: '--offset N --limit N' },
      {
        name: 'batch delete',
        desc: '删除未在执行的批次（在途 / 待核对会被拒绝）',
        args: [{ label: 'BATCH-ID', required: true, placeholder: 'BAT-20260920-001' }],
        danger: true,
      },
    ],
  },
  {
    id: 'run',
    label: '执行回执',
    agentOnly: true, // REQ-20260922-001：worker 上报回执（RUN-ID 只存在于 Agent 会话），整组看板隐藏
    commands: [
      {
        name: 'run receipt',
        desc: '上报回执（reported 必带 --report-ref；阻塞 / 失败必带 --reason）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'run-20260921-001' },
          { label: '结果', required: true, flag: '--result', placeholder: 'reported|blocked|failed' },
        ],
        options: '--report-ref 文件（reported 必带） · --reason 短句',
      },
      {
        name: 'run release',
        desc: '释放未认领的预留（认领冲突换单等）',
        args: [{ label: 'RUN-ID', required: true, placeholder: 'run-20260921-001' }],
        options: '--reason 短句',
      },
      {
        name: 'run autocommit',
        desc: '重试收口自动提交（幂等；仅 reported 运行可重试）',
        args: [{ label: 'RUN-ID', required: true, placeholder: 'run-20260921-001' }],
        long: true,
      },
    ],
  },
  {
    id: 'hold',
    label: '人工决策',
    commands: [
      {
        name: 'hold declare',
        desc: 'worker 声明条目待人工决策（附问题清单，随后仍交 blocked 回执）',
        args: [{ label: 'ID', required: true, placeholder: 'REQ-20260920-004' }],
        options: '--question 问题（可多次） · --reason 短句 · --run RUN-ID · --by 会话',
        agentOnly: true, // REQ-20260922-001：worker 声明动作（人工入口是 hold answer/resume/cancel），看板隐藏
      },
      { name: 'hold list', desc: '待人工确认清单（等待时长 / 未答计数 / 原因）', options: '--all 全部' },
      { name: 'hold show', desc: '单条详情（问题清单 / 作答进度 / 事件留痕）', args: [{ label: 'ID', required: true, placeholder: 'REQ-20260920-004' }] },
      {
        name: 'hold answer',
        desc: '人工补决策（仅人工；支持草稿，缺项时复工禁用）',
        args: [
          { label: 'ID', required: true, placeholder: 'REQ-20260920-004' },
          { label: '问题号', required: true, placeholder: '1' },
          { label: '答复', required: true, placeholder: '答复文本' },
        ],
        options: '--note 补充 · --by 人工',
      },
      { name: 'hold resume', desc: '人工复工（决策齐备 → 条目回已计划队列重新取单）', args: [{ label: 'ID', required: true, placeholder: 'REQ-20260920-004' }], options: '--by 人工' },
      { name: 'hold cancel', desc: '人工作废声明（条目状态不变）', args: [{ label: 'ID', required: true, placeholder: 'REQ-20260920-004' }], options: '--note 说明' },
    ],
  },
  {
    id: 'confirm',
    label: '挂起确认',
    commands: [
      { name: 'confirm list', desc: '挂起确认清单（自动提交不完整 / AI 分析问题）', options: '--all 全部' },
      { name: 'confirm show', desc: '单条详情（文件状态 / 问题与作答 / 核验结果 / 事件留痕）', args: [{ label: 'ID', required: true, placeholder: 'REQ-20260920-004' }] },
    ],
  },
  {
    id: 'refine',
    label: 'AI 分析',
    agentOnly: true, // REQ-20260922-001：主调度建任务 / 子 Agent 领取回执，整组看板隐藏
    commands: [
      { name: 'refine create', desc: '创建完善任务（候选 = 已接受未完善；冻结候选与文档基线）', options: '--ids ID1,ID2' },
      { name: 'refine next', desc: '子 Agent 领取一项（refine 互斥；实时吸收新接受的单）', options: '--batch ID · --by 会话' },
      {
        name: 'refine done',
        desc: '完成回执（须真实改过条目文档）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'run-20260921-001' },
          { label: '要点', required: true, flag: '--summary', placeholder: '补全要点' },
        ],
      },
      {
        name: 'refine fail',
        desc: '失败回执',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'run-20260921-001' },
          { label: '短句', required: true, flag: '--reason', placeholder: '失败原因短句' },
        ],
      },
      { name: 'refine release', desc: '释放未回执的预留', args: [{ label: 'RUN-ID', required: true, placeholder: 'run-20260921-001' }] },
      { name: 'refine check', desc: '主调度最小核对（≤2KiB）', options: '--batch ID' },
      { name: 'refine summary', desc: '批次摘要（当前 / 计数 / 最近记录 / 提示词）', options: '--batch ID' },
      { name: 'refine pause', desc: '暂停 / 恢复后续领取', options: '--off 恢复 · --batch ID' },
      { name: 'refine abort', desc: '终止任务（剩余项出局；在途需人工停止子代理会话）', danger: true, options: '--batch ID' },
      { name: 'refine records', desc: '执行记录分页', options: '--offset N --limit N' },
    ],
  },
  {
    id: 'summary',
    label: '发布文档 AI 总结',
    agentOnly: true, // REQ-20260922-001：发布文档 AI 总结轮次回执，整组看板隐藏
    commands: [
      {
        name: 'summary start',
        desc: '启动一轮 AI 总结（返回 runId + 提示词；独立锁 summary，与实施 / 完善互不占用）',
        args: [{ label: 'BLD-ID', required: true, flag: '--id', placeholder: 'BLD-20260921-001' }],
        options: '--by 会话',
      },
      {
        name: 'summary file',
        desc: '逐文件进度回执（正在总结 / 已总结待审核）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'run-20260921-001' },
          { label: '文件名', required: true, flag: '--file', placeholder: 'README.md' },
          { label: '状态', required: true, flag: '--state', placeholder: 'summarizing|summarized' },
        ],
      },
      {
        name: 'summary done',
        desc: '完成回执',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'run-20260921-001' },
          { label: '要点', required: true, flag: '--summary', placeholder: '总结要点' },
        ],
      },
      {
        name: 'summary fail',
        desc: '中断回执（不悬挂「正在总结」，可重启续跑）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'run-20260921-001' },
          { label: '短句', required: true, flag: '--reason', placeholder: '中断原因短句' },
        ],
      },
      { name: 'summary show', desc: '进度视图（x/4、当前文件、锁占用）' },
    ],
  },
  {
    id: 'translate',
    label: '发布文档 AI 翻译',
    agentOnly: true, // REQ-20260922-001：发布文档 AI 翻译轮次回执，整组看板隐藏
    commands: [
      {
        name: 'translate start',
        desc: '启动一轮 AI 翻译（默认语言 4/4 已审核才可启动；独立锁 translate，与总结 / 分析 / 开发互不占用）',
        args: [{ label: 'BLD-ID', required: true, flag: '--id', placeholder: 'BLD-20260921-001' }],
        options: '--by 会话',
      },
      {
        name: 'translate file',
        desc: '逐文件进度回执（正在翻译 / 已翻译待审核）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'tr-20260921-001' },
          { label: '文件名', required: true, flag: '--file', placeholder: 'README_en.md' },
          { label: '状态', required: true, flag: '--state', placeholder: 'translating|translated' },
        ],
      },
      {
        name: 'translate done',
        desc: '完成回执',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'tr-20260921-001' },
          { label: '要点', required: true, flag: '--summary', placeholder: '翻译要点' },
        ],
      },
      {
        name: 'translate fail',
        desc: '中断回执（不悬挂「正在翻译」，可重启续跑）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'tr-20260921-001' },
          { label: '短句', required: true, flag: '--reason', placeholder: '中断原因短句' },
        ],
      },
      { name: 'translate show', desc: '进度视图（x/N、当前文件、锁占用）' },
    ],
  },
  {
    id: 'docscheck',
    label: '发布文档 AI 校对',
    agentOnly: true, // REQ-20260924-001：发布文档 AI 校对轮次回执，整组看板隐藏
    commands: [
      {
        name: 'docscheck start',
        desc: '启动一轮 AI 校对（默认语言文件错别字与行文规范核查；返回 runId + 提示词；独立锁 docscheck）',
        args: [{ label: 'BLD-ID', required: true, flag: '--id', placeholder: 'BLD-20260924-001' }],
        options: '--by 会话',
      },
      {
        name: 'docscheck file',
        desc: '逐文件结果回执（核查中 / 通过 / 发现问题，fail 必带 --issues）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'chk-20260924-001' },
          { label: '文件名', required: true, flag: '--file', placeholder: 'README.md' },
          { label: '状态', required: true, flag: '--state', placeholder: 'checking|pass|fail' },
        ],
        options: '--issues 问题清单',
      },
      {
        name: 'docscheck done',
        desc: '完成回执（核查结果自动上报看板展示）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'chk-20260924-001' },
          { label: '要点', required: true, flag: '--summary', placeholder: '校对要点' },
        ],
      },
      {
        name: 'docscheck fail',
        desc: '中断回执（不悬挂「核查中」，可重启续跑）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'chk-20260924-001' },
          { label: '短句', required: true, flag: '--reason', placeholder: '中断原因短句' },
        ],
      },
      { name: 'docscheck show', desc: '结果视图（pass/fail/pending、问题清单）' },
    ],
  },
  {
    id: 'skillscheck',
    label: 'AI 技能核对',
    agentOnly: true, // REQ-20261201-007：技能文档核对轮次回执，整组看板隐藏
    commands: [
      {
        name: 'skillscheck start',
        desc: '启动一轮 AI 技能核对（以已审核发布文档为口径只读核对 skills/ 技能文档；返回 runId + 提示词；独立锁 skillscheck）',
        args: [{ label: 'BLD-ID', required: true, flag: '--id', placeholder: 'BLD-20261201-007' }],
        options: '--by 会话',
      },
      {
        name: 'skillscheck issue',
        desc: '回执一条建议（过时 = 替换原文片段；缺失 = 在位置后插入；--orig / --new 不可省略）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'skc-20261201-120000-a1b2' },
          { label: '技能文档路径', required: true, flag: '--file', placeholder: 'skills/demo-skill/SKILL.md' },
          { label: '类型', required: true, flag: '--type', placeholder: '过时|缺失' },
        ],
        options: '--at 位置 · --orig 原文片段 · --new 替换文字 · --note 说明',
      },
      {
        name: 'skillscheck done',
        desc: '完成回执（建议自动回显看板，供人工逐条接受 / 拒绝）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'skc-20261201-120000-a1b2' },
          { label: '要点', required: true, flag: '--summary', placeholder: '核对要点' },
        ],
      },
      {
        name: 'skillscheck fail',
        desc: '中断回执（看板显示原因并提供重试入口）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'skc-20261201-120000-a1b2' },
          { label: '短句', required: true, flag: '--reason', placeholder: '中断原因短句' },
        ],
      },
      { name: 'skillscheck show', desc: '结果视图（技能文档清单 / 建议 / 决断）' },
    ],
  },
  {
    id: 'apidocs',
    label: 'API 接口文档查漏补缺',
    agentOnly: true, // BUG-20261207-007：接口文档查漏补缺轮次回执（回执命令需要 RUN-ID、启动命令
    // 把提示词交给 AI、人工侧定稿与差异决断已由「文档与翻译」页专属接口承接），整组看板隐藏——
    // 与 docscheck / skillscheck 同口径（REQ-20260922-001）
    commands: [
      {
        name: 'apidocs start',
        desc: '生成 API-export.md / API-bin.md 初稿并返回查漏补缺提示词（检测 package.json 与 scripts/tests/{export,bin}；独立锁 apidocs）',
        args: [{ label: 'BLD-ID', required: true, flag: '--id', placeholder: 'BLD-20261207-001' }],
        options: '--by 会话',
      },
      {
        name: 'apidocs issue',
        desc: '回执一条差异（缺失 = 代码里有、初稿没有或写错；多余 = 初稿里有、代码里没有或已变）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'api-20261207-120000-a1b2' },
          { label: '文件名', required: true, flag: '--file', placeholder: 'API-export.md|API-bin.md' },
          { label: '类型', required: true, flag: '--type', placeholder: '缺失|多余' },
        ],
        options: '--symbol 接口名或命令名 · --new 修改方案 · --note 说明',
      },
      {
        name: 'apidocs done',
        desc: '收尾回执（差异自动回显看板，供人工逐条接受 / 拒绝）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'api-20261207-120000-a1b2' },
          { label: '要点', required: true, flag: '--summary', placeholder: '核对要点' },
        ],
      },
      {
        name: 'apidocs fail',
        desc: '中断回执（看板显示原因并提供重试入口）',
        args: [
          { label: 'RUN-ID', required: true, placeholder: 'api-20261207-120000-a1b2' },
          { label: '短句', required: true, flag: '--reason', placeholder: '中断原因短句' },
        ],
      },
      { name: 'apidocs show', desc: '视图（初稿全文 / 差异 / 决断 / 状态；缺省最新 run）', args: [{ label: 'RUN-ID', required: true, placeholder: 'api-20261207-120000-a1b2' }] },
      {
        name: 'apidocs draft-prompt',
        desc: '重新输出查漏补缺提示词（缺省 --run 用该版本最新 run）',
        args: [{ label: 'BLD-ID', required: true, flag: '--id', placeholder: 'BLD-20261207-001' }],
        options: '--run RUN-ID',
      },
      {
        name: 'apidocs finalize',
        desc: '定稿：初稿写入项目根并登记为发布文档（差异全部决断后才可用）',
        args: [{ label: 'BLD-ID', required: true, flag: '--id', placeholder: 'BLD-20261207-001' }],
        options: '--by 会话',
      },
    ],
  },
  {
    id: 'deps',
    label: '依赖库调试',
    commands: [
      { name: 'deps list', desc: '列出当前项目依赖清单与各库调试状态（--json 输出与依赖清单接口同构的 JSON）', options: '--json' },
      {
        name: 'deps debug',
        desc: '打开 / 关闭依赖库本地调试模式（与设置页「依赖库调试」同一落盘与机制命令：npm 本地链接装回与恢复、SwiftPM 联调开关；命令原文见设置页机制说明）',
        args: [{ label: '库名', required: true, placeholder: 'demo-lib' }],
        options: '--on 打开 · --off 关闭（二选一）',
      },
    ],
  },
  {
    id: 'query',
    label: '查询',
    commands: [
      { name: 'list', desc: '列出条目（含各状态计数）', options: '--type req|bug · --status 状态 · --json' },
      { name: 'show', desc: '查看条目详情（文档清单 / 历史 / 最近报告）', args: [{ label: 'ID', required: true, placeholder: 'REQ-20260920-004' }], options: '--json' },
      { name: 'commit log', desc: '查该单全部提交（账本与 git 历史合并，只读）', args: [{ label: 'ITEM-ID', required: true, placeholder: 'REQ-20260920-004' }] },
      { name: 'commit which', desc: '从提交反查条目（消息含单号 REQ-/BUG-）', args: [{ label: 'HASH 或消息', required: true, placeholder: 'abc1234' }] },
    ],
  },
  {
    id: 'serve',
    label: '服务',
    commands: [
      {
        name: 'serve',
        desc: '后台启动看板服务（已运行且版本一致时复用现有实例；磁盘代码较新时自动重启）',
        options: '--port N --open --log FILE',
        serve: true,
        needsBoard: false,
      },
    ],
  },
];

// 扁平命令清单（生成 / 测试 / 白名单查找共用）。
// agentOnly 归一化：组级或命令级任一标记即视为 AI Agent 工作流命令（REQ-20260922-001），
// findCommand / validateRunRequest / 前端表单消费同一口径。
function f_allCommands() {
  return f_CLI_GROUPS.flatMap((g) => g.commands.map((c) => ({ ...c, agentOnly: !!(c.agentOnly || g.agentOnly), group: g.id, groupLabel: g.label })));
}

// 按完整命令名精确查找（'batch delete'；白名单不接受前缀或别名）
function f_findCommand(name) {
  const n = String(name || '').trim();
  return f_allCommands().find((c) => c.name === n) || null;
}

// 看板可见清单（REQ-20260922-001）：过滤 agentOnly 分组 / 命令，返回副本（不改注册表本体）。
// 服务端 GET /api/cli/commands 的唯一分组来源——整组隐藏的分组不出现（无空分组标题残留），
// 组内隐藏的命令从所属分组消失、分组标题与其余命令保留。
function i_visibleGroups() {
  return f_CLI_GROUPS
    .filter((g) => !g.agentOnly)
    .map((g) => ({ ...g, commands: g.commands.filter((c) => !c.agentOnly) }));
}

// 白名单校验（服务端 /api/cli/run 的唯一放行口径）：
// - 命令必须精确命中注册表（未注册一律拒绝——本模块不得成为任意命令执行通道）；
// - agentOnly 命令（REQ-20260922-001）白名单内也拒绝网页下发：RUN-ID / 批次 ID / 会话标识
//   等上下文只存在于 Agent 会话，网页（人工入口）执行无意义，防绕过界面直接调接口；
// - disabled 命令白名单内也拒绝执行（自研终端安装器退役后现清单无 disabled 命令，
//   该防线保留给后续确需「仅限终端」的命令——REQ-20261116-001）；
// - args 必须是字符串数组（逐个传递给子进程，不经 shell 拼接）；
// - args 携带 --dir 拒绝：项目根由服务端统一注入，不允许篡改下发目标。
function i_validateRunRequest(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: '请求体必须是 JSON 对象' };
  const { command, args } = body;
  if (typeof command !== 'string' || !command.trim()) {
    return { ok: false, error: 'command 必须是非空命令名字符串' };
  }
  const spec = f_findCommand(command);
  if (!spec) {
    return { ok: false, error: `未注册命令：${command.trim()}（白名单仅接受命令清单内命令）` };
  }
  if (spec.agentOnly) {
    return { ok: false, error: `命令 ${spec.name} 属 AI Agent 会话工作流命令（RUN-ID / 批次 ID / 会话标识只存在于 Agent 会话），不提供网页下发` };
  }
  if (spec.disabled) {
    return { ok: false, error: `命令 ${spec.name} 不提供界面下发（本机终端操作），请在终端执行` };
  }
  if (!Array.isArray(args)) {
    return { ok: false, error: 'args 必须是字符串数组（参数逐个传递给子进程，不经 shell 拼接）' };
  }
  for (const a of args) {
    if (typeof a !== 'string') {
      return { ok: false, error: 'args 中每一项都必须是字符串' };
    }
    if (a === '--dir' || a.startsWith('--dir=')) {
      return { ok: false, error: '不允许在参数中携带 --dir：项目根由服务端统一注入' };
    }
  }
  // 必填参数校验（前端表单就近提示为主，服务端再拦一层，防绕过表单直接调接口）：
  // 位置参数按声明顺序计数；带值旗标要求 args 中出现该旗标且带值（--flag 值 或 --flag=值）。
  const requiredPos = (spec.args || []).filter((a) => !a.flag && a.required);
  if (args.length < requiredPos.length) {
    return { ok: false, error: `缺少必填位置参数：${requiredPos.map((a) => a.label).join('、')}` };
  }
  for (const a of (spec.args || [])) {
    if (!a.flag || !a.required) continue;
    const i = args.indexOf(a.flag);
    const eqForm = args.some((x) => x.startsWith(`${a.flag}=`));
    if ((i === -1 && !eqForm) || (i !== -1 && !eqForm && i === args.length - 1)) {
      return { ok: false, error: `缺少必填选项 ${a.flag}（${a.label}）` };
    }
  }
  return { ok: true, spec, tokens: spec.name.split(' '), args };
}

export  { i_EXCLUDED_PREFIXES, i_visibleGroups, i_validateRunRequest };
