'use strict';
// 构建模块前端（REQ-20260913-001，版本管理 + 分支浏览与同步）—— 由 app.js 在 view=build 时激活。
// 界面（REQ-20261207-004 布局迁移后）：左缘竖向导航「版本计划 / 分支浏览」（沿用需求模块状态栏
// chips 形态）；「版本计划」内容区顶部为版本多页签行（每版本一个页签，默认前 3 个 +「更多」展开），
// 下方为选中版本全宽详情（五步流程）；版本操作（AI 完善 / 编辑 / 删除）在详情概况步操作行，
// 合并入 main 在「挑选合并」步；「分支浏览」内容区：左分支列表（当前 / 本地 / 远端分组）+ 右提交记录。
// 语义边界（与后端一致，design.md 落定口径）：
//   - 仅「待测试中已合入」的需求单 / Bug 单可纳入版本（REQ-20261210-003，原 BUG-20260913-001
//     的仅 done 口径随条目完成改为「发布成功自动完成」而修订）：新建版本 / 添加条目候选只列
//     待测试（开发中且已上报）且关联提交已合回 dev 的条目（后端接口已收窄，前端再过滤一次
//     防御旧数据）；无候选时给明确空态；
//   - 一条目至多纳入一个版本（BUG-20260914-004）：已纳入任一版本（draft/merging/merged/failed
//     任一状态）的条目不再出现在新建 / 添加候选（后端已收窄，前端据 state.versions 再过滤一次
//     防御旧缓存）；空态区分「无待测试已合入条目」与「候选条目均已被版本占用」；服务端对跨版本重复
//     纳入兜底拒绝；从 draft/failed 版本移出或删除版本后条目重新可选；
//   - 新建版本 / 添加条目走右侧侧拉面板：选单支持全选 / 全不选；REQ-20260927-002 起
//     勾选条目即整组自动关联该条目全部自动口径提交（账本核验 ∪ 主题末尾单号严格归属，
//     自动集为空时回退宽口径命中最新 1 个并标注回退来源），以只读清单展示（旧→新、
//     来源徽标），不提供逐个提交的增删入口（调整走版本详情换选）；宽口径命中仅折叠
//     展示「另有 N 个宽口径命中未关联」只读提示；
//   - 「AI 完善」（原「提示词与回答回填」，BUG-20260913-004 更名）为同一弹窗两段式：上段复制提示词、
//     下段粘贴回答解析回填，无需关闭再打开；解析成功后预览区为可编辑表单（REQ-20260913-006）——
//     名称 / 描述预填解析值，可直接修改，「应用」保存编辑后的值（回答原文是唯一解析来源，
//     重新解析以最新结果预填并覆盖未保存的手工修改）；
//   - 合并入 main 前弹确认框（列 commit 清单），确认即授权；执行中禁用重复触发；
//   - 删除版本（REQ-20260913-004）必经确认弹窗：按状态差异化提示（draft/failed 不可恢复，
//     merged 仅移除看板记录；merging 禁删）；执行中确认键禁用防重复，成功后列表与详情同步回落；
//   - 分支浏览只读；同步仅「和远端同步（fetch --prune）」（原「同步远端」，BUG-20260914-005 更名）
//     与本地分支「推送」两个显式入口；
//   - 非 git 仓库显示引导空态，不出现可点击但必然失败的入口。
// BUG-20260915-014：右侧版本详情新增「概况 / 发布」页签——发布记录按当前项目 + 当前版本
//（bldId）就地展示（列表 / 详情 / 预检 / 计划确认 / 重试沿用现有产品发布流程与允许状态），
// 「查看发布记录」与创建成功后的落点均为本页签，不再跳转被暂态隐藏的发布模块（旧跨模块
// 跳转即缺陷根因：setView 对不在 VIEWS 白名单的旧深链回落需求模块）。
// 状态机：loading → ready | error（读取失败重试）；发布页签数据独立
//（idle → loading → ready | error，详情 detailPhase 单独管理）。

const ATBBuild = (() => {
  // View 仅注入状态与展示能力，业务实现由 action 工厂持有。
  let actionInstance;
  function buildActions() {
    if (!actionInstance) actionInstance = window.ATBActions.build.createBuildActions({
      focusPlanEditor: () => { try { $('#bldPlanNameInput')?.focus(); } catch (error) { console.debug('build：计划名称输入框聚焦失败（测试环境无 DOM），忽略', error); } },
      applyPendingRestore: (...args) => applyPendingRestore(...args),
      BETA_POLL_MS,
      CUSTOM_DOC_KEY_MAX,
      CUSTOM_DOC_MAX,
      DEFAULT_DOC_LANGS,
      DOCS_FLOW_LABEL,
      DOC_KEYS,
      DOC_SINGLE_KEYS,
      HASH_RE,
      INFO_DESC_MAX,
      INFO_NAME_MAX,
      MERGE_PARTIAL_LABEL,
      PUBLISHED_READ_ONLY,
      RELEASE_POLL_MS,
      SUMMARY_POLL_MS,
      copyText: (...args) => copyText(...args),
      focusPlanError: (...args) => focusPlanError(...args),
      openPublishConfirm: (...args) => openPublishConfirm(...args),
      removeEditDialog: () => $('#bldEditWrap')?.remove(),
      removeReviewDialog: () => $('#bldReviewWrap')?.remove(),
      focusEditIssue: () => focusEditIssue(),
      requestSessionOpen: (url) => { location.href = url; },
      readPublishVersion: (...args) => readPublishVersion(...args),
      readPushRemote: (...args) => readPushRemote(...args),
      render: (...args) => render(...args),
      renderPreservingDocsScroll: (...args) => renderPreservingDocsScroll(...args),
      resetItemsList: (...args) => resetItemsList(...args),
      selectBranch: (...args) => selectBranch(...args),
      selectVersion: (...args) => selectVersion(...args),
      short: (...args) => short(...args),
      state,
      syncAnswerDraft: (...args) => syncAnswerDraft(...args),
      syncPlanEditDraft: (...args) => syncPlanEditDraft(...args),
      // BUG-20261102-002：子页签切换落快照接线——actions setTab 出口经此派发 atb:build-state
      //（notify 为 IIFE 尾部 const，注入字面量早于其声明求值，箭头体调用时解引用规避 TDZ）。
      notifyState: (...args) => notify(...args),
      toast: (...args) => i_toast(...args)
    });
    return actionInstance;
  }

  function readPublishVersion() { return $('#buildView')?.querySelector('#bldRelVersion')?.value; }
  function focusPlanError(field) { try { $(field === 'name' ? '#bldPlanNameInput' : '#bldPlanDescInput')?.focus(); } catch (error) { console.debug('build：计划错误字段聚焦失败（测试环境无 DOM），忽略', error); } }
  function readPushRemote() { return $('.bld-push-remote', $('#buildView'))?.value; }

  const $ = (s, i_el = document) => i_el.querySelector(s);

  const STATUS_LABEL = { draft: '计划中', merging: '合并中', merged: '已合并', failed: '失败' };
  const STATUS_CLS = { draft: 'st-mute', merging: 'st-run', merged: 'st-ok', failed: 'st-fail' };
  // BUG-20260915-014：发布页签运行状态标签（沿用 release.js 产品发布口径：succeeded 为
  //「已发布」，与版本计划的「已合并」区分；draft 是草稿，不显示为已发布）
  const REL_STATUS_LABEL = { draft: '草稿', prechecking: '预检', running: '进行中', 'waiting-manual': '等待人工', succeeded: '已发布', failed: '失败', canceled: '已取消' };
  const TABS = [['versions', '版本计划'], ['branches', '分支浏览']];
  const HASH_RE = /^[0-9a-f]{40}$/i;
  // REQ-20260915-003：关联条目联合列表每页条数——产品参数待确认（条目 README「待确认」：
  // 演示用 5 条不代表产品默认值），先取 10（版本关联单通常个位到十位数，10 条平衡翻页与扫视）
  const ITEMS_PAGE_SIZE = 10;
  // REQ-20260921-014：版本信息编辑长度上限——镜像 scripts/lib/build-store.mjs 的
  // NAME_MAX / DESC_MAX（客户端校验只做就地拦截，数据层校验兜底双保险）
  const INFO_NAME_MAX = 80;
  const INFO_DESC_MAX = 4000;
  // BUG-20260928-012：发布执行轮询间隔（3 秒一轮；执行无中间进度界面，结束直接出结果面板）
  const RELEASE_POLL_MS = 3000;

  const state = window.ATBActions?.build?.createBuildState() || {};

  const i_esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // 按浏览器本地时区展示；发布时间保留秒，其余构建时间保留分钟。
  const i_fmtTime = (iso, withSeconds = false) => {
    const d = new Date(iso);
    if (iso == null || iso === '' || Number.isNaN(d.getTime())) return '—';
    const p = (n) => String(n).padStart(2, '0');
    const minute = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
    return withSeconds ? `${minute}:${p(d.getSeconds())}` : minute;
  };
  const fmtTimeLocal = (iso) => i_fmtTime(iso, true);
  const short = (h) => String(h || '').slice(0, 8);
  // BUG-20260913-005：透传 isErr（错误 toast 与普通提示在任务面板口径下有样式差异）
  const i_toast = (m, isErr) => { try { if (typeof window !== 'undefined' && window.f_toast) window.f_toast(m, isErr); } catch (error) { console.warn('toast 调用失败（不阻断流程）', error); } };

  function api(path, opts = {}) {
    return buildActions().api(...arguments);
  }
  const post = (...args) => buildActions().post(...args);
  const errOf = (...args) => buildActions().errOf(...args);

  /* ---------- 纯函数（导出供测试与面板复用） ---------- */

  // REQ-20261210-003 口径：候选只含「待测试中已合入」条目——候选接口已在后端收窄，
  // 前端再过滤一次防御旧缓存 / 混杂数据，保证界面与数据口径一致。
  function scopeCandidates(items) {
    return buildActions().scopeCandidates(...arguments);
  }

  // BUG-20260914-004 口径：一条目至多纳入一个版本——已纳入任一版本（draft/merging/merged/
  // failed 任一状态）的条目视为占用。候选接口已在后端源头收窄，前端据 state.data.versions
  // 再过滤一次防御旧缓存 / 混杂数据（占用状态可跨版本任一状态成立，与版本状态机无关）。
  function occupiedItemIds(versions) {
    return buildActions().occupiedItemIds(...arguments);
  }

  // REQ-20260929-001：全部已完成候选均可纳入版本，空提交不影响条目选择。
  function selectableCandidates(items) {
    return buildActions().selectableCandidates(...arguments);
  }

  // BUG-20260921-015：版本条目多提交口径（纯函数）——条目关联的全部提交 = commits 数组
  //（服务端补齐），旧单提交形态兜底 [commit]；关联列表 / 搜索 / 合并确认清单均按此展开。
  function commitsOf(it) {
    return buildActions().commitsOf(...arguments);
  }

  // REQ-20260927-002（纯函数，渲染 / payload / 测试共用）：条目的整组自动关联提交集。
  // 服务端 commitMeta（{ hash, subject, source }，source ∈ 'ledger' 账本核验 /
  // 'attribution' 主题末尾单号严格归属，旧→新）直读；自动集为空时回退宽口径命中
  //（broadCommits，旧→新）中最新的 1 个（source 'fallback'，标注回退来源，保证条目
  // 仍可加入版本）；旧候选 payload（无元数据键，如部署间隙缓存 / 测试旧形态）防御回退为
  // 已知全部 commits（无位置信息，不做「最新 1 个」裁剪避免丢提交）。恒返回
  // [{ hash, subject, source }]，hash 小写 40 位。
  function autoAssociationOf(it) {
    return buildActions().autoAssociationOf(...arguments);
  }

  // REQ-20260927-002（纯函数）：宽口径命中（未进自动关联集）——「另有 N 个宽口径命中未
  // 关联」折叠行只读展示数据源，不参与自动关联与保存 payload。
  function broadHitsOf(it) {
    return buildActions().broadHitsOf(...arguments);
  }

  // REQ-20260915-003：关联条目联合行过滤（纯函数，渲染与测试共用）——一条关联单及其全部
  // commit 为一个联合行；关键词覆盖条目 ID、标题与完整/短 commit 哈希（短哈希是完整哈希的
  // 前缀，包含匹配天然覆盖）；忽略英文大小写、去首尾空白、按包含关系匹配、保持原顺序。
  // 字段间以 \t 分隔，避免标题结尾与哈希开头在拼接边界串出假词误命中。
  // BUG-20260921-015：多提交条目按全部提交哈希参与匹配。
  function filterVersionItems(items, q) {
    return buildActions().filterVersionItems(...arguments);
  }

  // REQ-20260915-003：关联列表分页（纯函数）——页码从 1 起；页码越界回落最后有效页
  // （数据减少导致当前页失效时回退）；零结果 total=0 / pages=0（不产生可翻页的虚假页数）。
  function paginateItems(list, page, size) {
    return buildActions().paginateItems(...arguments);
  }

  // BUG-20260914-009：提交记录分页条（纯函数，渲染与测试共用）——上一页 / 页码（首末 + 当前±1，
  // 中间折叠 …）/ 下一页 + 每页条数下拉（20/50/100）+「第 x–y 条 / 共 N 条」进度。
  function logPagerHtml(page, pages, size, total) {
    const p = Math.max(1, Math.min(pages, page));
    const start = (p - 1) * size;
    const len = Math.max(0, Math.min(size, total - start));
    const want = [];
    for (let i = 1; i <= pages; i++) {
      if (i === 1 || i === pages || Math.abs(i - p) <= 1) want.push(i);
      else if (want[want.length - 1] !== '…') want.push('…');
    }
    const nums = want.map((w) => w === '…'
      ? '<span class="bld-log-gap">…</span>'
      : `<button type="button" data-pg="${w}"${w === p ? ' class="on" aria-current="page"' : ''}>${w}</button>`).join('');
    const sizes = [20, 50, 100].map((n) => `<option value="${n}"${n === size ? ' selected' : ''}>${n} 条/页</option>`).join('');
    return `
      <div class="bld-log-pager" role="navigation" aria-label="提交记录分页">
        <button type="button" data-pg="prev"${p <= 1 ? ' disabled' : ''}>上一页</button>
        ${nums}
        <button type="button" data-pg="next"${p >= pages ? ' disabled' : ''}>下一页</button>
        <select id="bldLogSize" aria-label="每页条数">${sizes}</select>
        <span class="bld-log-range">第 ${start + 1}–${start + len} 条 / 共 ${total} 条</span>
      </div>`;
  }

  // REQ-20260914-002：命中关键词高亮（可选增强落地口径）——转义后按大小写不敏感固定子串
  // 切分包裹 <mark>（非正则；q 空或未命中返回纯转义文本）。toLowerCase 改变长度的大小写
  // 特例（罕见 Unicode）下退回纯转义，保证不切错位。
  function markMatch(text, q) {
    const s = String(text == null ? '' : text);
    const kw = String(q || '');
    if (!kw) return i_esc(s);
    const lower = s.toLowerCase();
    const kLower = kw.toLowerCase();
    if (lower.length !== s.length || kLower.length !== kw.length) return i_esc(s);
    const i = lower.indexOf(kLower);
    if (i < 0) return i_esc(s);
    const end = i + kw.length;
    return i_esc(s.slice(0, i)) + '<mark>' + i_esc(s.slice(i, end)) + '</mark>' + markMatch(s.slice(end), kw);
  }

  // REQ-20260921-006 提示词缓存命中优化：静态段（任务句 + 综合要求 + 回答格式约定）在前，
  // 随版本变化的值（版本号 / 当前名称描述 / 关联条目清单）收敛到尾部「运行参数」区——
  // 不同版本的提示词共享逐字一致的公共前缀。回答格式约定与 parseAnswer 解析口径不变。
  function buildPrompt(v) {
    return buildActions().buildPrompt(...arguments);
  }

  // 解析 Agent 回答（约定：以「版本名称：」「版本描述：」起行；名称必含，描述可空）
  function parseAnswer(text) {
    return buildActions().parseAnswer(...arguments);
  }

  /* ---------- 数据 ---------- */

  async function refresh() {
    return buildActions().refresh(...arguments);
  }

  // REQ-20260915-003：切换选中版本——清空关联列表搜索（关键词与草稿）并回第一页
  //（口径同分支浏览切分支重置搜索）；同时清行内编辑态，与原卡片点击行为一致。
  // BUG-20260915-014：一并清空发布页签数据（旧版本记录 / 选中运行 / 错误不带入新版本）。
  // REQ-20260920-003：五步流程数据与轮询一并重置（step 回「版本计划」，旧版本轮询停止）。
  function selectVersion(id) {
    return buildActions().selectVersion(...arguments);
  }

  // REQ-20260915-003：重置关联列表搜索与分页状态（切换版本 / 切换项目 / 恢复快照时）
  function resetItemsList() {
    return buildActions().resetItemsList(...arguments);
  }

  async function enter(project) {
    const r = await buildActions().enter(...arguments);
    // enter 完成（含刷新快照恢复落位）后重发浏览态事件：boot 时 setView 的快照保存早于
    // enter 异步完成，先落了未恢复值（selVerId 为 null），不重发会把好快照覆盖掉、下次刷新丢选中
    window.dispatchEvent?.(new CustomEvent('atb:build-state'));
    return r;
  }

  async function loadBranches() {
    return buildActions().loadBranches(...arguments);
  }

  // BUG-20260914-009：选中分支查看提交记录（分页）——切换分支重置回第一页（page 可省略）。
  // REQ-20260914-002：切换分支同时重置搜索（关键词与草稿清空、回默认列表）；同分支重载
  //（「⟳ 和远端同步」后 doSync 内本函数同名重载链路）不重置，保持关键词口径重查。
  function selectBranch(branch, page = 1) {
    return buildActions().selectBranch(...arguments);
  }

  // 加载指定页提交记录：请求带 limit/offset；翻页失败保留已加载内容（页码回退）+
  // 行内错误与重试入口；首次加载失败维持原口径（清空 + error 态）。
  // REQ-20260914-002：logQuery 非空时请求附加 q（服务端全量匹配分页，能命中当前页之外的提交）。
  // REQ-20260921-002：搜索请求附 mode（highlight = 数据集不变 + 命中清单；filter = 祖先闭包保留集）。
  async function loadLog(page = 1) {
    return buildActions().loadLog(...arguments);
  }

  // REQ-20260921-002：切换搜索模式——radio change 触发；已有生效关键词时带词重查回第一页
  //（两模式服务端口径不同：闭包保留集 vs 命中清单），无关键词仅切视图。
  function setLogSearchMode(mode) {
    return buildActions().setLogSearchMode(...arguments);
  }

  // REQ-20260914-002：提交搜索——提交当前输入框草稿为生效关键词并回第一页；
  // 空白关键词等同清除（恢复默认列表）；执行中（loading）忽略重复触发。
  function submitLogSearch() {
    return buildActions().submitLogSearch(...arguments);
  }

  // REQ-20260914-002：清除搜索——关键词与草稿清空，回默认全量分页列表第一页。
  function clearLogSearch() {
    return buildActions().clearLogSearch(...arguments);
  }

  function gotoLogPage(page) {
    return buildActions().gotoLogPage(...arguments);
  }

  function retryLogPage() {
    return buildActions().retryLogPage(...arguments);
  }

  function setLogPageSize(size) {
    return buildActions().setLogPageSize(...arguments);
  }

  /* ---------- REQ-20260921-002 提交树（vendored @gitgraph/js 渲染 + 数据适配纯函数） ---------- */

  // 泳道配色（浅 / 深两套，与 --git-lg* 调色板同源；gitgraph 模板需具体色值，深浅切换重画树）
  const TREE_COLORS_LIGHT = ['#2563eb', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#16a34a'];
  const TREE_COLORS_DARK = ['#60a5fa', '#fbbf24', '#a78bfa', '#22d3ee', '#f87171', '#4ade80'];

  // BUG-20260921-007：双支并集泳道名判定——heads 双支在位且行数据带 side 时返回
  // [主分支名, 'dev']（主分支取非 dev 头，dev 头按 DEV_BRANCH 命名；服务端口径 [main, dev]），
  // 否则 null（单支模式）。treeData 与 mountTree 共用，保证数据面与渲染面判定一致。
  function dualLogNames(heads, commits) {
    const hs = (Array.isArray(heads) ? heads : []).filter((x) => x && x.name && x.hash);
    if (hs.length < 2) return null;
    if (!(Array.isArray(commits) ? commits : []).some((c) => c && (c.side === 'main' || c.side === 'dev'))) return null;
    const dev = hs.find((x) => x.name === 'dev') || hs[1];
    const main = hs.find((x) => x !== dev) || hs[0];
    return [main.name, dev.name];
  }

  // BUG-20260921-007：泳道序比较器（gitgraph compareBranchesOrder）——主分支恒 0（蓝）、
  // dev 恒 1（黄），不随页内首次出现顺序跳变（翻页 / 搜索 / 刷新颜色稳定）；其余名排后。
  function laneOrderOf(names) {
    const order = (n) => (n === names[0] ? 0 : n === names[1] ? 1 : 2);
    return (a, b) => order(a) - order(b);
  }

  // 纯函数：commits（新→旧，含 parents / tags / side / heads 上下文）→ @gitgraph/js import()
  // 支持的扁平 DAG 数组（git2json 形态：author 为对象、refs 数组、`tag: ` 前缀识别标签）。
  // BUG-20260921-007 根因与修复（两缺陷同源：gitgraph 只渲染「分支 ref 沿首父链可达 ∪ 合并
  // 闭包」的提交，且泳道色按分支名首次出现顺序分配）：
  // - 双支并集（heads ≥2 且带 side）：每侧以「本页该侧最新行」为锚（heads 命中页内即头行——
  //   第 1 页行为不变；第 2 页起仍有身份，dev 不再变蓝），并把 parents[0] 改写为同侧页内链
  //   （同侧真实父优先，否则接到下方最近同侧行），保证整页提交从本侧锚首父可达（零丢弃）；
  //   跨侧父保留为附加父（合并 / 分叉曲线由 gitgraph 绘制）；最老 main 行补挂主分支名锚，
  //   使共享历史的 branchToDisplay 恒为主分支名（主蓝 / dev 黄不随页内交错顺序翻转）。
  // - 单支（无 side）：parents 仍按集合内截断保真（REQ-20260920-001 G 组「不虚构父边」口径），
  //   页外断层泳道（合并提交在更早页、gitgraph 锚链与合并闭包均不可达）以「分支名·n」续锚
  //   补覆盖，杜绝第 3 页起空白。
  // - refs：锚行带分支名（gitgraph 渲染分支名标签，标签只出现在 ref 最终指向的头行）；
  //   tags 以 `tag: <名>` 进入 refs。
  // - mergeParents 仍按原集合内父计数（渲染层合并标识与详情口径不变）。
  function treeData(commits, { heads = [], branchName = null } = {}) {
    const list = Array.isArray(commits) ? commits : [];
    const shown = new Set(list.map((c) => c && c.hash));
    const headByHash = new Map((Array.isArray(heads) ? heads : [])
      .filter((x) => x && x.name && x.hash).map((x) => [x.hash, x.name]));
    const dualNames = dualLogNames(heads, list);
    const anchorAt = new Map(); // 行序号 -> 泳道锚分支名
    let rewired = null; // hash -> 双支模式改写后的 parents
    if (dualNames) {
      const [mainName, devName] = dualNames;
      const nameOfSide = { main: mainName, dev: devName };
      const sideOf = (c) => (c && c.side === 'dev' ? 'dev' : 'main');
      for (const side of ['main', 'dev']) {
        const idx = list.findIndex((c) => sideOf(c) === side);
        if (idx >= 0) anchorAt.set(idx, nameOfSide[side]);
      }
      // 最老 main 行补挂主分支名（import 按旧→新序 set ref，主名先入 → 共享历史 walk 序恒主侧先）
      const oldestMain = [...list].reverse().find((c) => sideOf(c) === 'main');
      if (oldestMain) {
        const idx = list.indexOf(oldestMain);
        if (!anchorAt.has(idx)) anchorAt.set(idx, mainName);
      }
      rewired = new Map();
      list.forEach((c, i) => {
        const side = sideOf(c);
        const inPage = (Array.isArray(c.parents) ? c.parents : []).filter((p) => shown.has(p));
        // 严格同侧显示序链：parents[0] = 下方最近同侧行（同侧真实父可能跳过交错的同侧段行，
        // 以真实父为首父会留下不可达行 = gitgraph 静默丢弃，即本 Bug 第 3 页起空白的根因）
        let chain = null;
        for (let j = i + 1; j < list.length; j++) {
          if (sideOf(list[j]) === side) { chain = list[j].hash; break; }
        }
        const ps = [];
        if (chain) ps.push(chain);
        for (const p of inPage) if (!ps.includes(p)) ps.push(p); // 真实父（同侧跨行 / 跨侧）保留为附加父
        rewired.set(c.hash, ps);
      });
    } else {
      // 单支：既有锚（heads 命中行 / 无 heads 时首行选中分支名）+ gitgraph 可达覆盖镜像
      list.forEach((c, i) => {
        const headName = headByHash.get(c.hash);
        if (headName) anchorAt.set(i, headName);
        else if (i === 0 && branchName && !headByHash.size) anchorAt.set(i, String(branchName));
      });
      const byHash = new Map(list.map((c) => [c.hash, c]));
      const inPageParents = (c) => (Array.isArray(c.parents) ? c.parents : []).filter((p) => shown.has(p));
      const covered = new Set();
      const walkChain = (hash) => {
        const stack = [hash];
        while (stack.length) {
          const h = stack.pop();
          const c = byHash.get(h);
          if (!h || !c || covered.has(h)) continue;
          covered.add(h);
          const ps = inPageParents(c);
          if (ps[0]) stack.push(ps[0]);
        }
      };
      for (const idx of anchorAt.keys()) walkChain(list[idx].hash);
      // gitgraph 合并闭包镜像：合并行次父起沿首父链收「未被锚覆盖」的提交
      for (const c of list) {
        const ps = inPageParents(c);
        if (ps.length < 2) continue;
        for (const p of ps.slice(1)) {
          let cur = byHash.get(p);
          while (cur && !covered.has(cur.hash)) {
            covered.add(cur.hash);
            const cpp = inPageParents(cur);
            cur = cpp[0] ? byHash.get(cpp[0]) : null;
          }
        }
      }
      // 剩余未覆盖 = 页外断层泳道顶（合并提交在更早页）：「分支名·n」续锚补覆盖
      if (branchName) {
        let n = 1;
        list.forEach((c, i) => {
          if (covered.has(c.hash) || anchorAt.has(i)) return;
          n += 1;
          anchorAt.set(i, `${String(branchName)}·${n}`);
          walkChain(c.hash);
        });
      }
    }
    return list.map((c, i) => {
      const orig = (Array.isArray(c.parents) ? c.parents : []).filter((p) => shown.has(p));
      const parents = rewired ? (rewired.get(c.hash) || []) : orig;
      const refs = [];
      const anchor = anchorAt.get(i);
      if (anchor) refs.push(anchor);
      for (const tg of Array.isArray(c.tags) ? c.tags : []) refs.push(`tag: ${tg}`);
      const row = {
        hash: c.hash,
        parents,
        author: { name: String(c.author || ''), email: 'atb@local' },
        subject: `${c.short || String(c.hash).slice(0, 7)} ${c.subject || ''}`,
        refs,
      };
      if (orig.length >= 2) row.mergeParents = orig.length;
      return row;
    });
  }

  // gitgraph metro 模板定制（commit spacing / dot 尺寸 / message 等宽字体 + 短 hash 前缀已拼进
  // subject、不展示作者；分支线宽）。浅深两套色板由 prefersDark 决定。
  // BUG-20260921-007：colors 由 mountTree 按视图形态计算传入——单支单色板（全部泳道同色，
  // 翻页 / 断层续锚不跳变）；双支并集按「本页出现的 side」排色序（仅 dev 在页时 dev 色打头，
  // 避免单分支占 colors[0] 错染主分支蓝），配合 compareBranchesOrder 钉 main 恒蓝 / dev 恒黄。
  function treeTemplate(dark, colors) {
    const GG = window.GitgraphJS;
    return GG.templateExtend(GG.metroTemplate, {
      colors,
      branch: { lineWidth: 2 },
      commit: {
        spacing: 34,
        dot: { size: 9 },
        message: {
          displayAuthor: false,
          displayHash: false,
          font: 'normal 12px ui-monospace, Menlo, monospace',
          color: dark ? '#cccccc' : '#24292f',
        },
      },
    });
  }

  function prefersDark() {
    try {
      return typeof matchMedia === 'function' && !!matchMedia('(prefers-color-scheme: dark)').matches;
    } catch { return false; }
  }

  // 系统外观变化 → 重画树（一次性注册；浅深模板色板不同，须整体重放）
  let treeThemeWatched = false;
  function watchTreeTheme() {
    if (treeThemeWatched) return;
    treeThemeWatched = true;
    try {
      const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
      mq?.addEventListener?.('change', () => render());
    } catch (error) { console.debug('build：外观变化监听注册失败（无 matchMedia），跳过树主题跟随', error); }
  }

  // 渲染后处理：高亮（highlight 模式命中清单）/ 选中 / 合并标识（message 文字样式 + 悬停说明）；
  // 首条命中滚动定位（scrollIntoView，容器内居中）。message 文本 = `<short> <subject>`（与
  // treeData 拼装口径一致，据此从 SVG text 反查提交）。
  function decorateTree(box, commits) {
    const matched = new Set(state.branchLog?.mode === 'highlight' && state.branchLog?.query === state.logQuery
      ? (state.branchLog.matchedHashes || []) : []);
    const msgOf = new Map(commits.map((c) => [`${c.short || String(c.hash).slice(0, 7)} ${c.subject || ''}`, c]));
    let firstHit = null;
    try {
      for (const txt of box.querySelectorAll('svg text')) {
        const c = msgOf.get(String(txt.textContent || '').trim());
        if (!c) continue;
        txt.classList?.toggle?.('hit', matched.has(c.hash));
        txt.classList?.toggle?.('sel', state.logSelected === c.hash);
        const pc = (Array.isArray(c.parents) ? c.parents : []).filter(Boolean).length;
        if (pc >= 2) {
          txt.classList?.add?.('gg-merge');
          if (typeof document.createElementNS === 'function') {
            const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
            title.textContent = `合并 · ${pc} 父提交`;
            txt.appendChild(title);
          }
        }
        if (matched.has(c.hash) && !firstHit) firstHit = txt;
      }
      if (matched.size && firstHit && firstHit.scrollIntoView) firstHit.scrollIntoView({ block: 'center' });
    } catch (error) { console.warn('build：git 提交树装饰失败（不阻断渲染）', error); }
  }

  // 树挂载（bindCommon 渲染后调用）：vendor 脚本在位时以 import() 喂扁平 DAG（refs 自动出
  // 分支名 / tag 标签，泳道布局由库完成），每条提交注入 onClick（click 切换选中详情，
  // REQ-20260920-001 口径）；vendor 加载失败 / 渲染异常降级为行式列表（fallbackTreeHtml）。
  // BUG-20260921-007：vendor 渲染经 setTimeout 异步调度（next()），异步回调内的异常与
  // 「提交被可达过滤静默丢弃」都逃逸同步 try/catch——追加一个更晚的保底核查 tick：树容器
  // 无 SVG 或提交圆点数不足时降级行式列表，绝不出现空白内容区；渲染成功则补挂高亮 /
  // 选中 / 合并标识（decorateTree 在异步渲染完成后才有效）。双支并集传 compareBranchesOrder
  // 钉泳道色序，单支用单色板。
  function mountTree(view) {
    const GG = (typeof window !== 'undefined' && window.GitgraphJS) || null;
    const box = view.querySelector('#bldTreeBox');
    if (!GG || !box) return;
    const commits = state.branchLog?.commits || [];
    if (!commits.length || !state.logBranch) return;
    const heads = Array.isArray(state.branchLog?.heads) ? state.branchLog.heads : [];
    const dualNames = dualLogNames(heads, commits);
    // BUG-20260921-007：色板按本页 side 出现情况排头（仅 dev 在页 → dev 色打头；仅 main → 主色打头；
    // 双侧 → 全色板 + 比较器钉序）；单支单色板。同一提交在任何页码恒得本侧颜色。
    const base = prefersDark() ? TREE_COLORS_DARK : TREE_COLORS_LIGHT;
    const colors = dualNames
      ? (commits.some((c) => c.side === 'dev')
        ? (commits.some((c) => c.side !== 'dev') ? base : [base[1], ...base.slice(2), base[0]])
        : base)
      : [base[0]];
    const data = treeData(commits, { heads, branchName: state.logBranch });
    for (const c of data) c.onClick = () => selectLogRow(c.hash, { toggle: true });
    try {
      box.innerHTML = '';
      const graph = GG.createGitgraph(box, {
        orientation: 'vertical-reverse',
        template: treeTemplate(prefersDark(), colors),
        author: 'atb <atb@local>',
        ...(dualNames ? { compareBranchesOrder: laneOrderOf(dualNames) } : {}),
      });
      graph.import(data);
    } catch {
      box.innerHTML = fallbackTreeHtml(commits);
      return;
    }
    if (typeof setTimeout === 'function') {
      // 保底核查：注册晚于 vendor 的渲染 tick（同延迟 FIFO），在其后执行
      setTimeout(() => {
        try {
          const svg = box.querySelector('svg');
          const dots = svg ? svg.querySelectorAll('circle').length : 0;
          if (!svg || dots < commits.length) {
            box.innerHTML = fallbackTreeHtml(commits);
            return;
          }
          decorateTree(box, commits);
        } catch {
          box.innerHTML = fallbackTreeHtml(commits);
        }
      }, 0);
    }
    decorateTree(box, commits);
    watchTreeTheme();
  }

  // 降级行列表（vendor 脚本加载失败 / 渲染异常时保底可读可交互；与树共享同一数据与详情口径）
  function fallbackTreeHtml(commits) {
    const heads = Array.isArray(state.branchLog?.heads) ? state.branchLog.heads : [];
    const dual = heads.length >= 2;
    const mergeBase = state.branchLog?.mergeBase || null;
    const sideMap = new Map(commits.map((c) => [c.hash, c.side]));
    const headByHash = new Map(heads.map((x) => [x.hash, x.name]));
    return `<ul class="bld-log">${commits.map((c) => {
      const mergeTag = (Array.isArray(c.parents) ? c.parents : []).length >= 2
        ? `<span class="bld-merge-tag">合并 · ${c.parents.length} 父提交</span>` : '';
      const headName = dual ? headByHash.get(c.hash) : null;
      const headTag = headName ? `<span class="bld-branch-tag bt-${sideMap.get(c.hash) === 'dev' ? 'dev' : 'main'}">${i_esc(headName)}</span>` : '';
      const mbTag = dual && mergeBase && c.hash === mergeBase
        ? '<span class="bld-branch-tag bt-mb" title="main 与 dev 的汇聚点（merge-base）">Merge-base</span>' : '';
      const tagChips = (c.tags || []).map((tg) => `<span class="bld-tag-chip" title="标签">${i_esc(tg)}</span>`).join('');
      return `<li><button type="button" class="bld-log-row${state.logSelected === c.hash ? ' sel' : ''}" data-log-row="${i_esc(c.hash)}"><code>${markMatch(c.short || c.hash.slice(0, 8), state.logQuery)}</code> ${headTag}${mbTag}${tagChips}<span>${markMatch(c.subject, state.logQuery)}</span>${mergeTag}<span class="muted small">${markMatch(c.author, state.logQuery)} · ${i_esc(i_fmtTime(c.date))}</span></button></li>`;
    }).join('')}</ul>`;
  }

  // REQ-20260920-001：选中提交节点（click 切换 / focus 直选同一路径）——重渲染出详情区；
  // 渲染后回焦选中行，键盘 Tab 浏览不丢焦点。已选中重复触发（focus 重入）不重渲染防循环。
  function selectLogRow(hash, opts = {}) {
    if (!buildActions().selectLogRow(hash, opts)) return;
    try { document.querySelector('#buildView')?.querySelector(`[data-log-row="${hash}"]`)?.focus?.(); } catch (error) { console.debug('build：选中行回焦失败，忽略', error); }
  }

  /* ---------- REQ-20260915-003 关联条目联合列表：搜索与分页（纯客户端） ---------- */

  // 关联列表数据快照：当前选中版本 → 全量过滤 → 分页；渲染层把越界页码校正回写
  // state.itemsPage（数据减少导致当前页失效时回落最后有效页）。无选中版本返回 null。
  function itemsPageView() {
    return buildActions().itemsPageView(...arguments);
  }

  // 提交搜索：输入框草稿去首尾空白后生效（空白等同清除），关键词变化回第一页。
  // 数据为当前版本全量关联行（客户端过滤），不涉及请求。
  function submitItemsSearch() {
    return buildActions().submitItemsSearch(...arguments);
  }

  // 清空搜索：关键词与草稿清空，回全量列表第一页。
  function clearItemsSearch() {
    return buildActions().clearItemsSearch(...arguments);
  }

  // 翻页：页码经 paginateItems 收口（越界回落），相同页不重渲染。
  function gotoItemsPage(page) {
    return buildActions().gotoItemsPage(...arguments);
  }

  /* ---------- 版本计划：创建 / 编辑 / 条目 ---------- */

  // REQ-20260922-006：建议版本号预填值——既有版本中最大 x.y.z 的 patch+1（无历史 0.1.0）。
  // 仅作表单预填建议，实际分配以服务端校验为准（空 / 重复 / 非法由服务端报错回显）。
  function suggestNextVersion() {
    return buildActions().suggestNextVersion(...arguments);
  }

  async function openCreatePanel() {
    return buildActions().openCreatePanel(...arguments);
  }

  function pickItem(panelKey, itemId, on) {
    return buildActions().pickItem(...arguments);
  }

  // 全选 / 全不选：对全部已完成候选生效。
  // BUG-20260914-002：与 pickItem 同口径在内部统一 render——点击后复选框 / 「已选 N 项」计数 /
  // 关联提交展开区立即同步，避免内部 picked 集合与界面显示错位。
  function pickAll(panelKey, on) {
    return buildActions().pickAll(...arguments);
  }

  // REQ-20260927-002：宽口径命中折叠行展开 / 收起（只读，不影响勾选集合与保存 payload）。
  function toggleBroadHits(panelKey, itemId) {
    return buildActions().toggleBroadHits(...arguments);
  }

  // REQ-20261211-007 SC-5：特性开关勾选状态集合（驱动去掉按钮可用态）与一键创建去掉单。
  function toggleFlagPick(flagReq, on) {
    return buildActions().toggleFlagPick(...arguments);
  }

  async function createRemoveFlagItem() {
    return buildActions().createRemoveFlagItem(...arguments);
  }

  async function submitCreate() {
    return buildActions().submitCreate(...arguments);
  }

  function findVersion(id) {
    return buildActions().findVersion(...arguments);
  }

  function selVersion() {
    return buildActions().selVersion(...arguments);
  }

  async function saveInfo(id, patch) {
    return buildActions().saveInfo(...arguments);
  }

  /* ---------- REQ-20260921-014 概况页签显式编辑版本名称与描述 ---------- */

  // 客户端校验（纯函数，渲染与测试共用）——镜像 build-store validateInfo 与
  // 「版本名称不能为空」口径：名称 trim 后判空与计长，描述不 trim 计长；
  // 返回 { field: 'name'|'desc', error } 或 null（合法）。仅就地拦截不发请求，
  // 数据层校验兜底双保险（沿用 AI 完善表单 REQ-20260913-006 口径）。
  function validateVersionInfo(name, description) {
    return buildActions().validateVersionInfo(...arguments);
  }

  // 当前选中版本的概况页签编辑态（版本不匹配返回 null，旧表单自然失效不渲染）
  function planEditOf(v) {
    return buildActions().planEditOf(...arguments);
  }

  // 打开概况页签就地编辑表单：预填当前名称与描述，焦点落名称输入框；merging 锁定不放行
  //（入口按钮已禁用，此处为防御路径并 toast 原因）。与遗留行内编辑（state.edit 单字段）
  // 互斥：打开表单即收起行内编辑。
  function openPlanEdit() {
    return buildActions().openPlanEdit(...arguments);
  }

  // 取消：放弃未保存修改回展示态（保存中不响应，按钮已禁用、此处防御）
  function cancelPlanEdit() {
    return buildActions().cancelPlanEdit(...arguments);
  }

  // 重渲染前把表单输入框当前值回写 state.planEdit（与 syncAnswerDraft 同口径），
  // 防后台 refresh 等重渲染冲掉未保存草稿；输入监听也即时回写（双保险）。
  // 仅在表单已在当前 DOM 时同步（首次打开前无可同步输入，保持 state 预填值）。
  function syncPlanEditDraft() {
    const pe = state.planEdit;
    if (!pe) return;
    const view = $('#buildView');
    if (!view || !String(view.innerHTML || '').includes('bld-plan-name')) return;
    const n = view.querySelector('.bld-plan-name');
    const d = view.querySelector('.bld-plan-desc');
    buildActions().updatePlanDraft({ name: n?.value ?? pe.name, description: d?.value ?? pe.description });
  }

  // 保存：名称与描述经同一请求提交（POST /version/save）；客户端校验就地拦截（不发请求、
  // 聚焦出错字段）；保存中按钮禁用防重复提交；失败（网络 / 服务端错误含 merging 409）就地
  // 显示原因 + toast，表单内容保留可重试或取消
  async function submitPlanEdit() {
    return buildActions().submitPlanEdit(...arguments);
  }

  async function itemAction(action, payload) {
    return buildActions().itemAction(...arguments);
  }

  async function openAddPanel() {
    return buildActions().openAddPanel(...arguments);
  }

  async function submitAdd() {
    return buildActions().submitAdd(...arguments);
  }

  /* ---------- AI 完善（提示词与回答回填，同一弹窗两段式） ---------- */

  // REQ-20260921-013：入口位于详情概况页签操作行，按 verId 打开（对当前选中版本生效）；
  // 不带参时回落当前选中版本（向后兼容），带参但版本已不存在时不弹窗。
  // BUG-20260928-005：锁定基准 = 发布确认（正式发布）——发布按钮二次确认后不允许再 AI 完善
  //（卡片按钮已禁用），此处对带参直调与无参回落两条路径兜底校验（merging 同步收口），锁定态
  // 一律不弹窗；merged（含已推送未确认）放开，可完整走通复制 → 解析 → 应用回填。
  function openAnswerModal(verId) {
    return buildActions().openAnswerModal(...arguments);
  }

  // BUG-20260913-005：剪贴板写入，返回布尔（与任务面板 copyDispatchText 同口径）；
  // 失败 toast 由调用方给完整补救指引，不在此处重复提示。
  // REQ-20261208-005：写入统一经 ATBActions 剪贴板域（lite-browser 剪贴板门面）；门面透传
  // 等价于直写 navigator.clipboard，能力探测仍看真实全局。
  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await window.ATBActions.clipboard.writeText(text);
        return true;
      }
    } catch {
      return false; // 剪贴板不可用/被拒：显式按复制失败处理，调用方给手动复制指引
    }
    return false;
  }

  async function copyPrompt() {
    const a = state.answer;
    if (!a) return;
    const v = findVersion(a.verId);
    if (!v) return;
    const copied = await copyText(buildPrompt(v));
    a.copied = copied;
    if (copied) i_toast('✓ 提示词已复制，去 Agent 粘贴执行后把回答粘贴到下方');
    else i_toast('剪贴板不可用：请在提示词文本框中全选（⌘A）并手动复制');
    render();
  }

  // BUG-20260913-005：弹窗内「去新建 XX 会话」点击——与任务面板 copyPromptAndOpenSession 同构
  // （BUG-20260910-005 / REQ-20260911-008 口径）：先复制本弹窗当前版本提示词（buildPrompt(v)），
  // 复制动作完成后才触发深链跳转（zcode 只打开工作区、codex 落在新会话输入框，均不传 prompt、
  // 不自动发送）；失败不静默且深链打开不依赖复制成败；busy 防重复点击（在途点击直接忽略）。
  // 版本提示词为前端本地生成，无「提示词获取失败」分支；版本缺失（弹窗已关）仅作防御路径。
  async function copyPromptAndOpenSession(agent, url) {
    return buildActions().copyPromptAndOpenSession(...arguments);
  }

  // BUG-20260913-005：弹窗「去新建 XX 会话」宿主探测——状态机与任务面板（app.js
  // refreshWorkspaceApps）同款：probing 标记进行中；成功置 loaded（zcode/codex 为明确 boolean）；
  // 失败置 failed 且不置 loaded（保持未知，不当作未安装），重试走 force（「重新检测」）。
  // 探测异步 fire-and-forget，结束仅在弹窗打开时重渲染刷出最终态，不阻断复制与回填。
  async function i_refreshWorkspaceApps(force = false) {
    return buildActions().refreshWorkspaceApps(...arguments);
  }

  // 探测结束重渲染前，把回答框当前值同步回 state.answer.text，避免丢用户已粘贴未解析的草稿；
  // REQ-20260913-006：解析成功后同时同步回填编辑表单（名称 / 描述）当前值到 a.draft，
  // 使任何后台重渲染（宿主探测刷新、复制提示词、应用失败重试等）都不冲掉未保存的编辑
  function syncAnswerDraft() {
    const a = state.answer;
    if (!a) return;
    const view = $('#buildView');
    if (!view) return;
    const input = $('.bld-answer-input', view);
    if (input) buildActions().updateAnswerText(input.value ?? a.text);
    if (!a.parsed) return;
    const nameEl = $('.bld-name-edit', view);
    const descEl = $('.bld-desc-edit', view);
    if (nameEl || descEl) {
      buildActions().updateAnswerDraft({
        name: nameEl ? nameEl.value : (a.draft?.name ?? ''),
        description: descEl ? descEl.value : (a.draft?.description ?? ''),
      });
    }
  }

  // REQ-20260913-006：回填编辑输入即时校验——名称空即刻显错并禁用「应用」（title 说明），
  // 只改错误提示显隐与按钮态、不整页重渲染（保输入焦点）；数据层 saveInfo 校验兜底双保险
  function onAnswerEditInput() {
    const a = state.answer;
    if (!a?.parsed) return;
    syncAnswerDraft();
    const nameEmpty = buildActions().isNameEmpty(a.draft?.name);
    const view = $('#buildView');
    if (!view) return;
    $('.bld-name-err', view)?.classList.toggle('hidden', !nameEmpty);
    const applyBtn = $('#bldApplyBtn', view);
    if (applyBtn) {
      applyBtn.disabled = !!(a.busy || nameEmpty);
      applyBtn.title = nameEmpty ? '版本名称不能为空' : '';
    }
  }

  // BUG-20260913-005：弹窗上段「去新建 XX 会话」入口（参照任务面板 newSessionLinksHtml 口径，
  // BUG-20260910-005 / REQ-20260911-008）。取材与 title 均为本弹窗版本提示词（非主调度提示词）；
  // 状态机同款：检测中显示检测态（不把未知当未检测到）；失败给说明 +「重新检测」+ 手动打开指引
  // （不砍入口区）；未检测到宿主该端禁用 +（未检测到）；未选项目两端禁用 + title 说明。
  function answerSessionLinksHtml() {
    const w = state.workspaceApps;
    if (w.failed && !w.loaded) {
      return '<span class="muted small">客户端检测失败：无法确认本机 Zcode / Codex 是否可用</span>'
        + '<a class="ws-entry-link" href="#" data-bld-ws-retry title="重新检测本机 Zcode / Codex 客户端（只读存在性检查）">重新检测</a>'
        // BUG-20260922-001（hold q1 人工决策：通用化处理）：手动打开指引不并列宿主名，改通用口径
        + '<span class="muted small">或直接打开您使用的 Agent 客户端手动新建会话并粘贴提示词</span>';
    }
    if (w.probing || !w.loaded) {
      return '<span class="muted small">正在检测本机 Agent 客户端…</span>';
    }
    const noProject = !state.project;
    const cfg = [
      { agent: 'zcode', label: '去新建 Zcode 会话',
        okTitle: `自动复制本弹窗版本提示词后打开 Zcode（${state.project}）：深链只打开工作区，会话需手动新建并粘贴提示词`,
        missingTitle: '未检测到 ZCode.app（zcode:// 深链宿主）：可能未安装或装在非默认路径；可直接打开 Zcode 手动新建会话并粘贴提示词' },
      { agent: 'codex', label: '去新建 Codex 会话',
        okTitle: `自动复制本弹窗版本提示词后打开 Codex 新会话（${state.project}）：深链不传提示词，不会自动发送，请粘贴发送`,
        missingTitle: '未检测到 ChatGPT.app（codex:// 深链宿主）：可能未安装或装在非默认路径；可直接打开 ChatGPT 手动新建会话并粘贴提示词' },
    ];
    return cfg.map((c) => {
      if (w[c.agent] === false) {
        return `<a class="ws-entry-link is-off" aria-disabled="true" data-bld-new-session="${c.agent}" title="${i_esc(c.missingTitle)}">${c.label}<span class="ws-entry-note">（未检测到）</span></a>`;
      }
      if (noProject) {
        return `<a class="ws-entry-link is-off" aria-disabled="true" data-bld-new-session="${c.agent}" title="未选择项目：请先在顶栏选择项目后再新建会话">${c.label}</a>`;
      }
      const url = c.agent === 'codex'
        ? `codex://threads/new?path=${encodeURIComponent(state.project)}`
        : `zcode://workspace/open?path=${encodeURIComponent(state.project)}`;
      return `<a class="ws-entry-link" href="${url}" data-bld-new-session="${c.agent}" title="${i_esc(c.okTitle)}">${c.label}</a>`;
    }).join('');
  }

  function parseAnswerPreview() {
    return buildActions().parseAnswerPreview($('.bld-answer-input', $('#buildView'))?.value);
  }

  // REQ-20260913-006：「应用」保存编辑后的名称与描述（未修改时即解析原值）；名称空由前端
  // 即时校验拦截不发请求，数据层 saveInfo「版本名称不能为空」校验兜底双保险
  async function applyParsed() {
    return buildActions().applyParsed(...arguments);
  }

  /* ---------- 合并入 main ---------- */

  // BUG-20260920-006：「合并入 main」不可合并真实原因（详情页主按钮与卡片行内按钮共用，
  // 返回 '' 表示可合并）。优先级：全局合并执行中 > 版本 merging > 已正式发布（BUG-20260928-005
  // 基准，发布确认后锁定，merged 含已推送未确认可增量重开）> 五步门禁（暂无关联条目 / 文档未编写 / 未提交 / 范围过期，
  // 口径同 publishStepsState 与服务端守卫）> 不在 dev（含 detached HEAD）。
  // 门禁与分支仅当前选中版本已加载五步装配（pfOf(v).plan）时可知；未加载时不猜测，
  // 放行至确认后由后端守卫 409 + toast 给出真实原因（反馈链路完整，不误报）。
  // REQ-20260921-015：末档增补混合提交（mergeAnalysis.blocked）——服务端合并前置确定性
  // 阻止，装配已加载时纳入 title / toast 归因（截断首条；完整原因见隔离分析单行 title）。
  function mergeBlockReason(v) {
    return buildActions().mergeBlockReason(...arguments);
  }

  // 打开合并确认弹窗。BUG-20260920-006：守卫分支不再静默——版本不存在（如另一标签页
  // 已删除、本页按钮残留）提示刷新；不可合并（含全局合并执行中）toast 真实原因
  //（口径同 mergeBlockReason），点击不再「消失」。
  function openMergeConfirm(verId) {
    return buildActions().openMergeConfirm(...arguments);
  }

  async function doMerge() {
    return buildActions().doMerge(...arguments);
  }

  /* ---------- REQ-20260926-002 文档合并（第四步动作） ---------- */

  // 把审核通过的发布文档提交合入 main（POST /api/build/docs/merge）：dmBusy 执行中防重复
  // 触发；merging / 已正式发布点击 toast 真实原因不静默；重试幂等（已合入的文档提交不重复
  // 执行，alreadyIncluded 如实反馈）；失败 toast 原因可重试，已完成结果保留。
  async function doDocsMerge(verId) {
    return buildActions().doDocsMerge(...arguments);
  }

  /* ---------- 删除版本（REQ-20260913-004） ---------- */

  // 打开删除确认弹窗：按所在卡片版本定位（无参回落当前选中，向后兼容）；
  // 已有删除弹窗 / 删除执行中 / 合并执行中不再开新弹窗（弹窗打开期间列表不可再触发其他删除）。
  function openDeleteConfirm(verId) {
    return buildActions().openDeleteConfirm(...arguments);
  }

  // 确认删除：执行期间弹窗保持展示、确认键禁用防重复触发；成功关闭弹窗、刷新列表
  // （选中失效回落既有规则：取列表最新，空则显示空态）；失败关闭弹窗、toast 错误、
  // 数据保持原状（版本仍留在列表，可重新打开弹窗重试）。
  async function doDelete() {
    return buildActions().doDelete(...arguments);
  }

  /* ---------- REQ-20260915-002 产品发布入口 ---------- */

  // BUG-20260928-012 发布直线流程入口（人工口径 2026-09-28）：点击「发布」→ 按检查规则提示
  //（有不通过项明确提示且不进入执行）→ 二次确认 → 执行 → 出结果。发布运行记录展示模块
  //（BUG-20260915-014 的列表卡片 + 运行详情）已删除，草稿降级为内部机制不再上屏；
  // 不新增「取消草稿」清理入口。守卫沿用：仅 merged、须配置官网仓库、发布中不重复触发。
  // 存量计划无 version 字段时先弹「发行版本号」补填（REQ-20260922-006 预填口径保留）。
  function openPublishConfirm() {
    return buildActions().openPublishConfirm(...arguments);
  }

  // 直线流程失败面板「重试」：重新走同一发布流程（检查 → 确认 → 执行，不跳过确认）
  function retryPublish() {
    return buildActions().retryPublish(...arguments);
  }

  // 直线流程弹窗关闭（取消 / 遮罩 / Esc / 检查未通过「返回」）；检查 / 执行 busy 中不可关
  function closePublishFlow() {
    return buildActions().closePublishFlow(...arguments);
  }

  // BUG-20260928-012：发布页签数据（以 verId 归属隔离）——运行记录不再上屏展示（模块删除），
  // runs 仅驱动结果面板（成功 / 失败）、发布按钮态与内部草稿复用；config 为官网配置快照；
  // publishError 就近反馈二次确认后执行失败的服务端原因（role=alert）。
  function defaultRel(verId) {
    return buildActions().defaultRel(...arguments);
  }

  // 当前版本对应的发布页签数据（版本不匹配视为未加载——切换版本 / 项目后整体替换）
  function relOf(v) {
    return buildActions().relOf(...arguments);
  }

  // 拉取当前版本的发布记录（GET state 后前端按 bldId 过滤；只读）。
  // force 用于重试 / 执行结束后的刷新；静默丢弃迟到响应：闭包对象与 state.rel 身份
  // 不一致（切换版本 / 项目已重置）或 seq 已前进（新一轮加载）即放弃。
  async function ensureReleaseData(force = false) {
    return buildActions().ensureReleaseData(...arguments);
  }

  // BUG-20260928-012 发布执行轮询：执行期间无中间进度界面（仅按钮「发布中…」），3 秒一轮
  // 读活动运行状态；结束（succeeded / failed / canceled）直接刷新出结果面板。离开发布步 /
  // 切换版本 / 切换项目即停止，返回发布步由 render 自愈重启。
  function stopReleasePoll() {
    return buildActions().stopReleasePoll(...arguments);
  }

  function ensureReleasePoll() {
    return buildActions().ensureReleasePoll(...arguments);
  }

  async function releasePoll() {
    return buildActions().releasePoll(...arguments);
  }

  // REQ-20261201-009 main 全量测试进度刷新（1 秒一轮；测试进行中 / 确认后启动在途时读取运行记录，
  // 已用时间逐秒重算；离开发布步 / 切换版本 / 项目即停止，render 自愈重启）
  function stopMainTestTick() {
    return buildActions().stopMainTestTick(...arguments);
  }

  function ensureMainTestTick() {
    return buildActions().ensureMainTestTick(...arguments);
  }

  // BUG-20260928-012 直线流程第一步：按检查规则检查（服务端预检单一事实源，BUG-20260928-011
  // 口径）。检查 = 复用 / 创建草稿（from-build，内部机制不上屏）+ 预检（run/:id/precheck）；
  // 有不通过项 → 「检查未通过」弹窗明确提示，不进入二次确认、不发 start；全部通过 → 进入
  // 二次确认弹窗（token = 预检指纹，确认后才执行）。
  async function doPublishCheck() {
    return buildActions().doPublishCheck(...arguments);
  }

  // BUG-20260928-012 直线流程第三步：二次确认后执行（POST start，token = 预检指纹，服务端
  // 守卫与 BUG-20260928-005 正式发布确认落账口径不变）。执行期间无中间进度界面，仅「发布」
  // 按钮禁用显示「发布中…」；执行结束由 releasePoll 直接出结果面板。
  async function doPublishConfirm() {
    return buildActions().doPublishConfirm(...arguments);
  }

  // REQ-20261127-003 npm 发布结果待核对出口：向目标仓库查询该版本是否已存在（POST query，
  // 只查询不提交）；确认已在仓库即落盘已发布，查询失败停留待核对可再次查询。
  async function doNpmQuery() {
    return buildActions().doNpmQuery(...arguments);
  }

  // REQ-20261210-005 npm 两步验证出口：网页验证（终端方式重跑 npm 发布，等待期间呈现验证网址）
  // 与验证器验证码提交（--otp 只重跑 npm 步）；等待期间的取消沿用既有运行取消动作。
  async function doNpmWebAuth() {
    return buildActions().doNpmWebAuth(...arguments);
  }

  async function doNpmOtpSubmit() {
    return buildActions().doNpmOtpSubmit(...arguments);
  }

  async function doNpmWebAuthCancel() {
    return buildActions().doNpmWebAuthCancel(...arguments);
  }

  // BUG-20261215-009 看板内 npm 登录（EXPECT-03）：失败区「登录 npm」与检查弹窗「去登录」发起
  //（伪终端执行 npm login，登录网址只在内存），等待中可取消；成功后点「重试」只补 npm 一步。
  async function doNpmLogin() {
    return buildActions().doNpmLogin(...arguments);
  }

  async function doNpmLoginCancel() {
    return buildActions().doNpmLoginCancel(...arguments);
  }

  function refreshReleasePane() {
    return buildActions().refreshReleasePane(...arguments);
  }

  /* ---------- REQ-20260920-003 发布流程数据（publish-plan / docs / release）；
     REQ-20260921-008 文档编写页三段式流水线（总结 → 审查 → 提交） ---------- */

  function defaultPf(verId) {
    return buildActions().defaultPf(...arguments);
  }

  const pfOf = (...args) => buildActions().pfOf(...args);

  // 拉取五步装配（GET publish-plan，只读；steps 门禁 / 文档四态与提交状态 / AI 总结进度 /
  // 官网提示词 / 影响分析 / 发布状态）。force 用于动作完成后的刷新（「刷新」按钮同此入口）；
  // 迟到响应按闭包身份 + seq 丢弃。
  async function ensurePublishPlan(force = false) {
    return buildActions().ensurePublishPlan(...arguments);
  }

  // BUG-20260925-004 关闭编辑界面（审查对话框 / ② 二次编辑弹窗）后的重渲染保持 #buildView
  //（.build-view 滚动容器）滚动位置：render() 为全量 innerHTML 重建（BUG-20260925-001 注释
  // 已佐证），替换瞬间滚动高度塌陷 scrollTop 归零；窗格内文件列表随整页滚动（bld-docs-list
  // 自身不滚），重建前记忆、重建后恢复即可不回顶。
  function renderPreservingDocsScroll() {
    const view = $('#buildView');
    const top = view ? view.scrollTop : null;
    render();
    if (view && typeof top === 'number' && top > 0) {
      try { view.scrollTop = top; } catch (error) { console.debug('build：滚动位置回填失败（测试沙箱 scrollTop 不可写），忽略', error); }
    }
  }

  // BUG-20260925-004 关闭编辑界面后的后台静默同步（替代原关闭路径的 ensurePublishPlan(true)
  // 强刷——先置 phase=loading 再整块重建导致「关闭 = 整页刷新」闪烁与滚动丢失）。口径：
  // - 未就绪 / 无数据回落常规 ensurePublishPlan(true)（首次进入仍走既有加载占位）；
  // - 成功：数据有变化才保持滚动重绘（状态徽标 / 门禁 / 计数随新数据更新），无变化不重绘；
  // - 失败：保留现有内容（plan / phase 不动，不进整页 error 态），pf.syncErr 轻量横幅 +
  //   重试入口；迟到响应按闭包身份 + seq 丢弃（与 ensurePublishPlan 同口径）。
  async function syncDocsPlanSilently() {
    return buildActions().syncDocsPlanSilently(...arguments);
  }

  // REQ-20260921-008「刷新」：重新从磁盘读取全部文件内容与状态（外部 IDE 修改后取回最新）；
  // 加载期间按钮禁用 + 列表读取中反馈；失败走 pf.phase=error（副标题按钮保留 + 错误横幅 + 重试）
  async function refreshDocsPane() {
    return buildActions().refreshDocsPane(...arguments);
  }

  // REQ-20260921-010「语言集」应用（回车 / 失焦确认）：客户端镜像校验先行（非法就地报错、
  // 不发请求、界面保持上次有效状态），合法则保存到版本记录并强制刷新五步装配——文件列表、
  // 门禁、审查对话框列、AI 总结提示词全部按新语言集联动。
  async function applyDocLangs(raw) {
    return buildActions().applyDocLangs(...arguments);
  }

  // REQ-20260921-008「AI 总结」：启动一轮逐文件总结（独立锁）+ 复制提示词到剪贴板；
  // 已有进行中的任务由服务端 400 明确提示（提示词仍可从预览复制）。
  // REQ-20260922-005：LICENSE.md 未编写时先弹「选择开源协议」框（表格：定义 / 官网 / 优劣；
  // 002 口径 B 下 LICENSE 不进 AI 总结，按「AI 总结」按钮时点拦截引导人工选择）——
  // 选中写入标准文本或暂不选择后再继续原启动；关闭（✕ / Esc / 遮罩）不启动。
  function startSummary() {
    return buildActions().startSummary(...arguments);
  }

  // REQ-20261201-007 技能文档块动作：AI 技能核对启动 / 单条决断 / 全部采纳
  function startSkillsCheck() {
    return buildActions().startSkillsCheck(...arguments);
  }

  function decideSkillsSuggestion(file, idx, decision) {
    return buildActions().decideSkillsSuggestion(...arguments);
  }

  function acceptAllSkills() {
    return buildActions().acceptAllSkills(...arguments);
  }

  // REQ-20261201-006 API 接口文档块动作：查漏补缺启动 / 重试 / 改稿提示词 / 单条决断 / 全部采纳 / 定稿
  function startApiDocsCheck() {
    return buildActions().startApiDocsCheck(...arguments);
  }

  function decideApiIssue(file, idx, decision) {
    return buildActions().decideApiIssue(...arguments);
  }

  function acceptAllApiIssues() {
    return buildActions().acceptAllApiIssues(...arguments);
  }

  function generateApiDraftPrompt() {
    return buildActions().generateApiDraftPrompt(...arguments);
  }

  function finalizeApiDocs() {
    return buildActions().finalizeApiDocs(...arguments);
  }

  // 弹框触发条件：当前版本文档清单里 LICENSE.md（单文件类，002 A1 口径）状态 = 未编写
  //（在盘（待审核 / 已审核）不弹框，用户改协议 = 审查对话框人工编辑，不走快捷入口）。
  function licenseGuardNeeded() {
    return buildActions().licenseGuardNeeded(...arguments);
  }

  function openLicensePicker() {
    return buildActions().openLicensePicker(...arguments);
  }

  // 协议目录拉取（弹框打开时一次；迟到响应按 pf 身份 + 弹框状态丢弃）
  async function loadDocLicenses() {
    return buildActions().loadDocLicenses(...arguments);
  }

  // 确认所选协议：以目录标准文本走既有 /api/build/docs/save 白名单通道写入 LICENSE.md
  //（002 口径：状态转「待审核」，人工在「审查」中通过审核；本单不新增写入口径）→
  // 关框后继续原 AI 总结启动。
  async function confirmLicensePick() {
    return buildActions().confirmLicensePick(...arguments);
  }

  // 暂不选择：不写盘，关框后照常启动 AI 总结（LICENSE 本不在总结范围，不冲突）。
  function skipLicensePick() {
    return buildActions().skipLicensePick(...arguments);
  }

  // ✕ / Esc / 遮罩关闭：不写盘也不启动（再点「AI 总结」可重来）。
  function closeLicensePicker() {
    return buildActions().closeLicensePicker(...arguments);
  }

  async function doStartSummary() {
    return buildActions().doStartSummary(...arguments);
  }

  // REQ-20260921-012「AI 翻译」：启动一轮逐文件翻译（独立锁 translate.lock）+ 复制提示词到
  // 剪贴板；默认语言 4/4 已审核前服务端 400 明确提示（提示词仍可从预览复制）；启动前服务端
  // 已做基准变更检测——响应带 baselineShift 时提示「基准已更新，按最新基准翻译」。
  async function startTranslation() {
    return buildActions().startTranslation(...arguments);
  }

  // 「AI 校对」：启动默认语言文档核查（提示词覆盖链接有效性 / 错别字 / 语法与行文规范）；
  // 成功复制提示词，交给 AI Agent 执行，结果经 docscheck 账本轮询自动回显（文档编写页
  // 右侧建议栏）。REQ-20260924-006：③ 步入口直接可用；BUG-20260926-002：整体审查阶段与
  // 完结对核对话框去除后，本入口与右侧建议栏是校对结果的唯一呈现位。
  async function startProofread() {
    return buildActions().startProofread(...arguments);
  }

  /* ---------- REQ-20260922-003 自定义文档：添加 / 移除（清单随版本记录持久化） ---------- */

  // 打开内联添加行（输入草稿重渲染不丢字；打开时聚焦一次）
  function openAddDoc() {
    return buildActions().openAddDoc(...arguments);
  }

  function closeAddDoc() {
    return buildActions().closeAddDoc(...arguments);
  }

  // 提交添加：客户端镜像校验先行（不发请求、非法值不应用），通过后交服务端权威校验并
  // 持久化；成功后强制刷新五步装配——文件列表（每个语言页签各一行）、表头与页签计数、
  // 门禁条、AI 总结 / AI 翻译提示词预览全部按新清单联动（其余语言文件由「AI 翻译」产出）。
  async function submitAddDoc() {
    return buildActions().submitAddDoc(...arguments);
  }

  // 移除自定义文档（BUG-20260922-002 起整份移除）：AI 总结运行中禁用（按钮 disabled +
  // 守卫提示）；服务端另有运行中拦截与 merging / 已正式发布锁定；任一语言页签行尾的
  // 「移除」都按整份 KEY 生效——服务端同步删除该 KEY 全部语言文件（removedFiles 回传提示）
  // 并清理审核留痕，成功后联动刷新（清单 / 计数 / 提示词 / 门禁）。
  async function removeCustomDocFile(file) {
    return buildActions().removeCustomDocFile(...arguments);
  }

  /* ---------- REQ-20260921-008 审查对话框（中英双栏同步滚动；010 起 N 栏） ---------- */

  // BUG-20260925-006：审查对话框收敛为只读核对 + 通过审核——不再接受 { file, line } 跳转
  // 目标（原「AI 校对修改」跳入编辑态的入口已改走 openSecondaryEdit），恒开 README 页签、
  // 全栏预览态；文档编辑一律走「② 二次编辑」弹窗。
  function openReview() {
    return buildActions().openReview(...arguments);
  }

  function closeReview() {
    return buildActions().closeReview(...arguments);
  }

  // 切换类型页签：读目标页签全语言文件内容（只读预览，无草稿回同步）
  function switchReviewTab(key) {
    return buildActions().switchReviewTab(...arguments);
  }

  // 读取某类型页签的全语言文件（GET docs；content null 显示读取中）；REQ-20260921-010 起
  // 列随语言集动态（原中英双栏泛化为 N 栏）
  async function loadReviewPair(key) {
    return buildActions().loadReviewPair(...arguments);
  }

  // 「通过审核」：直接以磁盘内容为审核基准记录（BUG-20260925-006：对话框内已无编辑草稿，
  // 不再有「未保存草稿先保存再审核」的过渡——内容改动一律经「② 二次编辑」保存，已审核文件
  // 改动保存后回退待审核再重新通过审核）；此后内容再变自动回退待审核（服务端每次求值读盘
  // 比对，口径不变）。
  async function approveReviewFile(file) {
    return buildActions().approveReviewFile(...arguments);
  }

  // 双栏同步滚动：各栏同步内容区——按 scrollHeight 比例跟随，
  // 互斥标志防回环（一侧滚动时另一侧跟随不再反触发）。
  // REQ-20260921-011：预览态为富文本容器 .bld-review-preview（滚动主体；渲染异常回退的
  // <pre> 与围栏代码块在容器内部随容器滚动，不单独绑定）。BUG-20260925-006：对话框只读化，
  // 各栏恒为预览态（编辑态 textarea 已随编辑入口移除），绑定只覆盖预览容器。
  function bindReviewSyncScroll(view) {
    const bodies = [...view.querySelectorAll('.bld-review-col-body .bld-review-preview')];
    if (bodies.length < 2) return;
    let syncing = false;
    const scrollRatio = (i_el) => {
      const max = i_el.scrollHeight - i_el.clientHeight;
      return max > 0 ? i_el.scrollTop / max : null;
    };
    for (const i_el of bodies) {
      i_el.addEventListener('scroll', () => {
        if (syncing) return;
        syncing = true;
        const ratio = scrollRatio(i_el);
        if (ratio != null) {
          for (const other of bodies) {
            if (other === i_el) continue;
            const omax = other.scrollHeight - other.clientHeight;
            if (omax > 0) other.scrollTop = ratio * omax;
          }
        }
        setTimeout(() => { syncing = false; }, 0);
      });
    }
  }

  /* ---------- REQ-20260921-008 提交（八文件全已审核门禁 + dev 前置） ---------- */

  async function commitDocs() {
    return buildActions().commitDocs(...arguments);
  }

  /* ---------- REQ-20260921-008 AI 总结进度轮询（docs 步驻留期间 15s 一轮；离开即停） ---------- */

  const SUMMARY_POLL_MS = 15_000;

  function stopSummaryTimer() {
    return buildActions().stopSummaryTimer(...arguments);
  }

  function startSummaryTimer() {
    return buildActions().startSummaryTimer(...arguments);
  }

  // 轻量轮询：只取当前版本 AI 总结 / AI 翻译 run + 阶段求值（不动 git 分析），驱动列表 /
  // 按钮进度 / 阶段门禁 / 基准变更刷新（REQ-20260921-012：响应带 translate，单次轮询同吸两 run）
  async function summaryPoll() {
    return buildActions().summaryPoll(...arguments);
  }

  // REQ-20260920-003 五步导航切换：步进 / 回退均为浏览位置，数据按需拉取；进入「正式发布」
  // REQ-20260921-008：docs 步驻留期间启动 AI 总结进度轮询（15 秒一轮），离开即停。
  // REQ-20260929-004：合法步键含 beta（内测，App Store 目标六步形态）；进入内测步按需拉取
  // plan 并启动内测轮询（推送 / 等待处理期间 5 秒一轮），离开即停。
  function setStep(step) {
    return buildActions().setStep(...arguments);
  }

  // 「查看发布记录」程序化激活入口：选中所在卡片版本并进入「发布」步（不跳隐藏模块）
  function openReleaseTab(verId) {
    return buildActions().openReleaseTab(...arguments);
  }

  // BUG-20260928-012 发布直线流程弹窗：按 phase 渲染——
  //   version（补填发行版本号）→ checking（按检查规则检查中）→ confirm（二次确认，列检查项）
  //   failed-check（检查未通过：列失败项 / 请求错误，明确提示本次不进入发布）。
  // 执行不在弹窗内（确认后关闭弹窗，无中间进度界面，仅按钮「发布中…」）。
  function renderPublishConfirm() {
    const flow = state.releaseFlow;
    if (!flow) return '';
    const v = findVersion(flow.verId);
    if (!v) return '';
    // 标签包独立 strong（与 ✓/✕/△ 前缀分属不同文本节点，i18n 全文匹配可命中——
    // BUG-20260928-011 E2 口径沿用到检查弹窗）
    // BUG-20261215-009：npm 登录态检查不通过时，检查行右侧给「去登录」入口（EXPECT-01 指向
    // EXPECT-03 的看板内登录；弹窗内登录不挂靠运行记录，只展示网址与结果）
    const checkItem = (c) => `<li class="${c.ok ? (c.advisory ? 'bld-check-adv' : '') : 'bld-check-fail'}">${c.ok ? (c.advisory ? '△' : '✓') : '✕'} <strong>${i_esc(c.label)}</strong>${c.detail ? `<span class="muted small">${i_esc(c.detail)}</span>` : ''}${c.authLogin ? ` <button type="button" class="btn small" data-rel-login-check>去登录</button>` : ''}</li>`;
    const checksHtml = (checks) => `<ul class="bld-rel-checks">${(checks || []).map(checkItem).join('')}</ul>`;
    const foot = (left, right) => `<footer class="modal-foot">${left}${right}</footer>`;
    const cancelBtn = (disabled) => `<button type="button" class="btn" id="bldRelCancel"${disabled ? ' disabled' : ''}>取消</button>`;
    let title, body, footer;
    if (flow.phase === 'version') {
      title = `发布（${v.id}）`;
      body = `<div class="rel-modal-body">
          <label class="field">发行版本号（与版本显示名分开）
            <input id="bldRelVersion" value="${i_esc(flow.version)}" placeholder="1.2.0（实际对外发行号）"></label>
          ${flow.error ? `<p class="rel-form-err" role="alert">${i_esc(flow.error)}</p>` : ''}</div>`;
      footer = foot(cancelBtn(false), '<button type="button" class="btn primary" id="bldRelGo">开始检查</button>');
    } else if (flow.phase === 'checking') {
      title = '发布前检查';
      body = `<div class="rel-modal-body"><p class="muted" role="status">正在按检查规则检查…</p></div>`;
      // BUG-20261215-009：检查中占位按钮不再复用主按钮 id（bldRelGo）——检查终态（确认 / 未通过）
      // 才出现主按钮，按可见等待 #bldRelGo 的调用方不会命中「正在检查」过渡态
      footer = foot(cancelBtn(true), '<button type="button" class="btn primary" disabled>发布检查中…</button>');
    } else if (flow.phase === 'confirm') {
      title = `发布二次确认（${v.id}）`;
      // REQ-20261127-003：npm 发布项目确认窗列出包名 / 版本 / 仓库 / 产物（SPEC-01——检查
      // 结果在确认前向维护者展示；检查中禁用确认，此阶段已开放确认）。
      // REQ-20261201-004（SPEC-03）：确认窗说明版本号回写计划（package.json 当前 → 发行号；lock
      // 同步更新或不涉及；已一致标明不改动）与将生成的产物文件名；带仓库保留 npm 发布块并显示仓库。
      const wbBox = flow.npm ? `<div class="bld-rel-plan"><strong>版本号回写</strong><ul class="bld-rel-npm">
          <li><strong>package.json</strong><span class="muted">${flow.npm.current === flow.npm.version ? `已是 ${i_esc(flow.npm.version)}，不改动` : `${i_esc(flow.npm.current)} → ${i_esc(flow.npm.version)}`}</span></li>
          <li><strong>package-lock.json</strong><span class="muted">${flow.npm.hasLock ? '同步更新' : '不涉及'}</span></li>
        </ul></div>` : '';
      const npmBox = !flow.npm?.registry ? (flow.npm ? `<div class="bld-rel-plan"><strong>本地版本包</strong><ul class="bld-rel-npm">
          <li><strong>产物</strong><span class="muted">${i_esc(flow.npm.filename)}（确认后生成）</span></li>
        </ul></div>` : '') : `<div class="bld-rel-plan"><strong>npm 发布</strong><ul class="bld-rel-npm">
          <li><strong>包名</strong><span class="muted">${i_esc(flow.npm.name)}</span></li>
          <li><strong>版本</strong><span class="muted">v${i_esc(flow.npm.version)}</span></li>
          <li><strong>仓库</strong><span class="muted">${i_esc(flow.npm.registry)}</span></li>
          <li><strong>产物</strong><span class="muted">${i_esc(flow.npm.filename)}（确认后生成）</span></li>
        </ul></div>`;
      body = `<div class="rel-modal-body">
          ${checksHtml(flow.checks)}
          ${wbBox}
          ${npmBox}
          <p>检查已全部通过。即将发布版本 v${i_esc(flow.version)}。</p>
          <div class="bld-rel-plan"><strong>发布计划</strong><ol>${(flow.planSteps || []).map((s) => `<li>${i_esc(s)}</li>`).join('')}</ol></div></div>`;
      footer = foot(cancelBtn(false), '<button type="button" class="btn primary" id="bldRelGo">确认发布</button>');
    } else if (flow.phase === 'publishing') {
      // REQ-20261127-003（SPEC-02）：发布中显示进度并禁止重复提交（取消与确认均禁用）。
      // REQ-20261201-004：本地模式提示「正在回写版本号并生成本地版本包…」，带仓库沿用 npm 文案。
      // REQ-20261201-010：弹窗里同时列出发布动作清单（执行期间不可中断；逐行结果在结束后的发布页签）。
      const localPack = !!flow.npm && !flow.npm.registry;
      title = localPack ? `生成本地版本包（${v.id}）` : flow.npm ? `发布到 npm（${v.id}）` : `发布（${v.id}）`;
      const actions = flow.planActions || [];
      const firstOpen = actions.findIndex((a) => a.key !== 'main-test');
      body = `<div class="rel-modal-body"><p class="muted" role="status">${localPack ? '正在回写版本号并生成本地版本包…' : flow.npm ? '正在发布到 npm 仓库…' : '正在执行发布动作…'}</p>
          ${flow.npm ? `<p class="muted small">${i_esc(flow.npm.name)} → v${i_esc(flow.npm.version)}${flow.npm.registry ? ` → ${i_esc(flow.npm.registry)}` : `（${i_esc(flow.npm.filename)}）`}</p>` : ''}
          ${actions.length ? renderRelSteps(actions.map((a, idx) => ({ ...a, status: idx === firstOpen ? 'running' : 'pending' })), 'bldPublishWrap') : ''}</div>`;
      footer = foot(cancelBtn(true), '<button type="button" class="btn primary" id="bldRelGo" disabled>发布中…</button>');
    } else if (flow.phase === 'querying') {
      // REQ-20261127-003（SPEC-04）：仓库版本查询进行中，不提供提交入口。
      title = '查询仓库版本';
      body = `<div class="rel-modal-body"><p class="muted" role="status">正在查询仓库版本…</p></div>`;
      footer = foot(cancelBtn(true), '<button type="button" class="btn primary" id="bldRelQuery" disabled>查询版本</button>');
    } else if (flow.phase === 'pending') {
      // REQ-20261127-003（SPEC-04）：上传结果不明且查询未确认——停留待核对，只允许再次查询
      //（标题不含「待核对」，该状态词由下方服务端原因独占承载，避免同文重复）。
      title = 'npm 发布结果未确认';
      body = `<div class="rel-modal-body">
          ${flow.error ? `<p class="rel-form-err" role="alert">${i_esc(flow.error)}</p>` : ''}
          <p class="small">上传结果不明，仓库查询未确认该版本；确认前不会重复提交，可稍后再次查询。</p></div>`;
      footer = foot(cancelBtn(false), '<button type="button" class="btn primary" id="bldRelQuery">查询版本</button>');
    } else if (flow.phase === 'failed-publish') {
      // REQ-20261127-003（SPEC-03）：明确失败保持未发布，展示失败原因，返回后可重新检查发布。
      // REQ-20261201-004：按失败环节提示——回写失败（文件保持原样，未打包）/ 打包或产物核对失败
      //（版本号已回写并保留）/ 上传失败（沿用 npm 文案）。
      title = flow.errorKind === 'publish' ? 'npm 发布失败' : '发布失败';
      const hint = flow.errorKind === 'writeback' ? '本次未打包、未发布；版本文件保持原样。请处理上方原因后重新点击「发布」。'
        : flow.errorKind === 'pack' || flow.errorKind === 'verify' ? `本次未发布；版本号已回写为 v${i_esc(flow.version)}（保留）。请处理上方原因后重新点击「发布」。`
        : '本次未发布到 npm；请处理上方原因后重新点击「发布」。';
      body = `<div class="rel-modal-body">
          ${flow.error ? `<p class="rel-form-err" role="alert">${i_esc(flow.error)}</p>` : ''}
          <p class="small">${hint}</p></div>`;
      footer = '<footer class="modal-foot"><button type="button" class="btn" id="bldRelBack">返回</button></footer>';
    } else {
      title = '检查未通过';
      body = `<div class="rel-modal-body">
          ${flow.checks?.length ? checksHtml(flow.checks) : ''}
          ${renderNpmLoginModal(flow)}
          ${flow.error ? `<p class="rel-form-err" role="alert">${i_esc(flow.error)}</p>` : ''}
          <p class="small">存在不通过项，本次不进入发布；请处理后重新点击「发布」。</p></div>`;
      footer = '<footer class="modal-foot"><button type="button" class="btn" id="bldRelBack">返回</button></footer>';
    }
    return `
      <div class="rel-modal-wrap" id="bldPublishWrap" role="dialog" aria-label="${i_esc(title)}">
        <div class="rel-modal">
          <h3>${i_esc(title)}</h3>
          ${body}
          ${footer}
        </div>
      </div>`;
  }

  // REQ-20261201-010（SPEC-06）发布动作清单：每个动作占一行，带一个状态。每行标记 data-rel-step
  //（main-test / writeback / pack / push-main / push-dev / released / npm）与 data-status（pending / running / done /
  // failed / skipped）；失败行写明原因，成功行写时间与说明。发布页签与执行中的弹窗共用。
  const REL_STEP_ICON = { pending: '○', running: '…', done: '✓', failed: '✗', skipped: '－' };
  function renderRelSteps(steps) {
    const row = (s) => {
      const status = REL_STEP_ICON[s.status] ? s.status : 'pending';
      const text = status === 'pending' ? '等待前一步完成'
        : status === 'running' ? '进行中…'
          : status === 'failed' ? (s.error || '失败')
            : status === 'done' ? [s.at ? fmtTimeLocal(s.at) : '', s.detail || ''].filter(Boolean).join(' · ')
              : (s.detail || '');
      return `<li data-rel-step="${i_esc(s.key)}" data-status="${status}"><span class="bld-rel-step-icon" aria-hidden="true">${REL_STEP_ICON[status]}</span> <strong>${i_esc(s.label)}</strong>${text ? `<span class="muted small">${i_esc(text)}</span>` : ''}</li>`;
    };
    return `<ul class="bld-rel-steps">${(steps || []).map(row).join('')}</ul>`;
  }
  // REQ-20261201-010：npm 一步是否还能续跑——版本已置为已发布（步骤清单 released 成功）且运行
  // 以失败收尾（npm 被拒或结果待核对）。此时主按钮已是「已发布」，重试 / 查询入口单独给出。
  function npmStepOutcome(run) {
    const steps = Array.isArray(run?.steps) ? run.steps : [];
    const released = steps.find((s) => s.key === 'released');
    const npm = steps.find((s) => s.key === 'npm');
    return released?.status === 'done' && run.status === 'failed' ? npm : null;
  }

  // REQ-20261210-005 两步验证面板（npm 步骤带 otpRequired 标记时呈现于动作清单下方）：说明文案
  // + npm 的 EOTP 提示原文（错误区 role=alert）+ 两个入口（网页验证按钮 / 验证码输入与提交）。
  // run.otp 存在时是网页验证等待态：两个入口禁用（不并发两条发布进程）、呈现「取消等待」与
  // 验证网址链接（otp.url，新窗口打开 npm 验证页）。验证码输入草稿保存在 rel.otpCode（重渲染
  // 回填防丢字，错误码可改可再提交）；面板内即时提示 rel.otpHint 优先于 npm 错误原文展示。
  function renderOtpPanel(v, run, rel) {
    const npmStep = (run.steps || []).find((s) => s.key === 'npm') || {};
    const waiting = !!run.otp;
    const errText = rel?.otpHint || npmStep.error || '';
    const disabled = waiting ? ' disabled' : '';
    const wait = waiting ? `<p class="small" data-rel-otp-wait>等待你在浏览器完成验证…</p>
      ${run.otp?.url ? `<p class="small" data-rel-otp-url>验证网址：<a href="${i_esc(run.otp.url)}" target="_blank" rel="noopener">${i_esc(run.otp.url)}</a></p>` : ''}
      <p><button type="button" class="btn small" data-rel-otp-cancel>取消等待</button></p>` : '';
    return `<section class="bld-otp-panel" data-rel-otp-panel>
      <h4>npm 需要两步验证</h4>
      <p class="small">你的 npm 账号开启了两步验证，完成一次验证后上传会自动继续</p>
      ${errText ? `<p class="meta err small" role="alert" data-rel-otp-error>${i_esc(errText)}</p>` : ''}
      ${wait}
      <p><button type="button" class="btn small primary" data-rel-otp-web${disabled}>用安全密钥完成验证（浏览器验证）</button></p>
      <p class="muted small">或输入验证器验证码</p>
      <p><input type="text" class="bld-otp-code" data-rel-otp-code placeholder="6 位验证码或恢复码"${disabled} value="${i_esc(rel?.otpCode || '')}" />
        <button type="button" class="btn small" data-rel-otp-submit${disabled}>验证并继续上传</button></p>
    </section>`;
  }

  // BUG-20261215-009 看板内 npm 登录的两个面板（EXPECT-03）。隐私口径：登录网址与凭证只留在
  // 内存——面板是页面内存呈现，不写运行记录与日志；看板不解析、不保存、不代填 token。
  // 共用状态行文案生成（等待中 / 成功含账号 / 失败含 npm 报错原文与终端登录指引）。
  const npmLoginBody = (login, registry) => {
    if (login.phase === 'done') {
      return `<p class="small" data-rel-login-status><span class="st st-ok">登录成功</span>${login.account ? `（账号：${i_esc(login.account)}）` : ''}</p>`;
    }
    if (login.phase === 'failed') {
      return `<p class="meta err small" role="alert" data-rel-login-status>npm 登录未完成：${i_esc(String(login.err || 'npm 未提供错误信息'))}</p>
      <p class="muted small">没有给出登录网址？请改在终端执行 <code>npm login --registry=${i_esc(registry || '')}</code> 后回来点「重试」。</p>`;
    }
    return `<p class="small">请在浏览器打开下面的网址完成 npm 登录</p>
      <p class="small" data-rel-login-url>${login.url ? `<code>${i_esc(login.url)}</code> <button type="button" class="btn small" data-rel-login-copy>复制</button>` : '正在等待 npm 给出登录网址…'}</p>
      <p class="muted small" data-rel-login-status>等待登录中…</p>`;
  };
  const npmLoginFoot = (login) => login.phase === 'waiting'
    ? '<p><button type="button" class="btn small" data-rel-login-cancel>取消</button></p>'
    : '<p><button type="button" class="btn small" data-rel-login-close>关闭</button></p>';
  const npmLoginPanelHtml = (login, registry) => login ? `<section class="bld-otp-panel" data-rel-login-pane>${npmLoginBody(login, registry)}${npmLoginFoot(login)}</section>` : '';

  // 检查弹窗内的登录面板（「去登录」发起，不挂靠运行记录——只展示网址与结果）；
  // 登录成功后提示重新点「发布」复查登录态。
  function renderNpmLoginModal(flow) {
    const login = flow?.login || null;
    if (!login) return '';
    const done = login.phase === 'done';
    return `${done ? npmLoginBody(login) : ''}
      ${done ? '' : npmLoginPanelHtml(login, flow.npm?.registry)}`;
  }

  // 失败区的登录面板（npm 步骤带 authRequired 标记时「登录 npm」主按钮发起）：等待态展示
  // 网址与取消，完成态收起为一行结果（登录成功含账号 / 失败含报错原文，可关闭后再发起）。
  function renderNpmLoginPane(v, rel) {
    const login = rel?.login || null;
    if (!login) return '';
    if (login.phase === 'done') return npmLoginBody(login);
    if (!rel.loginOpen) return '';
    return npmLoginPanelHtml(login, npmOutcomeRegistry(v, rel));
  }
  // 登录指向的发布仓库（失败运行记录的 npm 配置优先；面板失败指引与检查弹窗共用）
  function npmOutcomeRegistry(v, rel) {
    const run = (rel?.runs || []).find((r) => ['failed', 'canceled'].includes(r.status)
      && (r.steps || []).some((s) => s.key === 'npm' && s.authRequired));
    return run?.npm?.registry || null;
  }

  /* ---------- BUG-20260928-012 发布页签渲染（运行记录展示模块已删除：直线流程 + 结果面板） ---------- */

  // BUG-20260928-012：发布区收敛为唯一「发布」主按钮（BUG-20260928-002 口径保留）——点击
  // 弹检查（openPublishConfirm 直线流程）。未就绪禁用并就近说明原因（请先完成合并入 main /
  // 发布中… / 已发布）；直线流程弹窗开着（检查 / 确认）同样禁用；执行失败的服务端原因
  // 就近反馈（publishError，role=alert）。REQ-20260929-002：删除「未配置官网仓库」禁用提示
  // 与「前往设置」入口（发布不依赖官网仓库配置）。发布主按钮始终可见。
  function renderPublishActions(v, rel) {
    const { flowBusy, running, succeeded, released, reason, label } = buildActions().publishControls(v, rel);
    return `<section class="bld-publish-actions"><p>
      <button type="button" class="btn primary bld-publish-btn" data-rel-publish="${i_esc(v.id)}"${reason || flowBusy ? ' disabled' : ''}>${label}</button>
      ${reason && !succeeded && !released ? `<span class="muted">${i_esc(reason)}</span>` : ''}</p>
      ${rel?.publishError ? `<p class="rel-form-err" role="alert">${i_esc(rel.publishError)}</p>` : ''}</section>`;
  }

  // REQ-20261201-009：耗时 / 已用时间显示——不足 1 分钟按整秒向上取整（如 4s），满 1 分钟按「XmYs」
  function fmtElapsed(ms) {
    const sec = Math.ceil(Math.max(0, Number(ms) || 0) / 1000);
    return sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m${sec % 60}s`;
  }

  // 失败用例重跑：转通过留痕里的首轮错误摘要——取首行、超长截断加「…」（完整原文在发布记录与日志里）
  function fmtFirstError(message) {
    const head = String(message || '').split('\n')[0].trim() || '（未提供错误信息）';
    return head.length > 160 ? `${head.slice(0, 160)}…` : head;
  }

  // REQ-20261201-009：「main 全量测试」一行（SPEC-03～08）——按运行记录里的 mainTest 渲染：
  // 进行中（正在测试 · 已用；重跑进行中改显示「正在重跑 · 第 N 轮 · 文件 i/总数」）/ 通过（用例数
  // 与耗时；重跑转通过时追加重跑轮次与逐用例留痕）/ 已跳过 / 失败（用例数与 Bug 编号 + 失败详情；
  // 重跑过时注记轮次与仍失败数量、未取得结果注记）/ 测试超时 / main 变化作废 / 服务重启中断。
  // 失败详情按测试文件分组、默认展开，可点按钮收起。
  function renderMainTest(run, rel) {
    const mt = run?.mainTest;
    if (!mt) return '';
    const row = (mark, text, extra = '') => `<p class="small bld-main-test">${mark ? `<span class="bld-mt-mark">${mark}</span> ` : ''}<strong>main 全量测试</strong>${text ? ` <span>${i_esc(text)}</span>` : ''}${extra}</p>`;
    const rerunNotes = Array.isArray(mt.rerun?.notes) ? mt.rerun.notes.map((n) => `<p class="muted small">${i_esc(String(n || ''))}</p>`).join('') : '';
    if (mt.phase === 'testing') {
      if (mt.rerun && Number.isFinite(Number(mt.rerun.round))) {
        return row('…', `正在重跑 · 第 ${mt.rerun.round} 轮 · 文件 ${mt.rerun.fileIndex}/${mt.rerun.fileCount}`, '<span class="muted small">（通过后才继续发布）</span>');
      }
      return row('…', `正在测试 · 已用 ${fmtElapsed(Date.now() - Date.parse(mt.startedAt || Date.now()))}`, '<span class="muted small">（通过后才继续发布）</span>');
    }
    const bugs = (mt.bugIds || []).join('、');
    if (mt.status === 'passed') {
      const rerunList = (mt.rerun && Array.isArray(mt.rerun.passedOnRerun)) ? mt.rerun.passedOnRerun : [];
      if (Number(mt.rerun?.rounds) > 0 && rerunList.length) {
        // 重跑转通过：通过行追加重跑轮次，下方逐用例留痕（用例名 · 轮次 · 首轮错误），默认展开；
        // 转通过的用例不当作首轮就通过（首轮错误随留痕展示）
        const text = `通过 · ${mt.tests ?? '—'} 个用例 · 耗时 ${fmtElapsed(mt.durationMs)}；重跑 ${mt.rerun.rounds} 轮后 ${rerunList.length} 个用例转通过`;
        const detail = `<div class="bld-mt-failures">${rerunList.map((c) => `<div class="bld-mt-file"><ul><li><span>${i_esc(`${c.name || '（未提供用例名）'} · 第 ${c.round} 轮转通过 · 首轮错误：${fmtFirstError(c.firstMessage)}`)}</span></li></ul></div>`).join('')}</div>`;
        return `${row('✓', text)}${detail}`;
      }
      return row('✓', `通过 · ${mt.tests ?? '—'} 个用例 · 耗时 ${fmtElapsed(mt.durationMs)}`);
    }
    if (mt.status === 'skipped') {
      return row('–', `已跳过 · ${mt.reason || '项目未配置 test 脚本，未做全量测试'}`);
    }
    if (mt.status === 'voided') {
      return `${row('✕', 'main 在测试期间有新提交，本次发布作废')}${rerunNotes}<p class="muted small">这不是测试失败，不提 Bug；请重新点击「发布」重新发布。</p>`;
    }
    if (mt.status === 'interrupted') {
      return row('✕', '服务重启，main 全量测试中断，请重新发布');
    }
    if (mt.status === 'timeout') {
      return `${row('✕', `测试超时未完成 · 已提 ${bugs || 'Bug 失败'}`)}${rerunNotes}<p class="muted small">全量测试超过时限被终止，没有拿到用例结果；处理后重新点击「发布」。</p>`;
    }
    if (mt.status === 'failed') {
      const failures = mt.failures || [];
      const byFile = new Map();
      for (const f of failures) {
        const file = f.file || '（未提供文件）';
        if (!byFile.has(file)) byFile.set(file, []);
        byFile.get(file).push(f);
      }
      const collapsed = !!rel?.mainTestCollapsed;
      const detail = collapsed ? '' : `<div class="bld-mt-failures">${[...byFile].map(([file, list]) => `<div class="bld-mt-file"><code>${i_esc(file)}</code><ul>${list.map((f) => `<li><span>${i_esc(f.name || '（未提供用例名）')}</span><span class="muted">${i_esc(f.message || '（未提供错误原因）')}</span></li>`).join('')}</ul></div>`).join('')}</div>`;
      const bugNote = bugs ? `已提 ${bugs}` : mt.bugError ? `自动提 Bug 失败：${mt.bugError}` : '未提 Bug';
      const rerunTail = Number(mt.rerun?.rounds) > 0 ? `；重跑 ${mt.rerun.rounds} 轮后仍失败 ${failures.length} 个用例` : '';
      return `${row('✕', `失败 ${failures.length} 个用例 · ${bugNote}${rerunTail}`, `<button type="button" class="btn small" data-rel-mt-toggle>${collapsed ? '查看失败详情' : '收起失败详情'}</button>`)}${rerunNotes}${detail}`;
    }
    return '';
  }

  // BUG-20260928-012 发布页签主体：不再展示发布运行记录模块（列表卡片 / 运行详情已删除），
  // 直线流程出结果——成功：发布时间（本地时区格式化）+ 标签更新与锁定说明；执行中：无中间
  // 进度界面（人工口径，仅按钮「发布中…」）；失败：错误信息 + 「重试」；空闲：直线流程说明。
  // draft / canceled 运行不上屏（内部草稿复用机制保留，无取消草稿入口）。
  // REQ-20260929-004：目标为 App Store 时页签顶部渲染「上架（App Store Connect）」区域卡片
  //（上架状态徽标 + 自动化配置项清单逐项反馈 + 自动配置 / 重试失败项 + ASC 版本页链接）。
  // REQ-20261201-010（SPEC-06 / 07 / 05-1 / 05-2）：执行结束后弹窗关闭，同一张动作清单留在页签里
  //（离开再回来还能看到每一步结果）；失败时清单下方是原因和「重试」——从失败的那一步继续。npm
  // 一步失败 / 待核对时版本已是「已发布」：清单下方显示「npm 上传未完成」与单独的「重试」/「查询版本」。
  function renderReleasePane(v) {
    const rel = relOf(v);
    const pane = (body) => `<div class="bld-rel-pane" data-rel-ver="${i_esc(v.id)}">${renderStorefrontCard(v)}${renderPublishActions(v, rel)}${body}</div>`;
    if (!rel || rel.phase === 'loading') {
      return pane('<p class="muted" role="status">正在加载发布记录…</p>'); // 页签与版本选择仍可用，不以旧记录顶替
    }
    if (rel.phase === 'error') {
      return pane(`<p class="rel-form-err" role="alert">发布记录读取失败：${i_esc(rel.error || '未知原因')}</p>
        <p><button type="button" class="btn small" id="bldRelRetry">重试</button>
          <span class="muted small">重试只重新读取记录，不执行任何发布操作。</span></p>`);
    }
    const runs = rel.runs || [];
    const succeededRun = runs.find((r) => r.status === 'succeeded');
    // REQ-20261201-009：确认后启动请求在途、服务端运行记录尚未取回时，按占位把它视同进行中的运行
    //（占位带点击时间且 main 配置了 test 脚本时显示「正在测试」；未配置时只禁用按钮）
    const pending = rel.mainTestPending && !runs.some((r) => r.id === rel.mainTestPending.runId && !['running', 'prechecking'].includes(r.status))
      ? { id: rel.mainTestPending.runId, status: 'running', version: v.release?.version || '', mainTest: rel.mainTestPending.startedAt ? { phase: 'testing', startedAt: new Date(rel.mainTestPending.startedAt).toISOString() } : null }
      : null;
    if (succeededRun) {
      // BUG-20260928-002 已发布态从简 + BUG-20260928-012 发布时间本地时区格式化
      // REQ-20261201-004（SPEC-06）：本地模式成功后在「发布成功」下方显示产物路径。
      const localPackage = succeededRun.npm && !succeededRun.npm.registry ? succeededRun.npm.tarball : null;
      // REQ-20261201-010：发布成功后动作清单留在页签；REQ-20261201-009：结果面板保留「main 全量测试」一行（通过或已跳过）
      return pane(`${renderRelSteps(succeededRun.steps)}<p class="small"><span class="st st-ok">✓ 发布成功</span>（v${i_esc(succeededRun.version || '未提供')}）</p>
        ${renderMainTest(succeededRun, rel)}
        ${localPackage ? `<p class="small">本地版本包：<code>${i_esc(localPackage)}</code></p>` : ''}
        <p class="bld-rel-pubtime">发布时间：${i_esc(fmtTimeLocal(succeededRun.updatedAt))}（本地时间）</p>
        <p class="bld-iso-note" role="status">发布成功：版本计划标签已更新为「已发布」，发布计划已锁定、不允许再修改（关联条目与提交 / 合并入 main / AI 完善 / 文档合并等不可再调整，如需调整请新建版本）。</p>`);
    }
    if (runs.some((r) => ['running', 'prechecking'].includes(r.status)) || pending) {
      // REQ-20261201-010：执行中显示动作清单当前进度；REQ-20261201-009：main 全量测试进行中时
      // 额外显示「正在测试 · 已用」一行（离开再回来按服务端运行记录重新渲染）。
      // REQ-20261210-005：网页验证等待中（服务端在在途运行上附带 otp 字段）额外呈现等待态面板：
      // 验证网址链接 + 取消等待，两个入口禁用（不并发两条发布进程）。
      const activeRun = runs.find((r) => ['running', 'prechecking'].includes(r.status)) || pending;
      const otpWait = activeRun && !pending && activeRun.otp;
      return pane(`${activeRun?.steps?.length ? renderRelSteps(activeRun.steps) : ''}${renderMainTest(activeRun, rel)}${otpWait ? renderOtpPanel(v, activeRun, rel) : ''}`);
    }
    const failedRun = runs.find((r) => r.status === 'failed');
    const npmOutcome = npmStepOutcome(failedRun);
    if (failedRun?.npmPending) {
      // REQ-20261127-003（SPEC-04）：npm 发布结果待核对——保留查询入口，确认前不重复提交
      //（主按钮已由 publishControls 禁用并说明；确认弹窗开着时入口由弹窗独占，不在面板重复渲染）。
      const flowOpenHere = state.releaseFlow?.verId === v.id;
      return pane(`${renderRelSteps(failedRun.steps)}<p class="meta small" role="alert"><strong>npm 发布结果待核对</strong>${failedRun.error?.message ? `<span class="muted small">${i_esc(failedRun.error.message)}</span>` : ''}</p>
        ${flowOpenHere ? '' : `<p><button type="button" class="btn small primary" data-rel-query="${i_esc(v.id)}">查询版本</button>
          <span class="muted small">${npmOutcome ? '版本已是「已发布」（main、dev 已推送）。查询确认版本已在仓库即完成；确认前不会重复上传。' : '查询确认版本已在仓库才标记已发布；确认前不会重复提交。'}</span></p>`}`);
    }
    if (failedRun) {
      const failedStep = (failedRun.steps || []).find((s) => s.status === 'failed');
      const errMsg = failedStep?.error || failedRun.error?.message || null;
      const stepsHtml = failedRun.steps?.length ? renderRelSteps(failedRun.steps) : '';
      if (npmOutcome) {
        // REQ-20261210-005（SC-1）：npm 被 EOTP 拒绝——版本保持已发布，呈现两步验证面板
        //（网页验证入口 + 验证码输入），错误区如实显示 npm 的提示原文（自行提取，重开页面仍在）。
        if (npmOutcome.otpRequired) {
          // BUG-20261215-011（EXPECT-01 / 02）：面板形态同样提供「重试」与「查询版本」兜底入口——
          // 两个验证出口都走不通时，可在终端手动发布同一版本后点「查询版本」收口，或经完整
          // 检查与确认重试；确认弹窗开着时查询入口由弹窗独占，不在面板重复渲染（flowOpenHere）。
          const flowOpenHere = state.releaseFlow?.verId === v.id;
          return pane(`${stepsHtml}${renderOtpPanel(v, failedRun, rel)}
          <p class="muted small">验证无法完成时的兜底：可在终端手动发布同一版本后点「查询版本」收口</p>
          <p><button type="button" class="btn small" data-rel-retry-publish="${i_esc(v.id)}">重试</button>
          <span class="muted small">重新检查、再次确认后从 npm 一步继续，上传前会先查询仓库、已有该版本就直接完成。</span>
          ${flowOpenHere ? '' : `<button type="button" class="btn small" data-rel-query="${i_esc(v.id)}">查询版本</button>
          <span class="muted small">只查询不提交：仓库已有该版本即标记发布完成。</span>`}</p>`);
        }
        // BUG-20261215-009（EXPECT-02 / 03）：npm 因「未登录或登录凭证已失效」被拒——失败说明
        // 红字点名仓库（服务端消息），主按钮「登录 npm」在看板内完成登录（伪终端执行 npm login，
        // 登录网址只在内存）；登录只在本机写入凭证、不上传——npm 一步保持失败态，点「重试」
        // 才补做 npm 一步。「重试」「查询版本」兜底入口沿用既有文案。
        if (npmOutcome.authRequired) {
          const flowOpenHere = state.releaseFlow?.verId === v.id;
          return pane(`${stepsHtml}<p class="meta err small" role="alert">✕ npm 上传未完成：${i_esc(String(errMsg || '未提供'))}</p>
          ${renderNpmLoginPane(v, rel)}
          <p class="muted small">登录只在本机完成 npm 登录，不会上传；重试只补做 npm 一步。</p>
          ${rel?.loginOpen ? '' : `<p><button type="button" class="btn small primary" data-rel-login-npm="${i_esc(v.id)}">登录 npm</button></p>`}
          <p><button type="button" class="btn small primary" data-rel-retry-publish="${i_esc(v.id)}">重试</button>
          <span class="muted small">重新检查、再次确认后从 npm 一步继续，上传前会先查询仓库、已有该版本就直接完成。</span>
          ${flowOpenHere ? '' : `<button type="button" class="btn small" data-rel-query="${i_esc(v.id)}">查询版本</button>
          <span class="muted small">只查询不提交：仓库已有该版本即标记发布完成。</span>`}</p>`);
        }
        // REQ-20261201-010（SPEC-05-1）：版本保持已发布，只重发 npm。BUG-20261210-005（EXPECT-01）：
        // 确定失败形态同样提供「查询版本」收口入口——人工已在外部发布同一版本时向仓库核对即可完成，
        // 「重试」在上传前也会先查询仓库（EXPECT-02）；确认弹窗开着时查询入口由弹窗独占，不在面板重复渲染。
        const flowOpenHere = state.releaseFlow?.verId === v.id;
        return pane(`${stepsHtml}<p class="meta err small" role="alert">✕ npm 上传未完成：${i_esc(String(errMsg || '未提供'))}</p>
          <p class="muted small">版本已是「已发布」（main、dev 已推送）。如果你已在终端手动发布过同一版本，点「查询版本」向仓库核对即可完成；两种入口都不会重复上传。</p>
          <p><button type="button" class="btn small primary" data-rel-retry-publish="${i_esc(v.id)}">重试</button>
          <span class="muted small">重新检查、再次确认后从 npm 一步继续，上传前会先查询仓库、已有该版本就直接完成。</span>
          ${flowOpenHere ? '' : `<button type="button" class="btn small primary" data-rel-query="${i_esc(v.id)}">查询版本</button>
          <span class="muted small">只查询不提交：仓库已有该版本即标记发布完成。</span>`}</p>`);
      }
      const failedStage = (failedRun.stages || []).find((s) => s.status === 'failed'); // 存量旧运行（有执行阶段）沿用失败阶段说明
      return pane(`${stepsHtml}<p class="meta err small" role="alert">✕ 发布失败：${i_esc(String(errMsg || failedStage?.error || '未提供'))}</p>
        ${failedStage?.label ? `<p class="muted small">失败阶段：${i_esc(failedStage.label)}</p>` : ''}
        ${renderMainTest(failedRun, rel)}
        <p><button type="button" class="btn small primary" data-rel-retry-publish="${i_esc(v.id)}">重试</button>
          <span class="muted small">版本保持未发布。解决后点「重试」（重新检查 → 确认，不跳过确认），从失败的一步继续，已成功的动作不重做。</span></p>`);
    }
    // REQ-20261210-005（SC-7）：网页验证等待中被取消的运行——动作清单与验证面板如实保留，
    // 可从面板重新发起验证（直接重跑 npm 步，不需要重新检查与确认）；已发布的版本不回退。
    const canceledOtpRun = runs.find((r) => r.status === 'canceled'
      && (r.steps || []).some((s) => s.key === 'npm' && s.otpRequired));
    if (canceledOtpRun) {
      return pane(`${canceledOtpRun.steps?.length ? renderRelSteps(canceledOtpRun.steps) : ''}
        <p class="meta small" role="status">发布已取消：网页验证等待中被取消，已完成的步骤与「已发布」状态保持不变。</p>
        ${renderOtpPanel(v, canceledOtpRun, rel)}`);
    }
    // REQ-20260929-002：不构建产品源码、不构建官网（行为保持不变）；REQ-20261201-010：确认后先跑
    // main 全量测试、写回版本号并提交、打包、推送 main 与 dev，都成功才置为已发布，再发布到 npm（已配置的项目）。
    // BUG-20261208-002：说明文案删除「不构建产品源码、不构建官网仓库」；「尚未发布。」与未合并提示
    // 各自独立成节点，流程长句独占一个文本节点，与 i18n.js 词典键精确匹配——此前整段一个文本节点、
    // 词典键只有长句，精确匹配永不命中，英文界面该段从未翻译。
    return pane(`<p class="muted small"><span>尚未发布。</span>点击「发布」：先按检查规则检查，有不通过项会明确提示且不进入发布；全部通过并二次确认后，依次执行 main 全量测试、写回版本号并提交、打包、推送 main 与 dev 到 origin、把版本计划状态更新为「已发布」、发布到 npm（未配置 npm 时跳过），前一步成功才做下一步；发布时间取置为已发布那一步的时点。${!buildActions().versionControls(v).merged ? '<span>当前版本未合并，请先完成合并入 main。</span>' : ''}</p>`);
  }

  /* ---------- REQ-20260929-004 内测页签与发布页上架区域（App Store 目标） ---------- */

  // 内测阶段进度行（构建 → 上传 → ASC 处理 → 内测）：已完成段打 ✓、当前段高亮。
  const BETA_STAGES = [['build', '构建'], ['upload', '上传'], ['wait', 'ASC 处理'], ['test', '内测']];
  function betaStageIndexOf(beta) {
    return buildActions().betaStageIndexOf(...arguments);
  }

  // REQ-20260930-004 新构建号预览（确认弹窗展示用）：与服务端 beta-flow.nextBuildNoOf 同
  // 口径（时间戳秒，与当前构建号相同则 +1）；实际构建号以推送执行时自动生成为准（必不同
  // 于当前构建号）。
  function previewNextBuild(cur) {
    return buildActions().previewNextBuild(...arguments);
  }

  // 发布页上架区域卡片（仅目标为 App Store 时出现）：上架状态徽标（未上架 / 配置中 /
  // 部分失败 / 待提审 / 已上线）、自动化配置项清单（逐项 ✓ / ✕ / 执行中）、「自动配置上架」
  // 与「重试失败项」按钮、ASC 版本页链接（新窗口）；模拟运行显式标注 simulated；最终提审
  // 由用户在 ASC 手动操作（本看板不调用提审接口）。
  function renderStorefrontCard(v) {
    const pf = pfOf(v);
    const plan = pf?.plan;
    if (!plan || plan.releaseTarget !== 'app-store') return '';
    const sf = plan.storefront || { status: 'idle', statusLabel: '未上架', items: [] };
    const running = sf.status === 'running';
    const partial = sf.status === 'partial';
    const busy = running || pf?.sfBusy;
    const cls = (st) => (st === 'done' ? 'st-ok' : st === 'failed' ? 'st-fail' : st === 'running' ? 'st-run' : 'st-mute');
    const mark = (st) => (st === 'done' ? '✓' : st === 'failed' ? '✕' : st === 'running' ? '…' : '○');
    const items = (sf.items || []).map((it) => `<li class="bld-sf-item"><span class="st ${cls(it.state)}">${mark(it.state)}</span> <strong>${i_esc(it.label)}</strong>${it.detail ? `<span class="muted small">${i_esc(it.detail)}</span>` : ''}</li>`).join('');
    return `<section class="bld-sf-card" data-sf-ver="${i_esc(v.id)}">
      <h4>上架（App Store Connect）${sf.simulated ? ' <span class="st st-wait">simulated</span>' : ''}</h4>
      <p class="small"><span class="st ${sf.status === 'released' ? 'st-ok' : partial ? 'st-fail' : running ? 'st-run' : 'st-mute'}">${i_esc(sf.statusLabel || '未上架')}</span>${sf.reviewStateLabel && sf.status !== 'released' ? ` <span class="muted small">当前 ASC 状态：${i_esc(sf.reviewStateLabel)}</span>` : ''}</p>
      <ul class="bld-sf-items">${items}</ul>
      <div class="dep-toolbar">
        <button type="button" class="btn small primary" data-sf-run="${i_esc(v.id)}"${busy ? ' disabled' : ''}>${running ? '配置中…' : '自动配置上架'}</button>
        ${partial ? `<button type="button" class="btn small" data-sf-run="${i_esc(v.id)}"${busy ? ' disabled' : ''}>重试失败项</button>` : ''}
        ${sf.ascEntry ? `<a class="btn small quiet" href="${i_esc(sf.ascEntry)}" target="_blank" rel="noreferrer">ASC 版本页 ↗</a>` : ''}
      </div>
      <p class="muted small">自动执行 ASC 可自动化配置项（逐项反馈结果；重试只执行未完成项，不重复已成功操作）。最终「Submit for Review」提审由你在 ASC 手动操作，本看板不调用提审接口；上架成功（已上线）才能通过发布检查。</p>
    </section>`;
  }

  // 内测页签（App Store 目标六步第五步）：内测任务卡（状态徽标 + 阶段进度 + 主按钮 +
  // REQ-20260930-003 上传成功后的下一步指引）+ 版本信息区（版本号 / 构建号只读展示 +
  // REQ-20260930-004 构建历史轮替展示）+ ASC 链接区；「内测完成」「重新上传新构建」均弹二次
  // 确认防误触。BUG-20260930-008：What's New 展示区与其下方的手动同步按钮删除（自动同步
  // 仍在服务端静默进行，界面不再展示）。
  function renderBetaPane(v) {
    const pf = pfOf(v);
    const wrap = (body) => `<div class="bld-beta-pane" data-beta-ver="${i_esc(v.id)}">${body}${renderBetaConfirm(v)}${renderBetaFixConfirm(v)}${renderBetaRebuildConfirm(v)}</div>`;
    if (!pf || pf.phase === 'loading' || !pf.plan) {
      return wrap('<p class="muted" role="status">正在读取内测记录…</p>');
    }
    if (pf.phase === 'error') {
      return wrap(`<p class="rel-form-err" role="alert">内测记录读取失败：${i_esc(pf.error || '未知原因')}</p>
        <p><button type="button" class="btn small" data-pf-retry>重试</button>
          <span class="muted small">重试只重新读取记录，不执行任何内测操作。</span></p>`);
    }
    const plan = pf.plan;
    if (plan.releaseTarget !== 'app-store') {
      return wrap('<p class="muted">当前上架目标为「不涉及」：无内测任务（可在「设置 → 上架目标」切换为 App Store）。</p>');
    }
    const beta = plan.beta || { status: 'idle', statusLabel: '未开始', button: 'push' };
    // REQ-20260930-003：版本号锁定版本计划（只读展示，与 publish-plan versionNumber 同源）
    const verVal = String(plan.versionNumber || beta.version || '');
    const done = buildActions().betaPresentation(beta).done;
    const busy = pf.betaBusy;
    const stageIdx = betaStageIndexOf(beta);
    const stagesHtml = BETA_STAGES.map((s, i) => `<span class="bld-beta-stage${i === stageIdx ? ' active' : ''}${i < stageIdx ? ' done' : ''}">${i < stageIdx ? '✓ ' : ''}${s[1]}</span>`).join('<span class="muted" aria-hidden="true">→</span>');
    let mainBtn;
    if (beta.button === 'complete') {
      mainBtn = `<button type="button" class="btn primary" data-beta-complete="${i_esc(v.id)}"${busy ? ' disabled' : ''}>内测完成</button>`;
    } else if (beta.button === 'push') {
      mainBtn = `<button type="button" class="btn primary" data-beta-push="${i_esc(v.id)}"${busy ? ' disabled' : ''}>${buildActions().betaPresentation(beta).failed ? '重试推送' : '推送到 TestFlight'}</button>`;
    } else {
      mainBtn = `<button type="button" class="btn" disabled>${buildActions().betaPresentation(beta).processing ? '等待 ASC 处理…' : buildActions().betaPresentation(beta).pushing ? '推送中…' : '已完成'}</button>`;
    }
    // REQ-20260930-004 重新上传入口：testing（内测中发现 bug 修复后换新构建再测）与 failed
    //（旧构建已失效 / 明确想换构建）双态提供，与主按钮并存；执行中（pushing / processing）
    // rebuildable 为 false 不出现，busy 期间禁用防重复触发。
    const rebuildBtn = beta.rebuildable
      ? `<button type="button" class="btn" data-beta-rebuild="${i_esc(v.id)}"${busy ? ' disabled' : ''}>${buildActions().betaPresentation(beta).failed ? '重新构建上传' : '重新上传新构建'}</button>`
      : '';
    const rebuildHint = buildActions().betaPresentation(beta).failed && beta.rebuildable
      ? '<p class="muted small">重试推送＝查询既有上传（不重复上传，适用等待超时 / 服务中断恢复）；重新构建上传＝生成新构建号（适用 ASC 处理失败 INVALID 等旧构建已失效场景）。</p>'
      : '';
    // REQ-20260930-003：下一步指引——构建已上传 / 处理完成且 build 已知时展示，直至
    //「内测完成」；入口 testFlightUrl 缺失回退 ASC 入口（再缺失回退通用入口，文案随目标切换）。
    const ns = beta.nextStep || null;
    const nextStepHtml = ns ? `
        <div class="bld-beta-nextstep" data-beta-nextstep role="note">
          <p class="small"><strong>▶ 下一步：到 TestFlight 把构建 ${i_esc(ns.build)} 加入相应测试组</strong></p>
          <p><a class="btn small primary" href="${i_esc(ns.testFlightUrl || ns.ascEntry || 'https://appstoreconnect.apple.com')}" target="_blank" rel="noreferrer">${ns.testFlightUrl ? '打开 TestFlight ↗' : '打开 App Store Connect ↗'}</a></p>
        </div>` : '';
    // BUG-20260930-008：What's New 同步状态与摘要展示区整体删除（原 REQ-20260930-003 的
    // 同步状态 / 小节摘要 / 手动同步入口不再上界面；CHANGELOG 自动同步仍由服务端进行）。
    // BUG-20260930-009：同步失败 / 自动重试中恢复可见——仅异常态上界面（常态 synced /
    // missing 仍不展示），failed 附手动重试入口（BUG-20260930-009 根因 3）。
    const wnSyncHtml = renderBetaWnSync(beta, busy);
    // REQ-20260930-002：签名错误指引首屏（guide 优先），原始错误在 details 展开（不吞不改写）
    const errFirst = beta.errorGuide || beta.error;
    const errHtml = errFirst
      ? `<span class="rel-form-err small" role="alert">✕ ${i_esc(errFirst)}</span>${beta.errorGuide && (beta.error || beta.errorDetail) ? `<details class="bld-beta-err-detail small"><summary>查看原始错误详情</summary><pre>${i_esc(beta.errorDetail || beta.error)}</pre></details>` : ''}`
      : '';
    const capFixHtml = renderBetaCapFix(v, beta);
    return wrap(`
      <section class="bld-beta-card">
        <h4>内测任务 <span class="st ${buildActions().betaPresentation(beta).testing || done ? 'st-ok' : buildActions().betaPresentation(beta).failed ? 'st-fail' : buildActions().betaPresentation(beta).fixDisabled ? 'st-run' : 'st-mute'}">${i_esc(beta.statusLabel)}</span>${beta.simulated ? ' <span class="st st-wait">simulated</span>' : ''}</h4>
        <p class="bld-beta-stages" aria-label="内测阶段进度">${stagesHtml}</p>
        <div class="dep-toolbar">
          ${mainBtn}
          ${rebuildBtn}
          ${errHtml}
          ${done && beta.completedAt ? `<span class="muted small">完成于 ${i_esc(fmtTimeLocal(beta.completedAt))}（本地时间）</span>` : ''}
        </div>
        ${rebuildHint}
        ${nextStepHtml}
        ${wnSyncHtml}
        ${beta.capabilityCheck?.state === 'degraded' && beta.capabilityCheck.warning ? `<p class="muted small" role="status">△ ${i_esc(beta.capabilityCheck.warning)}</p>` : ''}
        ${capFixHtml}
        ${!done ? '' : '<p class="muted small">内测任务已结束（完成时点已记录）；「发布」步已随内测完成解锁。</p>'}
      </section>
      <section class="bld-beta-info">
        <h4>版本信息（App Store Connect）</h4>
        <dl class="bld-beta-facts">
          <div><dt>版本号</dt><dd><strong>${i_esc(verVal || '—')}</strong> <span class="muted small">（取自版本计划，只读）</span></dd></div>
          <div><dt>构建号</dt><dd>${beta.build ? `<strong>${i_esc(beta.build)}</strong> <span class="muted small">（自动生成，只读）</span>` : '<span class="muted">—</span> <span class="muted small">（推送时自动生成）</span>'}</dd></div>
          ${(beta.buildHistory || []).length ? `<div><dt>构建历史</dt><dd>${beta.buildHistory.map((h) => `<span class="muted">${i_esc(h.build || '—')}（已轮替）</span>`).join(' <span class="muted" aria-hidden="true">→</span> ')} <span class="muted" aria-hidden="true">→</span> <strong>${i_esc(beta.build || '—')}</strong>（当前）</dd></div>` : ''}
        </dl>
      </section>
      <section class="bld-beta-links">
        <h4>相关链接</h4>
        <p><a href="${i_esc(beta.links?.ascEntry || 'https://appstoreconnect.apple.com')}" target="_blank" rel="noreferrer">App Store Connect 版本页 ↗</a>
           · <a href="${i_esc(beta.links?.testFlight || 'https://appstoreconnect.apple.com')}" target="_blank" rel="noreferrer">TestFlight ↗</a></p>
      </section>`);
  }

  // BUG-20260930-009：What's New 同步异常态展示（常态不上界面，沿用 BUG-20260930-008 口径）——
  // failed：失败原因 + 「重试同步」手动入口（经 /beta/info 复用服务端 CHANGELOG 驱动同步）；
  // syncing 且带 retry：服务端延迟自动重试进度（等待期 infoSync 保持 syncing，轮询持续刷新）。
  // 标识全新（bld-beta-sync / data-beta-wn-retry），不与 BUG-20260930-008 删除的旧入口混同。
  function renderBetaWnSync(beta, busy) {
    const info = beta?.infoSync;
    if (!info) return '';
    if (info.state === 'failed') {
      return `<div class="bld-beta-sync" role="alert">
          <span class="rel-form-err small">✕ ${i_esc(`What's New 自动同步未完成：${info.error || '未知原因'}`)}</span>
          <button type="button" class="btn small" data-beta-wn-retry${busy ? ' disabled' : ''}>重试同步</button>
        </div>`;
    }
    if (info.state === 'syncing' && info.retry) {
      const r = info.retry;
      return `<div class="bld-beta-sync" role="status">
          <span class="muted small">△ ${i_esc(`What's New 自动同步重试中（第 ${r.attempt ?? '?'}/${r.maxAttempts ?? '?'} 次）：上次失败：${r.lastError || info.error || '未知原因'}`)}</span>
        </div>`;
    }
    return '';
  }

  // 「内测完成」二次确认弹窗（防误触）：说明完成后内测任务结束并记录时点。
  function renderBetaConfirm(v) {
    const pf = pfOf(v);
    if (!pf?.betaConfirm) return '';
    return `
      <div class="rel-modal-wrap" id="bldBetaWrap" role="dialog" aria-label="内测完成确认">
        <div class="rel-modal">
          <h3>内测完成确认（${i_esc(v.id)}）</h3>
          <div class="rel-modal-body">
            <p>本版构建已处理为 VALID（内测中）。确认完成后内测任务结束并记录完成时点，「发布」步将解锁；完成后不可重复提交。</p>
          </div>
          <footer class="modal-foot">
            <button type="button" class="btn" id="bldBetaCancel"${pf.betaBusy ? ' disabled' : ''}>取消</button>
            <button type="button" class="btn primary" id="bldBetaConfirmGo"${pf.betaBusy ? ' disabled' : ''}>${pf.betaBusy ? '提交中…' : '确认完成'}</button>
          </footer>
        </div>
      </div>`;
  }

  // REQ-20260930-002：签名能力预检失败修复区——缺失能力清单（可自动启用 / 需人工分标）+
  // 「一键修复」入口（经确认弹窗执行）；修复结果（capabilityFix.note）就近展示。仅预检
  // failed 且任务未完成时出现；iCloud 容器注册与关联、App Groups 等无 API 项如实标注人工。
  function renderBetaCapFix(v, beta) {
    const cap = beta.capabilityCheck;
    if (!cap || cap.state !== 'failed') return '';
    const missing = cap.missing || [];
    if (!missing.length) return '';
    const fixable = missing.filter((m) => m.fixable);
    const rows = missing.map((m) => `<li><strong>${i_esc(m.label || m.capability)}</strong>${m.values?.length ? `（${i_esc(m.values.join('、'))}）` : ''} — ${m.fixable ? '<span class="st st-wait">可经 ASC API 自动启用</span>' : '<span class="st st-fail">需人工处理</span>'}</li>`).join('');
    const fixNote = beta.capabilityFix?.note ? `<p class="muted small" role="status">上次修复：${i_esc(beta.capabilityFix.note)}</p>` : '';
    return `<div class="bld-beta-fix">
      <p class="small">签名能力预检未通过：App ID 缺失下列能力</p>
      <ul class="bld-sf-items">${rows}</ul>
      <div class="dep-toolbar">
        ${fixable.length ? `<button type="button" class="btn small primary" data-beta-fixcap="${i_esc(v.id)}"${buildActions().betaPresentation(beta).pushing || buildActions().betaPresentation(beta).processing ? ' disabled' : ''}>一键修复（确认后经 ASC API 启用）</button>` : ''}
      </div>
      <p class="muted small">一键修复仅启用 ASC API 支持的能力且需确认执行；iCloud 容器注册与关联、App Groups 等无 API 项须人工处理（Xcode Signing &amp; Capabilities 或网页 Identifiers 勾选）。</p>
      ${fixNote}
    </div>`;
  }

  // 「一键修复」二次确认弹窗：修复动作修改开发者账号（为 App ID 启用能力），必须显式确认。
  function renderBetaFixConfirm(v) {
    const pf = pfOf(v);
    if (!pf?.betaFixConfirm) return '';
    const cap = pf.plan?.beta?.capabilityCheck;
    const fixable = (cap?.missing || []).filter((m) => m.fixable);
    const rows = fixable.map((m) => `<li><strong>${i_esc(m.label || m.capability)}</strong>（${i_esc(m.capability)}）</li>`).join('');
    return `
      <div class="rel-modal-wrap" id="bldBetaFixWrap" role="dialog" aria-label="一键修复确认">
        <div class="rel-modal">
          <h3>一键修复确认（${i_esc(v.id)}）</h3>
          <div class="rel-modal-body">
            <p>即将修改开发者账号：为该 App ID 启用上列 ASC API 可修复能力（仅白名单内）。iCloud 容器注册与关联、App Groups 等无 API 项仍需人工处理；不会静默执行任何其他账号变更。</p>
            ${rows ? `<ul>${rows}</ul>` : ''}
          </div>
          <footer class="modal-foot">
            <button type="button" class="btn" id="bldBetaFixCancel"${pf.betaBusy ? ' disabled' : ''}>取消</button>
            <button type="button" class="btn primary" id="bldBetaFixGo"${pf.betaBusy ? ' disabled' : ''}>${pf.betaBusy ? '修复中…' : '确认修复'}</button>
          </footer>
        </div>
      </div>`;
  }

  // REQ-20260930-004「重新上传新构建」二次确认弹窗：预览新构建号（以实际执行时自动生成为
  // 准、必不同于当前构建号）与影响说明（重新构建耗时数分钟、版本号保持版本计划值不变、
  // 旧构建在 ASC 后台保留、构建历史留痕）；确认后才发起重新上传。
  function renderBetaRebuildConfirm(v) {
    const pf = pfOf(v);
    if (!pf?.betaRebuildConfirm) return '';
    const beta = pf.plan?.beta || {};
    const cur = String(beta.build || '');
    const next = previewNextBuild(cur);
    const verVal = String(pf.plan?.versionNumber || beta.version || '');
    return `
      <div class="rel-modal-wrap" id="bldBetaRebuildWrap" role="dialog" aria-label="重新上传新构建确认">
        <div class="rel-modal">
          <h3>重新上传新构建确认（${i_esc(v.id)}）</h3>
          <div class="rel-modal-body">
            <p>将重新构建并生成新构建号（预览 ${i_esc(next)}，以实际执行时自动生成为准，必不同于当前 ${i_esc(cur || '—')}）；构建耗时数分钟，期间阶段进度将回退重走。</p>
            <p>版本号保持版本计划值不变（${i_esc(verVal || '—')}）；旧构建在 ASC 后台保留，构建历史会留痕。</p>
          </div>
          <footer class="modal-foot">
            <button type="button" class="btn" id="bldBetaRebuildCancel"${pf.betaBusy ? ' disabled' : ''}>取消</button>
            <button type="button" class="btn primary" id="bldBetaRebuildGo"${pf.betaBusy ? ' disabled' : ''}>${pf.betaBusy ? '提交中…' : '确认重新上传'}</button>
          </footer>
        </div>
      </div>`;
  }

  /* ----- REQ-20260929-004 内测 / 上架动作与轮询 ----- */

  // 推送（或失败后重试推送）本版构建到 TestFlight：异步执行，进度经 publish-plan 轮询展示。
  // REQ-20260930-003：只发 id——版本号服务端强制取版本计划值（界面只读展示），What's New
  // 由构建处理完成后自动取 CHANGELOG 同步（无需表单输入）。
  async function doBetaPush() {
    return buildActions().doBetaPush(...arguments);
  }

  // BUG-20260930-008：手动同步 / 重试 What's New 到 ASC 的前端动作随界面按钮删除；
  // /beta/info 服务端路由与 CHANGELOG 自动同步保留（不经界面触发不再有前端调用）。
  // BUG-20260930-009：同步失败恢复可见后，「重试同步」入口恢复（新动作 doBetaWnSync，标识与
  // 已删旧入口完全不同）——经 /beta/info 复用服务端 CHANGELOG 驱动同步（版本号服务端锁定
  // 版本计划），按 infoSync 终态如实反馈（synced / missing / failed），完成后刷新 publish-plan。
  async function doBetaWnSync() {
    return buildActions().doBetaWnSync(...arguments);
  }

  // 「内测完成」：二次确认后落账（服务端仅 testing 可完成；完成后按钮转完成态不可重复提交）。
  async function doBetaComplete() {
    return buildActions().doBetaComplete(...arguments);
  }

  async function submitBetaComplete() {
    return buildActions().submitBetaComplete(...arguments);
  }

  // REQ-20260930-004 重新上传新构建（testing / failed 双入口共用）：打开二次确认弹窗；确认后
  // 只发 id——版本号服务端强制取版本计划值、构建号自动生成（必异于当前），进度经轮询展示。
  function doBetaRebuild() {
    return buildActions().doBetaRebuild(...arguments);
  }

  async function submitBetaRebuild() {
    return buildActions().submitBetaRebuild(...arguments);
  }

  // REQ-20260930-002 签名能力一键修复：打开二次确认弹窗（防误触）；确认后提交
  //（confirm: true 由弹窗带出——服务端与流程函数双重校验，无确认不发生账号变更）。
  function doBetaFixCap() {
    return buildActions().doBetaFixCap(...arguments);
  }

  async function submitBetaFixCap() {
    return buildActions().submitBetaFixCap(...arguments);
  }

  // 自动配置上架（含「重试失败项」——服务端只执行未完成项）。
  async function doStorefrontRun() {
    return buildActions().doStorefrontRun(...arguments);
  }

  // 内测 / 上架轮询：推送中 / 等待处理 / 同步中 / 上架配置中每 5 秒静默刷新 publish-plan
  //（不置 loading，直达状态落定）；离开发布相关步 / 切版本即停，返回由 render 自愈重启。
  const BETA_POLL_MS = 5000;
  function stopBetaPoll() {
    return buildActions().stopBetaPoll(...arguments);
  }
  function betaPollActive(plan) {
    return buildActions().betaPollActive(...arguments);
  }
  function ensureBetaPoll() {
    return buildActions().ensureBetaPoll(...arguments);
  }
  async function betaPollTick() {
    return buildActions().betaPollTick(...arguments);
  }

  /* ---------- 分支浏览与同步 ---------- */

  // BUG-20260914-011：与远端同步 = 先 fetch 再推送除 main 外的本地分支（服务端 syncRemote
  // 逐分支收集结果）。fetch 失败整体报错（口径不变）；推送结果不静默：部分失败时错误 toast
  // 列明失败分支与首个原因（可重试），成功 toast 汇总两步；lastSync 供远端空态细分。
  async function doSync() {
    return buildActions().doSync(...arguments);
  }

  function openPushConfirm(branch) {
    return buildActions().openPushConfirm(...arguments);
  }

  async function doPush() {
    return buildActions().doPush(...arguments);
  }

  /* ---------- 搜索 / 快照 ---------- */

  function filteredVersions() {
    return buildActions().filteredVersions(...arguments);
  }

  function setQuery(q) {
    return buildActions().setQuery(...arguments);
  }

  function searchHits() {
    return buildActions().searchHits(...arguments);
  }

  function snapshot() {
    return buildActions().snapshot(...arguments);
  }

  function restoreView(snap) {
    return buildActions().restoreView(...arguments);
  }

  function applyPendingRestore() {
    return buildActions().applyPendingRestore(...arguments);
  }

  function setTab(i_t) {
    return buildActions().setTab(...arguments);
  }

  /* ---------- 渲染 ---------- */

  function statusChip(status) {
    return `<span class="st ${STATUS_CLS[status] || 'st-mute'}">${i_esc(STATUS_LABEL[status] || status)}</span>`;
  }

  // BUG-20260928-001：「已合并」标签显示口径后移——绿色「已合并」（st-ok）只在文档与翻译
  // 提交合入 main（v.docsMerge 落账，重放提交 / main 头证据在账）后显示；仅挑选合并完成
  //（status = merged 且 docsMerge 无落账）显示中间态「代码已合并 · 文档未合并」（st-wait），
  // 与发布门禁（docsMerge 落账前推送被拦）口径一致。列表卡片 / 详情标题 / 删除确认弹窗
  // 三处状态标签共用本纯函数；状态机与门禁不变（只收敛显示）。
  const MERGE_PARTIAL_LABEL = '代码已并入 · 文档与翻译未合并';
  const docsMergedOf = (...args) => buildActions().docsMergedOf(...args);
  function statusChipFor(v) {
    if (v?.release?.published) return publishedChip(v);
    if (buildActions().versionControls(v).partialMerge) {
      return `<span class="st st-wait">${i_esc(MERGE_PARTIAL_LABEL)}</span>`;
    }
    return statusChip(v && v.status);
  }

  // 卡片 meta 行「阶段」与状态标签同口径（BUG-20260928-001）：merged 且 docsMerge 无落账
  // 显示中间态文案（不再提前显示「正式发布」）；docsMerge 落账后维持既有「正式发布」。
  function stageOf(v) {
    return buildActions().stageOf(...arguments);
  }

  // BUG-20260928-005：锁定基准 = 发布确认（正式发布）——「关联条目与提交 / 合并入 main /
  // AI 完善」三类操作的锁定以「发布」按钮二次确认后一键发布链路启动为准
  //（/api/build/state 随版本附带 released，version.json release.confirmedAt 落盘）；
  // 仅推送（pushedAt）不锁定，merged（含已推送未确认）三类操作全部可用。
  const releasedOf = (...args) => buildActions().releasedOf(...args);

  // BUG-20260917-001：左侧版本卡片状态标签——该版本存在发布成功（succeeded）的运行时
  //（/api/build/state 附带的 release.published，任一成功运行即成立），以绿色「已发布」
  // 替换原合并状态标签（口径与发布运行状态标签一致，title 提示成功运行）；
  // 未发布成功（无运行 / 草稿 / 预检 / 进行中 / 失败 / 已取消）保持原四态标签与按钮规则不变，
  // 中间态不上卡片（在「发布」页签查看）。
  function publishedChip(v) {
    const tip = `发布成功：${v.release.runId || ''}${v.release.version ? `（v${v.release.version}）` : ''}`;
    return `<span class="st st-ok" title="${i_esc(tip)}">${i_esc(REL_STATUS_LABEL.succeeded)}</span>`;
  }
  function versionChip(v) {
    // BUG-20260928-001：回退标签走 statusChipFor——merged 且 docsMerge 无落账显示中间态，
    // 文档与翻译合入 main 后才显示绿色「已合并」。
    return statusChipFor(v);
  }

  // REQ-20261207-004 SPEC-03：版本页签默认只渲染前 3 个（创建倒序，filteredVersions 现行顺序），
  // 其余经页签行尾「更多」一次性展开（state.versExpanded，本次浏览会话内保持，刷新回默认截断）
  const VER_TAB_VISIBLE = 3;
  // REQ-20261207-004 SPEC-02：版本计划改顶部多页签——每个版本一个页签（名称 + 状态标签，
  // 悬停提示汇总原卡片元信息），点击切换选中；「＋ 新建版本」移到页签行右端工具区
  //（原 REQ-20261207-002 口径「版本列表不随搜索收窄」自然延续：页签行数据源始终为全量版本，
  // 不读搜索词，只按 SPEC-03 截断口径渲染）；零版本时容器仍在并显示既有空态文案（SPEC-07）。
  function renderVersionTabsBar() {
    const versions = filteredVersions();
    const tools = '<span class="bld-tabs-tools"><button type="button" class="btn primary" id="bldNewBtn">＋ 新建版本</button></span>';
    if (!versions.length) {
      return `<div class="bld-ver-tabs" role="tablist" aria-label="版本计划页签"><div class="rel-empty-mini muted">暂无版本计划：点右上「＋ 新建版本」从需求单 / Bug 单创建</div>${tools}</div>`;
    }
    const shown = state.versExpanded ? versions : versions.slice(0, VER_TAB_VISIBLE);
    const hidden = versions.length - shown.length;
    const tabsHtml = shown.map((v) => {
      const sel = v.id === state.selVerId;
      // 页签悬停提示汇总原卡片元信息：计划号 · 版本号 · 阶段 · N 个关联单 · 更新时间 · 发布于
      //（REQ-20260922-006：版本号优先 x.y.z 字段，存量计划回退编号派生；releasedAt 追加「发布于」）
      const verNo = v.version || (/^BLD-\d{8}-\d{3}$/.test(v.id) ? v.id.replace(/^BLD-/, '') : '');
      const tip = `${v.id}${verNo ? ` · 版本号 ${verNo}` : ''} · 阶段 ${stageOf(v)} · ${v.items.length} 个关联单 · 更新 ${i_fmtTime(v.updatedAt)}${v.releasedAt ? ` · 发布于 ${i_fmtTime(v.releasedAt)}` : ''}`;
      return `<button type="button" class="bld-ver-tab${sel ? ' active' : ''}" data-ver-id="${i_esc(v.id)}" role="tab" aria-selected="${sel}" title="${i_esc(tip)}"><span class="bld-ver-tab-name">${i_esc(v.name || v.id)}</span>${versionChip(v)}</button>`;
    }).join('');
    // SPEC-03：超过 3 个时页签行尾「更多」（title 提示未展示数量）；点击一次性展开、按钮消失
    const more = hidden > 0
      ? `<button type="button" class="btn small quiet" id="bldMoreVers" title="显示其余 ${hidden} 个版本计划">更多</button>`
      : '';
    // SPEC-05：页签行内不渲染删除键等操作入口（防误触；删除迁详情概况步操作行）
    return `<div class="bld-ver-tabs" role="tablist" aria-label="版本计划页签">${tabsHtml}${more}${tools}</div>`;
  }

  // REQ-20260927-002：来源徽标（颜色 + 文字双重区分，不只靠颜色）——自动·账本（收口账本
  // 核验命中）/ 自动·归属（主题末尾单号严格归属命中）/ 回退·宽口径（自动集为空时的兜底）。
  const SOURCE_BADGE = { ledger: '自动·账本', attribution: '自动·归属', fallback: '回退·宽口径' };

  // REQ-20260927-002：面板操作条计数——M = 已选条目整组自动关联提交数之和（回退提交计入；
  // 宽口径命中不计入）。
  function pickedCommitCount(p) {
    return buildActions().pickedCommitCount(...arguments);
  }

  function renderCandidateRows(p, panelKey) {
    return (p.candidates || []).map((it) => {
      const assoc = autoAssociationOf(it);
      const broad = broadHitsOf(it);
      const selectable = buildActions().selectableItem(it);
      const checked = p.picked.has(it.itemId) ? ' checked' : '';
      const dis = selectable ? '' : ' disabled';
      // REQ-20260927-002：勾选行内展开「关联提交（自动关联 N 个 · 旧→新 · 只读）」只读
      // 区块——逐项短 hash + 提交主题（含类型前缀）+ 来源徽标；无逐个提交的增删控件
      // （无下拉、无删除按钮；提交调整仍走版本详情条目行换选，REQ-20260915-003 口径）。
      const assocBlock = !checked || !assoc.length ? '' : `
        <div class="bld-assoc">
          <div class="bld-assoc-head">${i_esc(`关联提交（自动关联 ${assoc.length} 个 · 旧→新 · 只读）`)}</div>
          ${assoc.map((m) => `
          <div class="bld-assoc-row"><code>${i_esc(short(m.hash))}</code><span class="bld-assoc-subject" title="${i_esc(m.subject)}">${i_esc(m.subject || '（无主题）')}</span><span class="st bld-src bld-src-${i_esc(m.source)}">${i_esc(SOURCE_BADGE[m.source] || m.source)}</span></div>`).join('')}
        </div>`;
      // 宽口径命中折叠行：只读提示可点开展开查看 hash + 主题，不可勾选、不计入 M。
      const broadBlock = !broad.length ? '' : `
        <div class="bld-broad">
          <button type="button" class="btn small quiet bld-broad-toggle" data-broad-toggle="${panelKey}" data-item="${i_esc(it.itemId)}" aria-expanded="${p.broadOpen?.has(it.itemId) ? 'true' : 'false'}">${i_esc(`另有 ${broad.length} 个宽口径命中未关联`)}</button>
          ${p.broadOpen?.has(it.itemId) ? broad.map((m) => `
          <div class="bld-broad-row"><code>${i_esc(short(m.hash))}</code><span class="bld-broad-subject" title="${i_esc(m.subject)}">${i_esc(m.subject || '（无主题）')}</span></div>`).join('') : ''}
        </div>`;
      return `<div class="bld-cand${selectable ? '' : ' off'}">
        <label class="check">
          <input type="checkbox" data-pick="${panelKey}" data-item="${i_esc(it.itemId)}"${checked}${dis}>
          <span class="bld-cand-title" title="${i_esc(it.title || '')}">${i_esc(it.itemId)} ${i_esc(it.title || '')}</span>
          <!-- REQ-20261210-003：候选必为「待测试中已合入」（必有已合入的关联提交），旧的
            「暂无关联提交（仍可纳入版本）」提示随口径移除，不再出现。 -->
        </label>${assocBlock}${broadBlock}
      </div>`;
    }).join('');
  }

  // REQ-20261211-007 SC-4：创建版本计划面板的「特性开关」提示区（候选列表上方）。四态：
  // 加载（null）／正常（清单逐条展示原始需求编号与标题、对应需求条目编号、加入时间，每条
  // 默认不勾选的勾选框）／空（登记无开关不显示）／失败（红色 muted 文案「读取失败：<原因>」）。
  // 提示语写明可忽略、不阻断创建版本计划；「创建去掉开关需求」未勾选时禁用（SC-5）。
  // 加入时间按浏览器本地时区显示到日（i_fmtTime 惯例）；数据仅展示，翻译层不动编号与时间。
  function f_flagNoticeHtml(p) {
    if (!p.flags) {
      return `<div class="bld-flag-notice" data-flag-notice><span class="muted small">特性开关加载中…</span></div>`;
    }
    if (p.flags.error) {
      return `<div class="bld-flag-notice" data-flag-notice><p class="rel-form-err">特性开关清单读取失败：${i_esc(p.flags.error)}</p></div>`;
    }
    const list = p.flags.list || [];
    if (!list.length) return ''; // 空态：登记无开关或文件缺失时不显示提示区
    return `<div class="bld-flag-notice" data-flag-notice>
      <div class="bld-flag-head"><strong>特性开关</strong></div>
      <p class="muted small bld-flag-tip">以下需求的特性开关已加入 dev：确认哪些开关可以去掉，勾选后创建去掉开关的需求；不需要时可直接忽略，正常创建版本计划。</p>
      ${list.map((row) => `<label class="check bld-flag-row">
        <input type="checkbox" data-flag-check value="${i_esc(row.flagReq)}"${p.flagPicked.has(row.flagReq) ? ' checked' : ''}>
        <span class="bld-flag-title" title="${i_esc(`${row.sourceReq} ${row.sourceTitle || ''}（对应需求条目 ${row.flagReq}）`)}">${i_esc(row.sourceReq)} ${i_esc(row.sourceTitle || '')}<span>（对应需求条目 ${i_esc(row.flagReq)} · 加入 ${i_esc((i_fmtTime(row.addedAt) || '—').slice(0, 10))}）</span></span>
      </label>`).join('')}
      <div class="bld-flag-foot"><button type="button" class="btn" data-flag-remove${p.flagBusy || p.flagPicked.size === 0 ? ' disabled' : ''}>${p.flagBusy ? '创建中…' : '创建去掉开关需求'}</button></div>
    </div>`;
  }

  function renderPanel(p, title, scope, footId, footLabel) {
    if (!p) return '';
    return `
      <div class="rel-panel-mask" id="bldPanelMask"></div>
      <aside class="rel-panel" role="dialog" aria-label="${i_esc(title)}">
        <header class="rel-panel-head">
          <div class="rel-panel-title"><h3>${i_esc(title)}</h3><p class="side-panel-scope">${i_esc(scope)}</p></div>
          <button type="button" class="icon-btn" id="bldPanelClose" aria-label="关闭面板">✕</button>
        </header>
        <div class="rel-panel-body">
          ${p.loadError ? `<p class="rel-form-err" role="alert">${i_esc(p.loadError)} <button type="button" class="btn small" id="bldPanelRetry">重试</button></p>` : ''}
          ${p === state.createPanel ? f_flagNoticeHtml(p) : ''}
          <!-- BUG-20260922-006：版本名称 / 版本号输入框上移至面板 body 顶部（候选清单之前），
            done 条目多时不再被长清单挤到折叠线下；候选加载中也可先行填写（版本号已预填建议值）。 -->
          ${p === state.createPanel ? `<label class="field">版本名称（留空自动命名「版本 YYYYMMDD-HHMM」）
            <input id="bldNewName" value="${i_esc(p.name)}" placeholder="v1.0 / 2026-09 冲刺"></label>` : ''}
          ${p === state.createPanel ? `<label class="field">版本号（x.y.z 语义化格式，留空自动分配）
            <input id="bldNewVersion" value="${i_esc(p.version)}" placeholder="0.1.0（自动递增，可修改）"></label>` : ''}
          ${!p.candidates ? '<p class="muted">正在读取条目…</p>'
            : p.candidates.length === 0 ? `<p class="muted bld-cand-empty">${p.totalCandidates
              // REQ-20261210-003：区分「无待测试中已合入条目」与「候选条目均已被版本占用」两种空态，
              // 各自给出指引（BUG-20260914-004 的占用区分沿用；候选口径自 done 改为待测试中已合入）
              ? '待测试中已合入的条目均已纳入版本计划：可从「计划中 / 失败」版本移出条目，或删除版本后重新纳入'
              // BUG-20260914-008：口径已在头部副标题（side-panel-scope），空态正文精简不再复述，避免同面板口径出现两次
              : '暂无待测试中已合入的条目：条目上报待测试且代码合回 dev 后进入候选'}</p>`
            : `
          <div class="bld-pick-bar">
            <button type="button" class="btn small" id="bldPickAll">全选</button>
            <button type="button" class="btn small" id="bldPickNone">全不选</button>
            <!-- REQ-20260927-002：计数带整组自动关联提交数（M 为已选条目自动关联提交数之和，
              回退提交计入），空提交条目只计入项数 -->
            <span class="muted small">${i_esc(`已选 ${p.picked.size} 项 · ${pickedCommitCount(p)} 个提交`)}</span>
          </div>
          ${renderCandidateRows(p, p === state.createPanel ? 'createPanel' : 'addPanel')}`}
          <!-- REQ-20261210-003：提交错误提示移出候选行分支——候选为空时「创建版本计划」仍可点
            （空选择拦截需给明确提示），错误区不再依赖候选行存在才渲染。 -->
          ${p.error ? `<p class="rel-form-err" role="alert">${i_esc(p.error)}</p>` : ''}
        </div>
        <footer class="rel-panel-foot">
          <button type="button" class="btn primary" id="${footId}" ${p.busy || !p.candidates ? 'disabled' : ''}>${i_esc(footLabel)}</button>
        </footer>
      </aside>`;
  }

  /* ---------- REQ-20260926-002 五步流程渲染（plan / merge / docs / docmerge / release） ---------- */

  // REQ-20260926-002 五步重定义：选择条目与提交 → 挑选合并 → 文档与翻译 → 文档合并 → 发布。
  // 「关联条目与提交」并入第一步（link 键移除，快照恢复归一 link → plan）；最后一步「发布」
  //（REQ-20260929-002：收敛为「检查 → 二次确认 → 更新版本计划状态」，原推送远端 / 官网
  // 资料更新两动作区已删除）。
  // REQ-20260929-004 六步形态：上架目标为 App Store 时「内测」插在「文档合并」之后（步骤键
  // 列表优先取服务端 plan.steps，未加载回退五步——renderStepNav / setStep / snapshot 同口径）。
  const STEP_LABEL = { plan: '选择条目与提交', merge: '挑选合并', docs: '文档与翻译', docmerge: '文档合并', beta: '内测', release: '发布' };
  const DEFAULT_STEP_KEYS = ['plan', 'merge', 'docs', 'docmerge', 'release'];
  const STEP_KEYS_ALL = ['plan', 'merge', 'docs', 'docmerge', 'beta', 'release'];
  // 旧快照步骤键归一（link 步并入第一步）
  const LEGACY_STEP_KEY = { link: 'plan' };
  // REQ-20260921-008 文档流水线状态（与 publish-flow.DOCS_FLOW_LABEL 同口径的唯一前端事实源）：
  // REQ-20260921-012 扩展七态——默认语言四态 + 剩余语言 未翻译 / 正在翻译 / 已翻译待审核
  //（reviewed 共用）；chip 三重区分（图标 + 颜色 + 文字，不只靠颜色）。
  const DOCS_FLOW_LABEL = {
    unsummarized: '未总结', summarizing: '正在总结', summarized: '已总结待审核',
    untranslated: '未翻译', translating: '正在翻译', translated: '已翻译待审核', reviewed: '已审核',
    // REQ-20260922-002 单文件类（LICENSE）三态：不经 AI，人工编写 → 待审核 → 已审核
    unwritten: '未编写', pending: '待审核',
  };
  const DOCS_FLOW_CLS = {
    unsummarized: 'st-mute', summarizing: 'st-run', summarized: 'st-wait',
    untranslated: 'st-mute', translating: 'st-run', translated: 'st-wait', reviewed: 'st-ok',
    unwritten: 'st-mute', pending: 'st-wait',
  };
  const DOCS_FLOW_ICON = {
    unsummarized: '○', summarizing: '◐', summarized: '●',
    untranslated: '○', translating: '◐', translated: '●', reviewed: '✔',
    unwritten: '○', pending: '●',
  };
  // REQ-20260921-010 文档清单按语言集动态展开（与 publish-flow 同口径）：
  // 四类 × 语言集语言数，第一个语言（默认语言）不带后缀，其余 <KEY>_<lang>.md；
  // REQ-20260922-002 追加单文件类 LICENSE（A1 口径：恒 LICENSE.md、不随语言集展开、
  // lang=null / single=true，归默认语言组展示并标「不分语言」）。
  const DOC_KEYS = ['README', 'CHANGELOG', 'FEATURES', 'AGENTS'];
  const DOC_SINGLE_KEYS = ['LICENSE'];
  const DEFAULT_DOC_LANGS = ['cn', 'en'];
  // REQ-20260922-003 自定义文档；BUG-20260922-002 起随语言集自动展开（默认语言 KEY.md +
  // 其余 KEY_<lang>.md，与服务端 publish-flow 同口径）；命名与上限与服务端
  // publish-flow.normalizeCustomDocName 同口径（validateCustomDocName 客户端镜像）。
  const CUSTOM_DOC_KEY_MAX = 40;
  const CUSTOM_DOC_MAX = 20;
  // 常见语言显示名（未命中原样显示缩写）；显示名随文件名 data-i18n-skip 豁免（标识不是文案）。
  const LANG_NAMES = { cn: '中文', zh: '中文', en: 'English', fr: 'Français', jp: '日本語', ja: '日本語',
    de: 'Deutsch', es: 'Español', ko: '한국어', ru: 'Русский', it: 'Italiano', pt: 'Português' };
  function langNameOf(l) { return LANG_NAMES[String(l || '').toLowerCase()] || l || ''; }
  // 语言集 → 文档清单（plan.langs 缺省回退 cn,en）：4 类 × N + 单文件类（末尾追加）
  // + 自定义文档（REQ-20260922-003：plan.customDocs 回显；BUG-20260922-002 起逐 KEY 随语言集
  // 展开——默认语言 KEY.md + 其余 KEY_<lang>.md，末尾追加；与服务端 publishDocFiles 镜像）
  function docFilesOf(langs, customDocs) {
    return buildActions().docFilesOf(...arguments);
  }
  // BUG-20260922-002：自定义文档按语言展开后，移除按钮携带的是行文件名（KEY[_lang].md）——
  // 反推该文件所属的整份自定义 KEY（非自定义文件返回 null），移除按整份 KEY 生效。
  function customDocKeyOfFile(plan, file) {
    return buildActions().customDocKeyOfFile(...arguments);
  }
  // REQ-20260922-003 自定义文档命名客户端镜像校验（与服务端 normalizeCustomDocName 同口径）：
  // 先行拦截不发请求（非法值不应用、界面保持上次有效状态）；服务端仍为权威校验。
  // BUG-20260922-002：langs 参与展开重名比对（MIGRATION_EN 与 MIGRATION 的 MIGRATION_en.md
  // 重名即拦截——添加一次即自动展开，手工逐语种 workaround 不再可行）。
  function validateCustomDocName(raw, existing, langs) {
    return buildActions().validateCustomDocName(...arguments);
  }
  // 语言集客户端校验镜像（与服务端 normalizeDocLangs 同口径）：空值 / 空项 / 非 2–3 字母 /
  // 重复项拦截，不应用非法值、界面保持上次有效状态。
  function validateLangSetInput(raw) {
    return buildActions().validateLangSetInput(...arguments);
  }

  function renderStepNav(v) {
    const pf = pfOf(v);
    // REQ-20260929-004：步骤键优先取服务端装配（上架目标 App Store 时为六步含「内测」），
    // 未加载（无 plan）回退五步；锁定页签置灰并带悬浮原因（title）。
    const serverKeys = (pf?.plan?.steps || []).map((s) => s.key).filter((k) => STEP_KEYS_ALL.includes(k));
    const keys = serverKeys.length ? serverKeys : DEFAULT_STEP_KEYS;
    return `
        <nav class="bld-detail-tabs" role="tablist" aria-label="发布流程步骤">
          ${keys.map((k) => {
            const gate = (pf?.plan?.steps || []).find((s) => s.key === k) || null;
            // 步骤只改变浏览位置；执行门禁由各步动作保留，避免文档加载后导航突然失效。
            const locked = !!gate?.locked;
            return `<button type="button" class="rel-tab${state.step === k ? ' active' : ''}" data-step="${k}" role="tab" aria-selected="${state.step === k}"${locked ? ` title="${i_esc(gate.reason || '前置条件未满足')}"` : ''}>${STEP_LABEL[k]}</button>`;
          }).join('')}
        </nav>`;
  }

  // REQ-20260921-012 文档编写步两阶段视图（BUG-20260926-002：整体审查阶段去除）：阶段条
  //（① 默认语言先行 → ② AI 翻译与审查，纯展示）+ 一行操作条（BUG-20260926-001：语言集 +
  // 刷新 / 审查 + 五步 ① AI 总结 / ② 二次编辑 / ③ AI 校对 / ④ AI 翻译 / ⑤ 提交 同一水平行）
  // + 按语言页签的文件七态列表（BUG-20260921-013：每语言一个页签，替代平铺单列分组标题行）
  // + 门禁条（编辑收敛进审查对话框）。在 REQ-20260921-008 三段布局与 REQ-20260921-010
  // 语言集动态清单（4 类 × N）之上落位。
  // - 刷新 / 审查按钮恒可用（数据加载失败给错误反馈而非隐藏按钮）；
  // - AI 翻译在默认语言 4/4 已审核前禁用（aria-disabled + title 列默认语言缺口，模式同
  //   BUG-20260920-006）；提交回归「全部已审核」门禁（BUG-20260926-002，不叠加完结条件）；
  // - 文件名是标识不是文案：一律 data-i18n-skip（BUG-20260921-004 口径，防反向词典误译）。
  function renderDocsPane(v) {
    const pf = pfOf(v);
    if (!pf) return '<div class="bld-docs-pane"><p class="muted" role="status">正在加载发布流程数据…</p></div>';
    // 语言集（加载 / 失败态按缺省口径展示输入框；值 = 输入中草稿优先，回显上次有效语言集）。
    // BUG-20260921-017：删标题 / 副标题后与六按钮同一水平行（行首）；可见辅助说明随删除
    // 收纳进输入框既有 title 悬浮提示（内容已全量覆盖），选择器 / 禁用口径 / 反馈均不变。
    const langs = pf?.plan?.langs || DEFAULT_DOC_LANGS;
    const langsValue = pf.langsInput != null ? pf.langsInput : langs.join(',');
    const langsField = `
            <div class="bld-docs-langset">
              <label class="field-inline" for="bldDocLangs">语言集</label>
              <input id="bldDocLangs" data-pf-langs type="text" value="${i_esc(langsValue)}" autocomplete="off" spellcheck="false"${pf.langsBusy ? ' disabled' : ''}${pf.phase === 'ready' ? '' : ' disabled'} title="逗号分隔的语言缩写（2–3 个字母，国际规范）；第一个语言为默认语言（文件不带后缀），其余语言文件为 KEY_lang.md；回车或失焦应用">
              ${pf.langsBusy ? '<span class="muted small" role="status">保存中…</span>' : ''}
              ${pf.langsErr ? `<p class="rel-form-err small bld-docs-langset-err" role="alert">${i_esc(pf.langsErr)}</p>` : ''}
            </div>`;
    // 辅助动作恒渲染（加载 / 失败态不隐藏按钮；失败给错误横幅与重试）。BUG-20260926-001
    // 单行操作条收敛、「整体审查」独立按钮移除；BUG-20260926-002 完结对核对话框随之去除，
    // 本行保留辅助动作 刷新 / 审查。
    const actionsHtml = `
          <div class="bld-docs-actions">
            <button type="button" class="btn small" data-pf-refresh${pf.refreshing ? ' disabled' : ''} title="重新从磁盘读取全部文件内容与状态（外部 IDE 修改后取回最新内容，并做基准变更检测）">${pf.refreshing ? '正在读取…' : '刷新'}</button>
            <button type="button" class="btn small" data-pf-review title="打开审查对话框：按文档类型页签（四类 + LICENSE + 自定义）、全语言栏同步滚动对比，逐文件通过审核（只读核对，编辑走「② 二次编辑」）">审查</button>
          </div>`;
    // BUG-20260926-001 五步操作并入顶部单行（主流程顺序入口；状态就地呈现，加载 / 失败态
    // 恒渲染——数据钩子与辅助动作口径一致；「五步：」标签保留）：① AI 总结（复制提示词不
    // 代表编写完成，进度经回执回显）② 二次编辑（默认语言单语言弹窗）③ AI 校对（右侧建议栏
    // 逐条处理）④ AI 翻译（处理完建议并保存的最新默认语言为基准）⑤ 提交（集中展示清单与
    // 缺口）。proofStepText 用可选链计算（plan 未就绪时回落静态文案，不触碰新助手函数——
    // 旧提取口径兼容）。
    const proofRun = pf?.plan?.docsCheck || null;
    const proofStepText = proofRun && proofRun.phase === 'running'
      ? `③ 校对中 ${(proofRun.counts?.pass || 0) + (proofRun.counts?.fail || 0)}/${proofRun.counts?.total || 0}`
      : '③ AI 校对';
    const stepsBarHtml = `
          <nav class="bld-docs-steps" role="group" aria-label="文档编写五步操作">
            <span class="muted small">五步：</span>
            <button type="button" class="btn small" data-pf-summary${pf.busy ? ' disabled' : ''} title="① 复制 AI 总结提示词：依据本版关联需求与实际变更编写默认语言初稿（任务完成后逐文件回显；复制提示词本身不代表编写完成）">${pf?.plan?.summary?.phase === 'running' ? `① 总结中 ${(pf.plan.summary.counts?.summarized || 0)}/${pf.plan.summary.counts?.total || 0}` : pf.busyOp === 'summary-start' ? '① 启动中…' : '① AI 总结'}</button>
            <button type="button" class="btn small" data-pf-edit${pf.phase === 'ready' ? '' : ' disabled'} title="② 打开默认语言文档编辑弹窗：文件切换 / 刷新 / 编辑 / 预览 / 保存（只显示默认语言，不含其他语种对照列；其余语言由 ④ AI 翻译产出）">② 二次编辑</button>
            <button type="button" class="btn small" data-pf-proofstep${pf.proofBusy ? ' disabled' : ''} title="③ 复制 AI 校对提示词：核查默认语言文档的超链接有效性、错别字、语法与行文规范；无法验证的链接标待确认；结果逐文件显示在右侧建议栏，逐条接受或拒绝">${proofStepText}</button>
            ${translateBtnHtml(pf)}
            ${commitBtnHtml(pf)}
          </nav>`;
    // BUG-20260921-017：删「文档编写 · 三阶段」标题与副标题教学式文案（信息由页签 / 阶段条 /
    // 门禁条 / 按钮 title 缺口提示承载）；BUG-20260926-001：语言集簇、辅助动作与五步按钮
    // 合并同一水平行（一行操作条），窄屏 flex-wrap 换行，不再保留单独的五步操作行。
    const subBar = `
        <div class="bld-docs-sub">
${langsField}
          ${actionsHtml}
          ${stepsBarHtml}
        </div>`;
    if (pf.phase === 'loading') return `<div class="bld-docs-pane">${subBar}<p class="muted" role="status">正在加载发布流程数据…</p></div>`;
    if (pf.phase === 'error' || !pf.plan) {
      return `<div class="bld-docs-pane">${subBar}
        <p class="rel-form-err" role="alert">发布流程数据读取失败：${i_esc(pf.error || '未知原因')}</p>
        <p><button type="button" class="btn small" data-pf-retry>重试</button></p></div>`;
    }
    const p = pf.plan;
    const docs = p.docs || { files: [], overall: 'none', reasons: [] };
    const flowEval = normalizeFlowEval(p);
    // 阶段条：两阶段推进（各阶段解锁条件与缺口一目了然）
    const stagesHtml = docsStageBar(flowEval);
    // 文件列表（4 类 × 语言集语言数，按语言成组；AI 总结 / AI 翻译运行中附带当前文件标注；
    // 图标独立元素保证状态文字整节点可翻译）
    const sum = p.summary || null;
    const tr = p.translate || null;
    const flowChip = (state, extra = '') => `<span class="st ${DOCS_FLOW_CLS[state] || 'st-mute'}" title="${i_esc(DOCS_FLOW_LABEL[state] || state)}"><i class="st-ico" aria-hidden="true">${DOCS_FLOW_ICON[state] || ''}</i>${i_esc(DOCS_FLOW_LABEL[state] || state)}${extra}</span>`;
    const rowOf = (f) => {
      const sumProgress = sum && sum.phase === 'running' && sum.currentFile === f.file
        ? `<span class="muted small"> · AI 总结 ${sum.counts.summarized + 1}/${sum.counts.total}</span>`
        : '';
      const trProgress = tr && tr.phase === 'running' && tr.currentFile === f.file
        ? `<span class="muted small"> · AI 翻译 ${tr.counts.translated + 1}/${tr.counts.total}</span>`
        : '';
      // REQ-20260922-002：单文件类（LICENSE，A1 不随语言集）行尾标「不分语言」——独立可翻译
      // 元素（文件名本身仍 data-i18n-skip 豁免），深浅色下弱化呈现不与状态 chip 抢焦点。
      const singleTag = f.single && !f.custom ? '<span class="bld-doc-single-tag">不分语言</span>' : '';
      // REQ-20260922-003：自定义文档行尾标「自定义」；BUG-20260922-002 起每个语言页签各一行
      //（默认语言 KEY.md + 其余 KEY_<lang>.md），任一行的「移除」均整份生效（全部语种 +
      // 磁盘文件；AI 总结运行中禁用）。
      const customTag = f.custom ? '<span class="bld-doc-custom-tag">自定义</span>' : '';
      const sumRunning = !!(sum && sum.phase === 'running');
      const rmBtn = f.custom
        ? `<button type="button" class="bld-doc-rm" data-doc-rm="${i_esc(f.file)}"${pf.docBusy || sumRunning ? ' disabled title="AI 总结运行中，暂不可移除"' : ' title="移除整份自定义文档（全部语言文件行与磁盘文件一并删除）"'}>移除</button>`
        : '';
      return `
          <li class="bld-doc-row">
            <span class="bld-doc-fname" data-i18n-skip>${i_esc(f.file)}</span>${singleTag}${customTag}
            <span class="bld-doc-row-st">${flowChip(f.state)}${sumProgress}${trProgress}${rmBtn}</span>
          </li>`;
    };
    // BUG-20260921-013 文件区域语言页签：每语言一个页签（默认语言恒为第一个，标「默认」+
    // 该语言审核计数角标 x/4），激活语言记忆于 pf.docLang（不在语言集时渲染端回落默认语言，
    // 切换版本随 pf 重建自然回落）；非激活面板 hidden——全部语言面板均渲染，文件行七态 chip
    // 与 AI 进度标注对所有语言保留在 DOM，切页签即时可见；表头汇总 / 阶段条 / 门禁条恒为
    // 语言集全局，不受页签切换影响。
    const activeDocLang = langs.includes(pf.docLang) ? pf.docLang : langs[0];
    // AI 总结 / AI 翻译运行中的当前文件所在语言若非激活页签：页签尾部 ◐ 运行角标提示
    //（不自动切换页签，避免打断浏览；激活页签内行内进度标注已可见，不加冗余角标）
    const langOfFile = (file) => (flowEval.files.find((f) => f.file === file) || {}).lang || null;
    const sumBadgeLang = sum && sum.phase === 'running' ? langOfFile(sum.currentFile) : null;
    const trBadgeLang = tr && tr.phase === 'running' ? langOfFile(tr.currentFile) : null;
    const runBadgeOf = (l) => {
      if (activeDocLang === l) return '';
      if (sumBadgeLang === l) return '<span class="st st-run" title="AI 总结进行中：当前文件在该语言页签"><i class="st-ico" aria-hidden="true">◐</i></span>';
      if (trBadgeLang === l) return '<span class="st st-run" title="AI 翻译进行中：当前文件在该语言页签"><i class="st-ico" aria-hidden="true">◐</i></span>';
      return '';
    };
    const filesOfLang = (l, i) => buildActions().languageFiles(flowEval, l, i).files;
    const langTabsHtml = langs.map((l, i) => {
      const files = filesOfLang(l, i);
      const reviewed = buildActions().languageFiles(flowEval, l, i).reviewed;
      return `<button type="button" class="rel-tab${activeDocLang === l ? ' active' : ''}" data-doc-lang="${i_esc(l)}" role="tab" aria-selected="${activeDocLang === l}" id="bldDocTab_${i_esc(l)}" aria-controls="bldDocPanel_${i_esc(l)}"><span data-i18n-skip>${i_esc(l)} · ${i_esc(langNameOf(l))}</span>${i === 0 ? '<span>（默认）</span>' : ''}<span class="bld-doc-tab-count${files.length && reviewed === files.length ? ' ok' : ''}">${reviewed}/${files.length}</span>${runBadgeOf(l)}</button>`;
    }).join('');
    const langPanelsHtml = langs.map((l, i) => `<ul class="bld-docs-list" role="tabpanel" id="bldDocPanel_${i_esc(l)}" aria-labelledby="bldDocTab_${i_esc(l)}"${activeDocLang === l ? '' : ' hidden'}>${filesOfLang(l, i).map(rowOf).join('')}</ul>`).join('');
    // 门禁条：已提交终态 > 全部可提交 > 缺口明细（默认语言 / 剩余语言分组计数；
    // BUG-20260926-002：完结缺口口径随完结阶段去除，全审即可提交）
    const total = flowEval.files.length;
    const defTotal = flowEval.defaultFiles.length;
    const restTotal = flowEval.restFiles.length;
    const committed = docs.overall === 'committed' && docs.commitHash;
    // BUG-20261208-001：缺口清单逐项独立 <span>——原为整串拼进一句动态模板的插值槽，
    // 槽内再拼接无法整词命中，英文界面「文件名（状态）」状态词残留中文。拆项后每项一个
    // 文本节点（文件名在模板槽位保持原文、状态词落在模板字面量里随整词命中翻译，
    // 词条「◇（状态）」见 i18n.js）；「、」/「。」分隔与句尾标点随项尾落位，
    // scopeStale 后缀独立节点（含句尾句号）。zh 模式拼接结果与拆分前逐字一致。
    const missingHtml = flowEval.missing.map((m, i) => {
      const last = i === flowEval.missing.length - 1;
      const tail = last ? (flowEval.scopeStale ? '' : '。') : '、';
      return `<span class="bld-docs-gate-item">${i_esc(m.file)}（${i_esc(DOCS_FLOW_LABEL[m.state] || m.state)}）${tail}</span>`;
    }).join('');
    const gateBar = committed
      ? `<div class="bld-docs-gate ok" role="note">已提交到本地 dev 分支（hash ${i_esc(short(docs.commitHash))}，仅语言集内文档 pathspec）：满足「合并入 main」前置。</div>`
      : flowEval.canCommit
        ? `<div class="bld-docs-gate ok" role="note">提交门禁：${total}/${total} 已审核 —— 可提交到本地 dev 分支。</div>`
        : `<div class="bld-docs-gate" role="note"><span>提交门禁：默认语言 ${flowEval.defaultReviewedCount}/${defTotal} · 剩余语言 ${flowEval.restReviewedCount}/${restTotal} 已审核 —— 提交禁用，尚缺：</span>${missingHtml}${flowEval.scopeStale ? '<span>；发布范围已变化，审核已失效需重新审查。</span>' : ''}</div>`;
    // 基准变更提示（mtime 对比命中：默认语言文档更新，受影响翻译文档已回退未翻译）
    const baselineNote = (flowEval.baselineShift || []).length
      ? `<p class="rel-form-err" role="alert">默认语言文档已更新：${flowEval.baselineShift.length} 个翻译文档需重新 AI 翻译（基准变更，相关审核已回退）：<code data-i18n-skip>${i_esc(flowEval.baselineShift.join('、'))}</code></p>`
      : '';
    // BUG-20260925-004 后台静默同步失败轻量横幅：保留现有内容（不进整页 error 态），
    // 仅提示 + 重试入口；成功同步 / 常规刷新后随 syncErr 清空消失。
    const syncErrNote = pf.syncErr
      ? `<div class="bld-docs-sync-err" role="alert"><span>后台同步失败：${i_esc(pf.syncErr)}——当前内容保持不变，可重试或点「刷新」全量更新</span><button type="button" class="btn small" data-pf-sync-retry>重试同步</button></div>`
      : '';
    // AI 总结提示词预览（点击「AI 总结」后展示；已复制口径。REQ-20260921-007 默认折叠：
    // 摘要行已说明已复制与回执口径，需要查看全文再展开，避免长提示词常驻占据大块空间）
    const promptBox = pf.prompt
      ? `<details class="bld-docs-prompt-box">
          <summary>AI 总结提示词（已复制到剪贴板，交给 AI Agent 执行；进度经 atb summary 逐文件回执，本页自动刷新）</summary>
          <textarea class="bld-docs-prompt" rows="7" readonly>${i_esc(pf.prompt.text || '')}</textarea>
          <p><button type="button" class="btn small" data-pf-copy-prompt>复制提示词</button></p>
        </details>`
      : '';
    // AI 翻译提示词预览（点击「AI 翻译」后展示；已复制口径，与 AI 总结同型、默认折叠）
    const tPromptBox = pf.translatePrompt
      ? `<details class="bld-docs-prompt-box">
          <summary>AI 翻译提示词（已复制到剪贴板，交给 AI Agent 执行；进度经 atb translate 逐文件回执，本页自动刷新）</summary>
          <textarea class="bld-docs-prompt" rows="7" readonly>${i_esc(pf.translatePrompt.text || '')}</textarea>
          <p><button type="button" class="btn small" data-pf-copy-tprompt>复制提示词</button></p>
        </details>`
      : '';
    const sumInfo = sum
      ? (sum.phase === 'running'
          ? `<p class="small" role="status">AI 总结进行中：${sum.counts.summarized}/${sum.counts.total}${sum.currentFile ? ` · 当前：<code>${i_esc(sum.currentFile)}</code>（正在总结）` : ''} · 独立锁 summary（与 AI 翻译 / AI 分析 / AI 开发互不占用）</p>`
          : sum.phase === 'failed'
            ? `<p class="rel-form-err" role="alert">AI 总结中断：${i_esc(sum.reason || '未知原因')}（文件状态不悬挂「正在总结」，可再次点击「AI 总结」续跑）</p>`
            : `<p class="small" role="status">AI 总结已完成：待总结文件均进入「已总结待审核」，等待人工审查。</p>`)
      : '';
    const trInfo = tr
      ? (tr.phase === 'running'
          ? `<p class="small" role="status">AI 翻译进行中：${tr.counts.translated}/${tr.counts.total}${tr.currentFile ? ` · 当前：<code>${i_esc(tr.currentFile)}</code>（正在翻译）` : ''} · 独立锁 translate（与 AI 总结 / AI 分析 / AI 开发互不占用）</p>`
          : tr.phase === 'failed'
            ? `<p class="rel-form-err" role="alert">AI 翻译中断：${i_esc(tr.reason || '未知原因')}——文件状态不悬挂「正在翻译」，可再次点击「AI 翻译」续跑（已翻译完成的文件保留待审核状态）。</p>`
            : `<p class="small" role="status">AI 翻译已完成：待翻译文件均进入「已翻译待审核」，等待人工审查。</p>`)
      : '';
    // REQ-20260922-003 内联添加行（文件区顶部展开：输入 + 添加 / 取消 + 行内错误；草稿
    // 重渲染不丢字；「添加中…」期间按钮禁用）。文件区表头行右侧新增「＋ 添加文档」入口。
    const addRowHtml = pf.addDoc?.open
      ? `
          <div class="bld-docs-addrow">
            <input id="bldDocAdd" data-doc-add-input type="text" value="${i_esc(pf.addDoc.input ?? '')}" placeholder="文件名，如 MIGRATION.md" autocomplete="off" spellcheck="false"${pf.addDoc.busy ? ' disabled' : ''} title="自定义发布文档文件名：字母开头，字母 / 数字 / 连字符 / 下划线，.md 后缀可省略（自动补全）；添加一次即随语言集自动展开全部语言文件（其余语言由「AI 翻译」产出，无需逐语种添加）；回车或点击「添加」应用">
            <button type="button" class="btn small primary" data-doc-add-confirm${pf.addDoc.busy ? ' disabled' : ''}>${pf.addDoc.busy ? '添加中…' : '添加'}</button>
            <button type="button" class="btn small" data-doc-add-cancel${pf.addDoc.busy ? ' disabled' : ''}>取消</button>
            ${pf.addDoc.err ? `<p class="rel-form-err small bld-docs-addrow-err" role="alert">${i_esc(pf.addDoc.err)}</p>` : ''}
          </div>`
      : '';
    // REQ-20260924-006 AI 校对建议侧栏（③ 步结果区，文件列表右侧；窄屏纵向堆叠）：文件下拉
    //（默认语言非单文件清单，选中文件记忆于 pf.chkFile）+ 待处理计数 + 逐条建议卡片。
    // 空态明确（尚未校对 / 未发现问题）；running / failed 有进度与重试。建议解析只发生在
    // docsCheck 存在的分支（旧测试 vm 提取口径不带新助手函数，夹具无 docsCheck 不经过）。
    const chkRun = p.docsCheck || null;
    const chkDefaults = buildActions().proofreadFiles(flowEval);
    const chkFiles = (chkRun && Object.keys(chkRun.files || {}).length ? Object.keys(chkRun.files) : chkDefaults.map((f) => f.file));
    const chkSel = (pf.chkFile && chkFiles.includes(pf.chkFile) ? pf.chkFile : null)
      || (chkRun ? (chkFiles.find((f) => (chkRun.issues || {})[f]) || chkFiles[0]) : chkFiles[0])
      || null;
    const chkPending = chkRun && chkRun.phase === 'done' ? chkPendingCount(p, pf.chkDecisions) : 0;
    // BUG-20260925-002：新 run 旧决断失效的可感知说明（服务端 supersededDecided = 上一轮
    // 已决断数）——不让用户误以为刚处理过的建议凭空回到待处理。
    const chkSupersededNote = chkRun && chkRun.supersededDecided > 0
      ? `<p class="muted small" role="note">上一轮校对已处理 ${chkRun.supersededDecided} 条：决断随新一轮校对失效，本轮结论需逐条重新接受或拒绝。</p>`
      : '';
    const chkStateChip = (state) => {
      const cls = state === 'accepted' ? 'st-ok' : state === 'stale' ? 'st-wait' : state === 'rejected' ? 'st-mute' : state === '待确认' ? 'st-wait' : 'st-run';
      const label = state === 'accepted' ? '已接受' : state === 'rejected' ? '已拒绝' : state === 'stale' ? '过期' : state === '待确认' ? '待确认' : '待处理';
      return `<span class="st ${cls}" title="${i_esc(label)}"><i class="st-ico" aria-hidden="true">${state === 'accepted' ? '✔' : state === 'stale' || state === '待确认' ? '●' : '◐'}</i>${i_esc(label)}</span>`;
    };
    const chkBodyHtml = chkSupersededNote + (() => {
      if (!chkRun) return '<p class="muted small" role="status">尚未校对：点击「③ AI 校对」复制提示词并交给 AI Agent 核查，结果自动回显到本栏（链接 / 错别字 / 语法 / 行文规范）。</p>';
      const c = chkRun.counts || {};
      if (chkRun.phase === 'running') {
        return `<p class="small" role="status">校对进行中：${(c.pass || 0) + (c.fail || 0)}/${c.total || 0}${chkRun.currentFile ? ` · 当前：<code data-i18n-skip>${i_esc(chkRun.currentFile)}</code>（正在核查）` : ''}——本栏随回执自动刷新。</p>`;
      }
      if (chkRun.phase === 'failed') {
        return `<p class="rel-form-err small" role="alert">AI 校对中断：${i_esc(chkRun.reason || '未知原因')}——已回执结论保留，可重试续查。</p>
          <p><button type="button" class="btn small" data-chk-retry title="重新复制 AI 校对提示词并派发核查（新一轮 run 覆盖旧结论）">重试 AI 校对</button></p>`;
      }
      if (!chkSel) return '<p class="muted small" role="status">当前版本没有默认语言文档可校对。</p>';
      const rows = splitProofreadIssues((chkRun.issues || {})[chkSel] || '');
      if (!rows.length) return '<p class="small" role="status">该文件未发现问题 ✓（校对基准为回执时点磁盘内容）</p>';
      const cards = rows.map((row, i) => {
        const sug = parseChkSuggestion(row);
        const type = classifyChkIssue(row);
        const key = `${chkRun.runId}|${chkSel}|${i}`;
        const dec = (pf.chkDecisions || {})[key] || null;
        const state = dec || (type === '待确认' ? '待确认' : 'pending');
        const diffHtml = sug.applicable
          ? `<details class="bld-chk-diff">
              <summary>查看修改前后差异</summary>
              <div class="bld-chk-diff-grid">
                <div class="bld-chk-before"><span class="bld-chk-tag del">修改前（删除）</span><pre data-i18n-skip><del>${i_esc(sug.before)}</del></pre></div>
                <div class="bld-chk-after"><span class="bld-chk-tag ins">修改后（新增）</span><pre data-i18n-skip><ins>${i_esc(sug.after)}</ins></pre></div>
              </div>
            </details>`
          : '';
        const busy = pf.chkBusy === key;
        const canAccept = sug.applicable && !dec && type !== '待确认';
        const acceptBtn = canAccept
          ? `<button type="button" class="btn small primary" data-chk-accept="${i_esc(chkSel)}|${i}"${busy || pf.chkBusy ? ' disabled' : ''} title="按差异应用这一条建议并保存（应用前先核对磁盘原文一致，不一致标记过期不覆盖）">接受</button>`
          : (sug.applicable || dec ? '' : `<button type="button" class="btn small" disabled title="无法自动应用（未解析出修改前后文本）：请点「✎ 修改」手动处理">接受</button>`);
        const rejectBtn = !dec
          ? `<button type="button" class="btn small" data-chk-reject="${i_esc(chkSel)}|${i}"${busy || pf.chkBusy ? ' disabled' : ''} title="不采纳该条建议：原文保持不变（不计入待处理）">拒绝</button>`
          : '';
        // BUG-20260925-001：data-chk-idx 为滚动锚点钩子（决断后重渲染锚定刚操作条目用）
        return `
            <li class="bld-chk-issue" data-chk-idx="${i}">
              <div class="bld-chk-issue-head">
                <span class="bld-chk-type">${i_esc(type)}</span>
                <span class="bld-chk-pos">${sug.line ? `第 ${sug.line} 行` : '无行号'}</span>
                ${chkStateChip(state)}
              </div>
              <p class="bld-chk-text" data-i18n-skip>${i_esc(row)}</p>
              ${diffHtml}
              ${dec === 'stale' ? '<p class="muted small" role="note">建议基于的文本已变化：未覆盖当前内容，请重新校对或点「✎ 修改」手动处理。</p>' : ''}
              <div class="bld-chk-acts">
                ${acceptBtn}${rejectBtn}
                <button type="button" class="btn small" data-chk-edit="${i_esc(chkSel)}"${sug.line ? ` data-chk-line="${sug.line}"` : ''} title="${i_esc(sug.line ? `${chkSel} · 第 ${sug.line} 行` : chkSel)}">✎ 修改</button>
              </div>
            </li>`;
      }).join('');
      // 默认语言文档在校对后又有修改（任一非 reviewed）：提示接受前的原文核对口径
      const dirtyNote = flowEval.defaultFiles.some((f) => f.state !== 'reviewed')
        ? '<p class="muted small" role="note">默认语言文档已修改：接受前会逐条核对磁盘原文，不一致将标记过期，不覆盖人工修改。</p>'
        : '';
      return `${dirtyNote}<ul class="bld-chk-list">${cards}</ul>`;
    })();
    // REQ-20261201-007 技能及配套文档块（通栏，文档列表下方、提交门禁条上方）：上半是检测清单
    //（标题计数 + 每份文档一行：路径 / 所属技能 / 状态），下半是核对结果（运行状态 + 建议卡 +
    // 操作按钮）。没有技能文档时只显示空态说明、没有核对按钮。清单不进发布文档文件列表与计数。
    const skc = buildActions().skillsControls(pf);
    const skcRun = skc.check;
    const skcPhase = skc.phase;
    const skcSkillsCount = new Set(skc.docs.map((d) => d.skill)).size;
    const skcRunning = skcPhase === 'running';
    const skcCheckBtn = skc.hasSkills
      ? `<button type="button" class="btn small" data-pf-skillscheck${skc.disabled ? ' aria-disabled="true"' : ''} title="${i_esc(skc.reason)}">${skcRunning ? '核对中' : 'AI 技能核对'}</button>`
      : '';
    const skcRowsHtml = skc.hasSkills
      ? `<ul class="bld-skills-list">${skc.docs.map((d) => `
            <li class="bld-skills-row">
              <span class="bld-skills-path" data-i18n-skip>${i_esc(d.file)}</span>
              <span class="bld-skills-skill" data-i18n-skip>${i_esc(d.skill)}</span>
              <span class="bld-skills-status">${i_esc(d.state || '未核对')}</span>
            </li>`).join('')}</ul>`
      : '<p class="muted small bld-skills-empty" role="status">未检测到技能文档</p>';
    const skcHeadHtml = skc.hasSkills
      ? `<div class="bld-skills-head"><span class="bld-skills-title">技能及配套文档 · 共 ${skcSkillsCount} 个技能 · ${skc.docs.length} 份文档</span>${skcCheckBtn}</div>`
      : `<div class="bld-skills-head"><span class="bld-skills-title">技能及配套文档</span></div>`;
    // REQ-20261208-002 SPEC-06：应用说明行（有技能文档时常驻显示）——如实告知应用时机已从
    //「文档合并」改到「点「提交」」，提交前即可见
    const skcApplyNoteHtml = skc.hasSkills
      ? '<p class="muted small bld-skills-apply-note" role="note">已接受的建议将在点「提交」时写入文件并提交</p>'
      : '';
    // 运行状态行：进行中（已回执 N 条）/ 已完成 / 中断（原因 + 重试）；「待处理 N 项」在有核对运行时常驻
    const skcStatusHtml = (() => {
      if (!skcRun || !skcPhase) return skc.hasSkills ? '<p class="muted small bld-skc-status" role="status">尚未核对：点击「AI 技能核对」复制提示词并交给 AI Agent，结果自动回显到本区</p>' : '';
      const count = `<span class="bld-docs-skc-count${skc.pending ? '' : ' ok'}" title="还没接受或拒绝的建议数：全部决断后「文档合并」解锁">待处理 ${skc.pending} 项</span>`;
      if (skcPhase === 'running') {
        return `<p class="small bld-skc-status" role="status"><span>AI 技能核对进行中 · 已回执 ${(skcRun.issues || []).length} 条建议</span>${count}</p>`;
      }
      if (skcPhase === 'failed') {
        return `<p class="rel-form-err small bld-skc-status" role="alert">AI 技能核对中断：${i_esc(skcRun.reason || '未知原因')}——已回执的建议保留，可重试新一轮核对。</p>
          <p class="bld-skc-status"><button type="button" class="btn small" data-skc-retry title="重新复制 AI 技能核对提示词并派发（新一轮核对覆盖旧结论，上一轮的接受 / 拒绝不带入）">重试 AI 技能核对</button>${count}</p>`;
      }
      return `<p class="small bld-skc-status" role="status"><span>AI 技能核对已完成${skc.pending ? '' : '：未发现问题'}</span>${count}</p>`;
    })();
    const skcStateChip = (state) => {
      const cls = state === 'accepted' ? 'st-ok' : state === 'rejected' ? 'st-mute' : state === 'stale' ? 'st-wait' : 'st-run';
      const label = state === 'accepted' ? '已接受' : state === 'rejected' ? '已拒绝' : state === 'stale' ? '过期' : '待处理';
      return `<span class="st ${cls} bld-skc-state" title="${label}"><i class="st-ico" aria-hidden="true">${state === 'accepted' ? '✔' : state ? '●' : '◐'}</i>${label}</span>`;
    };
    // REQ-20261208-002 SPEC-06：提交成功后「已接受」升级为「已应用」（绿色 ✔，与「已接受」同色
    // 系）并追加技能文档提交短号（8 位等宽）；判定 = 这条已接受建议属于当前已应用的核对轮次
    //（plan.version.docsSkills.runId 与最新一轮 runId 相同）。新一轮未应用的建议仍显示「已接受」。
    const skcApplied = pf.plan?.version?.docsSkills || null;
    const skcAppliedChip = (x) => {
      const appliedNow = skcApplied && skcApplied.commitHash
        && skcRun && skcApplied.runId === skcRun.runId
        && x.decision === 'accepted';
      if (!appliedNow) return null;
      const hash = String(skcApplied.commitHash).slice(0, 8);
      return `<span class="st st-ok bld-skc-state" title="已应用"><i class="st-ico" aria-hidden="true">✔</i>已应用 <code data-i18n-skip>${i_esc(hash)}</code></span>`;
    };
    // 建议卡：类型章 / 位置 / 目标文件 / 状态章 + 说明 + 修改前后差异（默认展开，可折叠）+ 接受 / 拒绝
    const skcIssues = (skcRun?.issues || []);
    const skcCardsHtml = skcIssues.map((x) => {
      const dec = x.decision || null;
      const key = `${x.file}|${x.idx}`;
      const busy = pf.skcBusy ? ' disabled' : '';
      const acts = dec ? '' : `
              <div class="bld-skc-acts">
                <button type="button" class="btn small primary" data-skc-accept="${i_esc(key)}"${skcPhase === 'done' ? busy : ' disabled'} title="记录为接受：点「提交」时校验原文片段恰好出现一次后写入并提交（现在不改文件）">接受</button>
                <button type="button" class="btn small" data-skc-reject="${i_esc(key)}"${skcPhase === 'done' ? busy : ' disabled'} title="记录为拒绝：技能文档保持原样">拒绝</button>
              </div>`;
      const diffHtml = x.orig || x.new
        ? `<details class="bld-chk-diff" open>
              <summary>查看修改前后差异</summary>
              <div class="bld-chk-diff-grid">
                <div class="bld-chk-before"><span class="bld-chk-tag del">修改前（原文片段）</span><pre data-i18n-skip><del>${i_esc(x.orig || '（无：在下方位置插入）')}</del></pre></div>
                <div class="bld-chk-after"><span class="bld-chk-tag ins">修改后（替换文字）</span><pre data-i18n-skip><ins>${i_esc(x.new)}</ins></pre></div>
              </div>
            </details>`
        : '';
      return `
            <li class="bld-skc-issue" data-skc-idx="${x.idx}">
              <div class="bld-skc-head">
                <span class="bld-skc-type bld-skc-type-${x.type === '缺失' ? 'missing' : 'outdated'}">${i_esc(x.type)}</span>
                <span class="bld-skc-at" data-i18n-skip>${i_esc(x.at || '（无位置）')}</span>
                <code class="bld-skc-file" data-i18n-skip>${i_esc(x.file)}</code>
                ${skcAppliedChip(x) || skcStateChip(dec)}
              </div>
              ${x.note ? `<p class="bld-skc-note" data-i18n-skip>${i_esc(x.note)}</p>` : ''}
              ${diffHtml}
              ${dec === 'stale' ? '<p class="muted small" role="note">原文片段在核对后已变化：提交已暂停，请重新核对。</p>' : ''}
              ${acts}
            </li>`;
    }).join('');
    const skcBodyHtml = skcIssues.length
      ? `<ul class="bld-skc-list">${skcCardsHtml}</ul>${skcPhase === 'done' && skc.pending > 0 ? '<p class="bld-skc-foot"><button type="button" class="btn small" data-skc-accept-all title="把剩余未决断的建议全部记为接受（不改变磁盘文件，应用发生在点「提交」时）">全部采纳建议</button></p>' : ''}`
      : '';
    const skcPromptBox = pf.skillsPrompt
      ? `<details class="bld-docs-prompt-box">
          <summary>AI 技能核对提示词（已复制到剪贴板，交给 AI Agent 执行；建议经 atb skillscheck 逐条回执，本页自动刷新）</summary>
          <textarea class="bld-docs-prompt" rows="7" readonly>${i_esc(pf.skillsPrompt.text || '')}</textarea>
          <p><button type="button" class="btn small" data-pf-copy-sprompt>复制提示词</button></p>
        </details>`
      : '';
    const skillsBlockHtml = `
        <section class="bld-docs-skills" aria-label="技能及配套文档">
          ${skcHeadHtml}
          ${skcApplyNoteHtml}
          ${skcRowsHtml}
          ${skcStatusHtml}
          ${skcPromptBox}
          ${skcBodyHtml}
        </section>`;
    // REQ-20261201-006 API 接口文档块（技能块下方、提交门禁条上方）：上半检测清单（两行接口
    // 文档 + 检测摘要 + 待确认计数 + 查漏补缺按钮），下半运行状态与差异卡。空态 / 非 Node 只显示
    // 说明、没有按钮；接口文档不进发布文档文件列表与计数。
    const api = buildActions().apiDocsControls(pf);
    const apiRun = api.api;
    const apiPhase = api.phase;
    const apiStartBtn = api.hasApi
      ? `<button type="button" class="btn small" data-pf-apidocs${api.disabled ? ' aria-disabled="true"' : ''} title="${i_esc(api.reason)}">${apiPhase === 'running' ? '对比中' : 'AI 查漏补缺'}</button>`
      : '';
    const apiRowsHtml = api.hasApi
      ? api.files.map((d) => `
            <li class="bld-api-row">
              <span class="bld-api-name" data-i18n-skip>${i_esc(d.file)}</span>
              <span class="bld-api-kind" data-i18n-skip>${i_esc(d.kind)}</span>
              <span class="bld-api-state">${i_esc(d.state || '初稿未生成')}</span>
            </li>`).join('')
      : '';
    const apiCountHtml = apiRun
      ? `<span class="bld-docs-api-count${api.pending ? '' : ' ok'}" title="还没接受或拒绝的差异数：全部决断后可定稿">待确认 ${api.pending} 处</span>`
      : '';
    const apiCardsHtml = (apiRun?.issues || []).map((x) => {
      const dec = x.decision || null;
      const busy = pf.apiBusy ? ' disabled' : '';
      const acts = dec
        ? `<span class="st ${dec === 'accepted' ? 'st-ok' : 'st-mute'} bld-api-state-chip"><i class="st-ico" aria-hidden="true">${dec === 'accepted' ? '✔' : '○'}</i>${dec === 'accepted' ? '已接受' : '已拒绝'}</span>`
        : `<button type="button" class="btn small primary" data-api-accept="${i_esc(`${x.file}|${x.idx}`)}"${apiPhase === 'done' ? busy : ' disabled'} title="记录为接受：改稿提示词按这条方案给出（现在不改初稿）">接受</button>
           <button type="button" class="btn small" data-api-reject="${i_esc(`${x.file}|${x.idx}`)}"${apiPhase === 'done' ? busy : ' disabled'} title="记录为拒绝：初稿保持原样">拒绝</button>`;
      return `
            <li class="bld-api-issue">
              <div class="bld-api-issue-head">
                <span class="bld-api-type">${i_esc(x.type)}</span>
                <code class="bld-api-symbol" data-i18n-skip>${i_esc(x.symbol)}</code>
                <span class="muted small" data-i18n-skip>${i_esc(x.file)}</span>
              </div>
              ${x.note ? `<p class="muted small" data-i18n-skip>${i_esc(x.note)}</p>` : ''}
              <p class="small" data-i18n-skip>方案：${i_esc(x.new)}</p>
              <div class="bld-api-acts">${acts}</div>
            </li>`;
    }).join('');
    const apiStatusHtml = (() => {
      if (!apiRun || !apiPhase) return api.hasApi ? '<p class="muted small bld-api-status" role="status">初稿未生成：点击「AI 查漏补缺」生成初稿并复制提示词，差异自动回执到本区</p>' : '';
      if (apiPhase === 'running') {
        return `<p class="small bld-api-status" role="status"><span>API 文档查漏补缺进行中 · 已回执 ${(apiRun.issues || []).length} 条差异</span>${apiCountHtml}</p>`;
      }
      if (apiPhase === 'failed') {
        return `<p class="rel-form-err small bld-api-status" role="alert">API 文档查漏补缺中断：${i_esc(apiRun.reason || '未知原因')}——已回执的差异保留，可重试新一轮。</p>
          <p class="bld-api-status"><button type="button" class="btn small" data-api-retry title="重新生成初稿并复制查漏补缺提示词（新一轮覆盖旧结论，上一轮的接受 / 拒绝不带入）">重试 AI 查漏补缺</button>${apiCountHtml}</p>`;
      }
      // 定稿后（检测出的接口文件都已登记进发布文档清单）不再提供决断 / 定稿操作，只展示状态
      const finalizedFiles = Array.isArray(apiRun.finalizedFiles) ? apiRun.finalizedFiles : [];
      const allFinalized = api.hasApi && api.files.every((x) => finalizedFiles.includes(x.file));
      if (allFinalized) {
        return `<p class="small bld-api-status ok" role="status">接口文档已加入发布文档：随发布文档流程参与 AI 总结、AI 翻译与人工审核</p>`;
      }
      const allDone = (apiRun.issues || []).every((x) => x.decision);
      const hasAccepted = (apiRun.issues || []).some((x) => x.decision === 'accepted');
      const finalizeBtn = allDone && api.pending === 0
        ? `<button type="button" class="btn small primary" data-api-finalize title="把改好的初稿写入项目根并登记为发布文档（语言变体随既有翻译与审核流程）">定稿并加入发布文档</button>`
        : '';
      const draftBtn = allDone && api.pending === 0 && hasAccepted
        ? `<button type="button" class="btn small" data-api-draft-prompt title="按已接受的差异方案生成改稿提示词，交给 AI 只改运行目录里的初稿">生成改稿提示词</button>`
        : '';
      const acceptAllBtn = api.pending > 0 ? `<button type="button" class="btn small" data-api-accept-all title="把剩余未决断的差异全部记为接受（不改变初稿与源码）">全部采纳建议</button>` : '';
      return `<p class="small bld-api-status" role="status"><span>API 文档查漏补缺已完成${api.pending ? '' : '：差异已全部决断'}</span>${apiCountHtml}</p>
        <p class="bld-api-status">${draftBtn}${acceptAllBtn}${finalizeBtn}</p>`;
    })();
    const apiPromptBox = pf.apiPrompt
      ? `<details class="bld-docs-prompt-box">
          <summary>API 查漏补缺提示词（已复制到剪贴板，交给 AI Agent 执行；差异经 atb apidocs 逐条回执，本页自动刷新）</summary>
          <textarea class="bld-docs-prompt" rows="7" readonly>${i_esc(pf.apiPrompt.text || '')}</textarea>
          <p><button type="button" class="btn small" data-pf-copy-apiprompt>复制提示词</button></p>
        </details>`
      : '';
    const apiBlockHtml = `
        <section class="bld-docs-api" aria-label="API 接口文档">
          <div class="bld-skills-head"><span class="bld-skills-title">API 接口文档<span class="muted small bld-api-detect"> · ${i_esc(api.detectNote || (api.hasApi ? '检测到接口文档' : '未检测到接口文档'))}</span></span>${apiStartBtn}</div>
          ${apiRowsHtml ? `<ul class="bld-api-list">${apiRowsHtml}</ul>` : `<p class="muted small bld-api-status" role="status">${api.ready && !api.hasApi ? i_esc(api.detectNote || '未检测到 scripts/tests/export 与 scripts/tests/bin，不生成接口文档') : ''}</p>`}
          ${apiStatusHtml}
          ${apiPromptBox}
          ${apiCardsHtml ? `<ul class="bld-api-issues">${apiCardsHtml}</ul>` : ''}
        </section>`;
    const chkPanelHtml = `
        <aside class="bld-docs-chk" aria-label="校对建议">
          <div class="bld-docs-chk-head">
            <span class="bld-docs-chk-title">校对建议</span>
            ${chkRun && chkRun.phase === 'done' ? `<span class="bld-docs-chk-count${chkPending ? '' : ' ok'}" title="未处理的建议数量：全部接受或拒绝后「④ AI 翻译」解锁">待处理 ${chkPending} 项</span>` : ''}
          </div>
          <label class="bld-docs-chk-file"><span>文件</span>
            <select data-chk-file${pf.chkBusy ? ' disabled' : ''} aria-label="选择要查看校对建议的文件">
              ${chkFiles.map((f) => `<option value="${i_esc(f)}"${f === chkSel ? ' selected' : ''} data-i18n-skip>${i_esc(f)}${chkRun && (chkRun.issues || {})[f] ? `（${splitProofreadIssues(chkRun.issues[f]).length}）` : ''}</option>`).join('')}
            </select>
          </label>
          <div class="bld-docs-chk-body">${chkBodyHtml}</div>
        </aside>`;
    return `
      <div class="bld-docs-pane">
        ${subBar}
        ${stagesHtml}
        ${promptBox}
        ${tPromptBox}
        ${sumInfo}
        ${trInfo}
        ${baselineNote}
        ${syncErrNote}
        <div class="bld-docs-main">
        <section class="bld-docs-files" aria-label="发布文档文件列表">
          <div class="bld-docs-files-head"><span>文件（${total} · 默认语言 ${flowEval.defaultReviewedCount}/${defTotal} 已审核 · 剩余语言 ${flowEval.restReviewedCount}/${restTotal} 已审核）</span><span class="bld-docs-head-right"><span>状态</span><button type="button" class="btn small primary" data-doc-add-open${pf.phase === 'ready' ? '' : ' disabled'} title="添加一份自定义发布文档（可添加多份；添加一次即随语言集自动展开全部语言文件；命名字母开头，字母 / 数字 / 连字符 / 下划线，.md 后缀可省略）">＋ 添加文档</button></span></div>
          ${addRowHtml}
          <nav class="bld-doc-lang-tabs" role="tablist" aria-label="文档语言页签">${langTabsHtml}</nav>
          ${langPanelsHtml}
          ${pf.refreshing ? '<div class="bld-docs-loading" role="status">正在读取最新内容…</div>' : ''}
        </section>
        ${chkPanelHtml}
        </div>
        ${skillsBlockHtml}
        ${apiBlockHtml}
        ${gateBar}
        ${pf.commitMsg ? `<p class="small" role="status">${i_esc(pf.commitMsg)}</p>` : ''}
        ${docs.overall !== 'committed' && (docs.reasons || []).length && !flowEval.canCommit ? `<p class="muted small">${docs.reasons.map((x) => i_esc(x)).join('；')}</p>` : ''}
      </div>`;
  }

  // docsFlow 防御性补齐：旧快照 / 测试桩字段缺失时按 files 与语言集推导分组与门禁
  //（服务端求值为完整口径，此处只兜底展示，不引入第二事实源）。REQ-20260922-002：单文件类
  //（lang=null / single）归默认语言组（isDefault=true）。
  function normalizeFlowEval(p) {
    return buildActions().normalizeFlowEval(...arguments);
  }

  // 阶段条（两阶段推进视图，BUG-20260926-002 回归两阶段）：① 默认语言先行（默认语言 4/4
  // 已审核完成）→ ② AI 翻译与审查（剩余语言全部已审核完成；无剩余语言视为完成）。
  // 各阶段 ✔ 已完成 / ● 进行中 / ○ 未解锁（chip 三重区分）；两段均为纯展示（完结入口随
  // 整体审查阶段去除，提交门禁回归「全部已审核」）。
  function docsStageBar(flowEval) {
    const { defTotal, restTotal, defDone, restDone } = buildActions().documentStageControls(flowEval);
    const mark = (done, active) => (done
      ? '<span class="st st-ok"><i class="st-ico" aria-hidden="true">✔</i>已完成</span>'
      : active
        ? '<span class="st st-run"><i class="st-ico" aria-hidden="true">●</i>进行中</span>'
        : '<span class="st st-mute"><i class="st-ico" aria-hidden="true">○</i>未解锁</span>');
    return `
        <div class="bld-docs-stages" role="note" aria-label="文档编写阶段推进">
          <span class="muted small">阶段：</span>
          <span class="bld-stage">① 默认语言先行 ${mark(defDone, true)}</span><span class="muted small" aria-hidden="true">──</span>
          <span class="bld-stage">② AI 翻译与审查 ${mark(restDone, defDone && !restDone)}</span>
        </div>`;
  }

  // AI 总结按钮文案：运行中显示进度（总结中 x/4，默认语言 4 文件）
  function summaryBtnText(pf) {
    const sum = pf?.plan?.summary;
    return sum && sum.phase === 'running' ? `总结中 ${sum.counts.summarized}/${sum.counts.total}` : 'AI 总结';
  }

  // AI 翻译按钮文案：运行中显示进度（翻译中 x/◇，◇ = 4 × (N−1) 随语言集剩余语言文件数动态）
  function translateBtnText(pf) {
    const tr = pf?.plan?.translate;
    return tr && tr.phase === 'running' ? `翻译中 ${tr.counts.translated}/${tr.counts.total}` : 'AI 翻译';
  }

  // AI 翻译按钮（④ 步）：默认语言 4/4 已审核前禁用（aria-disabled + title 列默认语言缺口
  // 明细——哪些默认语言文件未审核、各处什么状态；模式同 BUG-20260920-006）；运行中禁用并
  // 显示进度。REQ-20260924-006：① 未处理校对建议 > 0 时禁用并提示数量（决断后解锁）；
  // ② 单语言版本（默认全审且无剩余语言）显示「无翻译目标，可跳过翻译」空态说明（不报缺口）。
  // typeof 守卫：旧测试 vm 提取口径不带 chkPendingCount 时按 0 处理（兼容不回归）。
  function translateBtnHtml(pf) {
    const model = buildActions().translationControls(pf);
    if (!model.ready) return '<button type="button" class="btn small" data-pf-translate aria-disabled="true" title="发布流程数据未就绪：请先刷新或重试">④ AI 翻译</button>';
    if (model.running) {
      return `<button type="button" class="btn small" data-pf-translate disabled title="AI 翻译进行中：提示词已交给 AI Agent，进度经 atb translate 逐文件回执，本页与任务模块自动刷新">④ ${translateBtnText(pf)}</button>`;
    }
    const { can, reason } = model;
    return `<button type="button" class="btn small" data-pf-translate${can ? '' : ' aria-disabled="true"'} title="${i_esc(reason)}">④ ${translateBtnText(pf)}</button>`;
  }

  // 提交按钮（⑤ 步）：需「全部文件已审核」（BUG-20260926-002：canCommit 不再叠加完结条件；
  // aria-disabled：HTML disabled 不派发 click，点击由 commitDocs 守卫 toast 真实缺口）；
  // 已提交 / 提交中 / 可提交三态文案；数据未就绪（加载 / 失败态）给明确 title。
  function commitBtnHtml(pf) {
    const model = buildActions().commitControls(pf);
    if (!model.ready) return '<button type="button" class="btn small primary" data-pf-commit aria-disabled="true" title="发布流程数据未就绪：请先刷新或重试">⑤ 提交</button>';
    const committed = model.committed;
    if (committed) return `<button type="button" class="btn small primary" data-pf-commit aria-disabled="true" title="已提交到本地 dev 分支（${i_esc(short(pf.plan.docs.commitHash))}）">⑤ 已提交 ✓</button>`;
    if (pf.busyOp === 'commit') return '<button type="button" class="btn small primary" data-pf-commit disabled>⑤ 提交中…</button>'; // BUG-20261207-004：仅提交请求在途；①/④等在途不再投射（pf.busy 仍互斥）
    const { ok, reason } = model;
    return `<button type="button" class="btn small primary" data-pf-commit${ok ? '' : ' aria-disabled="true"'} title="${i_esc(reason)}">⑤ 提交</button>`;
  }

  // REQ-20260921-011 预览态 Markdown 渲染：与 app.js / req-disc.js / oncall.js 三处 renderMd
  // 逐字同口径——复用 index.html 已全局加载的 vendored marked v12.0.2（零新增依赖），
  // 输出经 sanitizeHtml 消毒（剥 script 块与 on* 内联事件）；渲染器抛错（含 marked 未加载）
  // 回退转义源码 <pre>，不白屏不崩溃。
  function i_sanitizeHtml(html) {
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  }

  function i_renderMd(md) {
    try {
      return i_sanitizeHtml(window.marked.parse(md || ''));
    } catch {
      return `<pre>${i_esc(md)}</pre>`;
    }
  }

  // REQ-20260921-008 审查对话框：按文档类型页签（REQ-20260922-002 起四类 + LICENSE 单文件类，
  // LICENSE 页签 A1 单栏并标「不分语言」；REQ-20260922-003 起自定义文档各占一个追加页签，
  // BUG-20260922-002 起随语言集展开为多语言多栏——页签计数 x/语言数），页签内全语言栏并排
  //（语言集内全部文件可达；REQ-20260921-010 起列随语言集动态展开——原中英双栏泛化为 N 栏，
  // 栅格列数 = 语言数）；各栏同步滚动（bindReviewSyncScroll 按比例跟随）。BUG-20260925-006：
  // 对话框收敛为只读核对 + 通过审核——各栏不再有 编辑/预览 切换、保存按钮与可输入 textarea，
  // 栏内容恒为 Markdown 预览态（空文档占位 / 读取中不变），文档编辑一律走「② 二次编辑」弹窗。
  // 文件名 data-i18n-skip（标识豁免）。
  function renderReviewModal(v) {
    const pf = v ? pfOf(v) : null;
    const rv = pf?.review;
    if (!rv?.open) return '';
    const review = buildActions().reviewModel(pf.plan, rv.key);
    const flowEval = review.flow;
    const stateOf = review.stateOf;
    const docFiles = review.files;
    const tabsHtml = review.keys.map((k) => {
      const tab = buildActions().reviewTabModel(review, k);
      const per = tab.files;
      const n = tab.reviewed;
      return `<button type="button" class="rel-tab${rv.key === k ? ' active' : ''}" data-review-tab="${k}" role="tab" aria-selected="${rv.key === k}">${k}（${n}/${per.length}）</button>`;
    }).join('');
    const pair = review.pair;
    const colsHtml = pair.map((f) => {
      const st = stateOf(f.file);
      // BUG-20261207-008：处理中态与失败留痕按文件呈现——在途栏按钮「审核中…」并禁用，
      // 失败说明（服务端错误原文）留按钮旁、不随 toast 消失；已审核置灰口径沿用现状。
      const busy = !!rv.busyFiles?.[f.file];
      const errNote = st === 'reviewed' ? '' : rv.errors?.[f.file] || '';
      const content = rv.contents?.[f.file] ?? null;
      // REQ-20260921-011 预览态：Markdown 渲染为富文本（.md 排版：标题/列表/表格/引用/代码），
      // 空文档显示占位不渲染空白区。富文本容器 data-i18n-skip——文档内容是各自语言的本体
      //（README.md 中文 / README_en.md 英文），不进界面词典翻译（BUG-20260921-004 同口径），
      // 预览必须展示即将提交的原文；空文档占位是界面文案，不豁免、可随界面语言翻译。
      const body = content == null
        ? '<p class="muted small" role="status">正在读取文档内容…</p>'
        : !String(content).trim()
          ? `<div class="bld-review-preview muted small" data-review-file="${i_esc(f.file)}">（空文档）</div>`
          : `<div class="bld-review-preview md" data-review-file="${i_esc(f.file)}" data-i18n-skip>${i_renderMd(content)}</div>`;
      return `
            <div class="bld-review-col" data-col="${i_esc(f.file)}">
              <div class="bld-review-col-head">
                <span class="bld-doc-fname" data-i18n-skip>${i_esc(f.file)}${f.single ? '' : `（${i_esc(langNameOf(f.lang))}）`}</span>${f.single && !f.custom ? '<span class="bld-doc-single-tag">不分语言</span>' : ''}${f.custom ? '<span class="bld-doc-custom-tag">自定义</span>' : ''}
                <span class="st ${DOCS_FLOW_CLS[st] || 'st-mute'}"><i class="st-ico" aria-hidden="true">${DOCS_FLOW_ICON[st] || ''}</i>${i_esc(DOCS_FLOW_LABEL[st] || st)}</span>
                <div class="bld-review-col-acts">
                  <button type="button" class="btn small primary" data-review-approve="${i_esc(f.file)}"${st === 'reviewed' ? ' disabled title="已审核：内容再变化会自动回退待审核"' : busy ? ' disabled' : ''}>${st === 'reviewed' ? '✔ 已审核' : busy ? '审核中…' : '通过审核'}</button>${errNote ? `<span class="bld-review-error" data-review-error="${i_esc(f.file)}" role="alert">${i_esc(errNote)}</span>` : ''}
                </div>
              </div>
              <div class="bld-review-col-body">${body}</div>
            </div>`;
    }).join('');
    const pairReviewed = buildActions().reviewTabModel(review, rv.key).reviewed;
    return `
      <div class="rel-modal-wrap bld-review-wrap" id="bldReviewWrap" role="dialog" aria-modal="true" aria-label="审查发布文档">
        <div class="rel-modal bld-review-modal">
          <header class="bld-review-head">
            <span>审查发布文档（${i_esc(v?.id || '')}）</span>
            <button type="button" class="btn small quiet" data-review-close aria-label="关闭对话框">✕ 关闭</button>
          </header>
          ${flowEval.scopeStale ? `<p class="bld-review-stale muted small" role="note" data-review-stale-note>发布范围已变化：请重新逐文件核对并「通过审核」后再提交</p>` : ''}
          <nav class="bld-review-tabs" role="tablist" aria-label="文档类型页签">${tabsHtml}</nav>
          <div class="bld-review-cols"${pair.length ? ` style="grid-template-columns:repeat(${pair.length},minmax(0,1fr))"` : ''}>${colsHtml}</div>
          <footer class="bld-review-foot">
            <span>全部 ${flowEval.reviewedCount}/${docFiles.length} 已审核 · 本页签 ${pairReviewed}/${pair.length} · 各栏同步滚动：一侧滚动其余按比例跟随</span>
            <button type="button" class="btn small" data-review-close>关闭</button>
          </footer>
        </div>
      </div>`;
  }

  // REQ-20260924-004 AI 校对 issues 逐条拆分（口径 a：提示词约束回执每条一行、行号开头，
  // 账本仍存整段文本——兼容既有 run）：按换行拆分、trim、去空行、保序；无换行的整段返回
  // 单条整段（不丢内容）；空文本返回空数组（渲染端兜底整段一条）。
  function splitProofreadIssues(text) {
    return buildActions().splitProofreadIssues(...arguments);
  }

  // REQ-20260924-004 行号解析（启发式，解析不到不算缺陷——跳转兜底为仅打开编辑态）：
  // 优先命中「第 N 行」形态；其次行首「N. / N、 / N: / N： / N) / L N:」序号形态。
  function parseIssueLineNo(text) {
    return buildActions().parseIssueLineNo(...arguments);
  }

  /* ---------- REQ-20260924-006 AI 校对建议（③ 步）纯函数：解析 / 分类 / 应用 / 计数 ---------- */

  // 单条建议解析（REQ-20260924-004 回执口径「第 N 行：原文「A」→ 建议「B」」；账本仍存整段
  // 文本，本层按行解析出可应用的前后文本对）：line 复用 parseIssueLineNo；before/after 取
  // 「…」→ 建议「…」捕获组（无「原文」前缀亦可）；applicable = 前后对存在且 before 非空且
  // 前后不同（after 可为空 = 删除型建议）。解析不出前后对的条目只展示，走「✎ 修改」人工处理。
  function parseChkSuggestion(text) {
    return buildActions().parseChkSuggestion(...arguments);
  }

  // 问题类型启发式分类（回执无结构化类型字段——REQ 待确认口径，本层按文本特征尽力归类，
  // 只影响展示标签不影响应用）：「待确认」优先（无法验证的链接不得判成有效或确定失效）；
  // 其后链接 / 错别字 / 语法标点；默认行文规范。
  function classifyChkIssue(text) {
    return buildActions().classifyChkIssue(...arguments);
  }

  // 建议应用（纯文本定位替换，不修改入参）：有行号先按行定位（该行包含 before 才替换，
  // 行号超界收敛末行）；行内不含或全文找不到 before → stale（建议基于的文本已变化，不覆盖
  // 人工修改）；无行号全文首处定位。before 为空 / 前后相同 → error（调用方先拦截，双保险）。
  function applyChkSuggestion(content, s) {
    return buildActions().applyChkSuggestion(...arguments);
  }

  // 未处理建议计数（AI 翻译 ④ 步门禁）：最新 done run 的 issues 按行计待处理；决断
  // accepted / rejected / stale 均视为已处理（stale 不可应用，不阻塞）；非 done 或无 run 计 0。
  function chkPendingCount(plan, decisions) {
    return buildActions().chkPendingCount(...arguments);
  }

  // BUG-20260925-002 决断播种：plan.docsCheck.decisions（服务端校对账本事实源，键 'file|idx'）
  // → 会话决断表（键 'runId|file|idx'）。本会话同 runId 已有决断覆盖其上（并发未落库不丢）；
  // 换 run（新一轮校对新 runId）旧键自然丢弃（旧决断不带入新 run，侧栏另有失效提示）。
  // 拉取 / 轮询替换 pf.plan(.docsCheck) 后调用——整页刷新与版本切换重进即重播种，决断不丢。
  function seedChkDecisions(pf) {
    return buildActions().seedChkDecisions(...arguments);
  }

  // BUG-20260925-002 已应用识别（纯函数）：接受定位失败（stale）时区分「此前已应用」与
  //「原文被人工改过」——after 非空且按 applyChkSuggestion 同定位口径（有行号查该行、行号
  // 超界收敛末行；无行号查全文）能找到 after ⇒ 已应用；after 为空（删除型）无法从内容可靠
  // 区分，保守返回 false（走过期口径，「不一致不覆盖人工修改」的既有保护不回退）。
  function alreadyAppliedChk(content, s) {
    return buildActions().alreadyAppliedChk(...arguments);
  }

  /* ---------- REQ-20260924-006 ② 二次编辑弹窗（默认语言单语言）与 ③ 建议接受 / 拒绝 ---------- */

  // 未保存判定：disk 已知（读取成功或保存成功回写）且草稿与磁盘不一致。
  function editUnsaved(pf) {
    return buildActions().editUnsaved(...arguments);
  }

  // 打开二次编辑弹窗（target = { file, line }：建议栏「✎ 修改」跳入定位；无参默认首个默认
  // 语言文件、编辑态）。只列默认语言文件（4 类 + LICENSE + 自定义 KEY.md）——移除其他语种
  // 对照列；读取 / 保存沿用既有 docs 白名单通道。
  function openSecondaryEdit(target) {
    return buildActions().openSecondaryEdit(...arguments);
  }

  // 读取弹窗当前文件磁盘内容（迟到响应按 pf 身份 + seq + 文件丢弃；失败给原因与重试，
  // 不丢已输入草稿——content 仅在读取成功时覆盖）。
  async function loadEditFile(file) {
    return buildActions().loadEditFile(...arguments);
  }

  // 定位突出建议行（弹窗内容加载完成后一次性消费 pendingFocus）：选区该行首尾 + 聚焦 +
  // 滚动定位 + 短暂描边闪烁（BUG-20260925-005：补齐落点闪烁，口径与原审查侧定位完全
  // 一致，目标为单语言编辑框）；行号缺失 / 空内容保持既有兜底（仅编辑态，不定位不报错）。
  function focusEditIssue() {
    const pf = state.pf;
    const target = pf?.edit?.pendingFocus;
    if (!pf?.edit?.open || !target) return;
    pf.edit.pendingFocus = null;
    const box = $('.bld-edit-editor');
    if (!box) return;
    box.focus();
    const value = String(box.value || '');
    if (!target.line || !value) return;
    const lines = value.split('\n');
    const idx = Math.min(target.line, lines.length) - 1;
    let start = 0;
    for (let i = 0; i < idx; i++) start += lines[i].length + 1;
    box.setSelectionRange(start, start + lines[idx].length);
    const lh = parseFloat(getComputedStyle(box).lineHeight) || 20;
    box.scrollTop = Math.max(0, (idx + 0.5) * lh - (box.clientHeight || 0) / 2);
    box.classList.add('bld-review-focus-flash');
    setTimeout(() => { box.classList?.remove('bld-review-focus-flash'); }, 2000);
  }

  // 切换 / 刷新 / 关闭的未保存保护入口：有未保存修改先进挂起态（弹窗内联三动作：
  // 保存并继续 / 放弃修改并继续 / 留在本文件），不直接执行、不丢字；无未保存直接执行。
  function requestEditSwitch(file) {
    return buildActions().requestEditSwitch(...arguments);
  }

  function requestEditRefresh() {
    return buildActions().requestEditRefresh(...arguments);
  }

  function requestEditClose() {
    return buildActions().requestEditClose(...arguments);
  }

  function doEditSwitch(file) {
    return buildActions().doEditSwitch(...arguments);
  }

  function doEditRefresh() {
    return buildActions().doEditRefresh(...arguments);
  }

  function closeEditDialog() {
    return buildActions().closeEditDialog(...arguments);
  }

  // 挂起动作裁决：cancel 留在当前文件；discard 放弃草稿执行挂起动作；save 先保存（成功才
  // 执行挂起动作，失败保留输入留在原文件）。返回值：save 路径透传保存结果。
  async function resolveEditPending(action) {
    return buildActions().resolveEditPending(...arguments);
  }

  // 保存弹窗当前文件（沿用 /api/build/docs/save 白名单 + ≤2MiB 口径）；成功回写 disk 与
  // 成功反馈（已保存 ≠ 已提交），失败保留输入不误标（savedNote 不设置）。
  async function saveEditFile() {
    return buildActions().saveEditFile(...arguments);
  }

  // BUG-20260925-002 决断落库：接受 / 拒绝 / 过期逐条 POST 到服务端校对账本（run.json
  // decisions），刷新 / 切版本重进后重播种不丢；持久化失败不阻塞会话内决断（降级回内存
  // 口径，刷新后由 alreadyAppliedChk 已应用识别兜底不误报）。
  async function persistChkDecision(pf, run, file, idx, decision) {
    return buildActions().persistChkDecision(...arguments);
  }

  // ③ 建议接受：取磁盘最新内容 → 定位替换（applyChkSuggestion，行级 / 全文包含校验）→
  // 保存成功才记「已接受」（幂等：已决断条目直接返回；保存失败不误标）；文本已变化先区分
  //「此前已应用」（after 已在磁盘——BUG-20260925-002：决断丢失后重复接受不误报过期，标
  // accepted 计已处理）与「原文被人工改过」（仍标过期不覆盖人工修改）；决断逐条落库持久化。
  async function acceptChkSuggestion(file, idx) {
    return buildActions().acceptChkSuggestion(...arguments);
  }

  // ③ 建议拒绝：仅记「已拒绝」，原文不动（与接受结果可区分；已决断幂等）；决断落库持久化
  //（BUG-20260925-002），刷新 / 切版本重进后不再回到待处理。
  async function rejectChkSuggestion(file, idx) {
    return buildActions().rejectChkSuggestion(...arguments);
  }

  // BUG-20260925-001 校对建议列表滚动保留：render() 全量重建「文档编写」窗格 DOM，建议列表
  // .bld-chk-list（max-height 460px 纵向滚动容器）随重建丢 scrollTop——接受 / 拒绝与校对 run
  // 轮询刷新都触发重渲染，视图每次跳回第一条。修复分三段：
  // ① captureChkScroll：重渲染前记忆旧列表滚动位置；
  // ② restoreChkListScroll：重建后先恢复记忆位置，再把锚点条目按 nearest 口径微调进可视区
  //   （完全可见不动；上方露出上移贴顶；下方越界下移贴底——不引入整页滚动）；
  // ③ applyChkScrollAfterRender：锚点仅在决断渲染（chkBusy 已清空）消费一次，busy 中间渲染
  //   保留到决断渲染；换 run 锚点失效丢弃；主动换文件（chkScrollReset）从顶部开始。
  function captureChkScroll(view) {
    const i_el = view?.querySelector?.('.bld-chk-list');
    return i_el ? { top: i_el.scrollTop || 0 } : null;
  }

  function restoreChkListScroll(listEl, saved, anchor) {
    if (!listEl) return;
    if (saved && typeof saved.top === 'number') listEl.scrollTop = saved.top;
    if (!anchor) return;
    const card = listEl.querySelector ? listEl.querySelector(`.bld-chk-issue[data-chk-idx="${anchor.idx}"]`) : null;
    if (!card || typeof card.getBoundingClientRect !== 'function' || typeof listEl.getBoundingClientRect !== 'function') return;
    const lr = listEl.getBoundingClientRect();
    const cr = card.getBoundingClientRect();
    if (cr.top < lr.top) listEl.scrollTop += cr.top - lr.top;
    else if (cr.bottom > lr.bottom) listEl.scrollTop += cr.bottom - lr.bottom;
  }

  function applyChkScrollAfterRender(view, saved) {
    const pf = state.pf;
    if (!pf) return;
    const runId = pf.plan?.docsCheck?.runId;
    if (pf.chkAnchor && pf.chkAnchor.runId !== runId) pf.chkAnchor = null; // 换 run 丢弃
    const anchor = !pf.chkBusy && pf.chkAnchor ? pf.chkAnchor : null; // busy 渲染不消费
    if (anchor) pf.chkAnchor = null; // 决断渲染一次性消费
    const listEl = view?.querySelector?.('.bld-chk-list');
    const reset = !!pf.chkScrollReset;
    pf.chkScrollReset = false;
    if (!listEl || reset) return; // 主动换文件：新文件列表从顶部开始
    restoreChkListScroll(listEl, saved, anchor);
  }

  // 二次编辑弹窗渲染：默认语言单语言（文件下拉只列默认语言文件，无其他语种对照列）；
  // 顶部文件选择 + 刷新 + 编辑/预览切换，底部保存 / 关闭；未保存提示与挂起三动作内联呈现。
  function renderSecondaryEditModal(v) {
    const pf = v ? pfOf(v) : null;
    const ed = pf?.edit;
    if (!ed?.open) return '';
    const flowEval = normalizeFlowEval(pf.plan || {});
    const files = flowEval.defaultFiles;
    const mode = ed.mode === 'preview' ? 'preview' : 'edit';
    const unsaved = ed.disk != null && ed.content != null && ed.content !== ed.disk;
    const body = ed.content == null
      ? (ed.loadErr
        ? `<p class="rel-form-err small" role="alert">读取失败：${i_esc(ed.loadErr)}</p>
          <p><button type="button" class="btn small" data-edit-retry title="重新读取该文件的磁盘内容">重试读取</button></p>`
        : '<p class="muted small" role="status">正在读取文档内容…</p>')
      : mode === 'edit'
        ? `<textarea class="bld-edit-editor" rows="20" spellcheck="false" aria-label="默认语言文档内容（编辑）">${i_esc(ed.content)}</textarea>`
        : (!String(ed.content).trim()
          ? '<div class="bld-review-preview muted small">（空文档）</div>'
          : `<div class="bld-review-preview md" data-i18n-skip>${i_renderMd(ed.content)}</div>`);
    const footNote = ed.busy
      ? '保存中…'
      : ed.savedNote
        ? ed.savedNote
        : ed.loadErr
          ? '读取失败：内容尚未加载（可重试读取）'
          : '默认语言初稿编辑（其余语言由「④ AI 翻译」产出）';
    return `
      <div class="rel-modal-wrap bld-edit-wrap" id="bldEditWrap" role="dialog" aria-modal="true" aria-label="二次编辑（默认语言）">
        <div class="rel-modal bld-edit-modal">
          <header class="bld-review-head">
            <span>二次编辑 · 默认语言（${i_esc(v?.id || '')}）</span>
            <button type="button" class="btn small quiet" data-edit-close aria-label="关闭对话框">✕ 关闭</button>
          </header>
          <div class="bld-edit-bar">
            <label class="field-inline" for="bldEditFileSel">文件</label>
            <select id="bldEditFileSel" data-edit-file${ed.busy ? ' disabled' : ''}>
              ${files.map((f) => `<option value="${i_esc(f.file)}"${f.file === ed.file ? ' selected' : ''} data-i18n-skip>${i_esc(f.file)}</option>`).join('')}
            </select>
            <button type="button" class="btn small" data-edit-refresh${ed.busy || ed.content == null ? ' disabled' : ''} title="重新从磁盘读取该文件（外部修改后取回最新内容；有未保存修改时会先询问保存或放弃）">刷新</button>
            <span class="bld-doc-mode" role="group" aria-label="编辑或预览">
              <button type="button" class="btn small${mode === 'edit' ? ' on' : ''}" data-edit-mode="edit">编辑</button>
              <button type="button" class="btn small${mode === 'preview' ? ' on' : ''}" data-edit-mode="preview">预览</button>
            </span>
          </div>
          <div class="bld-edit-body">${body}</div>
          ${unsaved && !ed.pending ? '<p class="small bld-edit-unsaved" role="status">有未保存的修改：切换文件 / 刷新 / 关闭前会先询问保存或放弃。</p>' : ''}
          ${ed.pending ? `
          <div class="bld-edit-pending" role="alertdialog" aria-label="处理未保存修改">
            <span>有未保存的修改：</span>
            <button type="button" class="btn small primary" data-edit-keep${ed.busy ? ' disabled' : ''}>保存并继续</button>
            <button type="button" class="btn small" data-edit-discard${ed.busy ? ' disabled' : ''}>放弃修改并继续</button>
            <button type="button" class="btn small quiet" data-edit-stay>留在本文件</button>
          </div>` : ''}
          <footer class="bld-review-foot">
            <span class="small" role="status">${i_esc(footNote)}</span>
            <span>
              <button type="button" class="btn small" data-edit-save${ed.busy || ed.content == null ? ' disabled' : ''}>保存</button>
              <button type="button" class="btn small" data-edit-close${ed.busy ? ' disabled' : ''}>关闭</button>
            </span>
          </footer>
        </div>
      </div>`;
  }

  // REQ-20260922-005 选择开源协议弹框：LICENSE.md 未编写时点击「AI 总结」打开（002 口径 B
  // 下 LICENSE 不进 AI 总结——弹框是人工选协议的引导，写入的是内置 SPDX 标准文本）。表格
  // 罗列主流协议的定义 / 官网网址 / 优劣（协议名 / SPDX 标识 / 官网 URL 是标识，data-i18n-skip；
  // 定义与优劣是文案，随界面语言翻译）；行单选（radio + 高亮），确认 = 写入标准文本并继续
  // 总结，暂不选择 = 不写盘直接继续，✕ / Esc / 遮罩 = 关闭不继续。加载中 / 加载失败（重试）/
  // 写入中（按钮禁用）三态齐备。
  function renderLicenseModal(v) {
    const pf = v ? pfOf(v) : null;
    const lic = pf?.license;
    if (!lic?.open) return '';
    const copyleftLabel = { none: '宽松', weak: '弱著佐权', strong: '强著佐权' };
    let bodyHtml;
    if (lic.loading) {
      bodyHtml = '<p class="muted small" role="status">正在加载协议目录…</p>';
    } else if (lic.error) {
      bodyHtml = `<p class="rel-form-err" role="alert">协议目录读取失败：${i_esc(lic.error)}（可重试，或「暂不选择」直接总结，LICENSE.md 稍后在「审查」中人工编写）</p>
          <p><button type="button" class="btn small" data-license-retry${lic.busy ? ' disabled' : ''}>重试</button></p>`;
    } else {
      const rows = (lic.list || []).map((x) => `
            <tr class="bld-license-row${lic.sel === x.id ? ' sel' : ''}" data-license-row="${i_esc(x.id)}">
              <td><label class="bld-license-pick"><input type="radio" name="bldLicensePick" value="${i_esc(x.id)}"${lic.sel === x.id ? ' checked' : ''}${lic.busy ? ' disabled' : ''}> <span class="bld-license-name" data-i18n-skip>${i_esc(x.name)}</span> <code data-i18n-skip>${i_esc(x.id)}</code></label><span class="bld-doc-custom-tag">${i_esc(copyleftLabel[x.copyleft] || '')}</span></td>
              <td>${i_esc(x.definition)}</td>
              <td><a href="${i_esc(x.url)}" target="_blank" rel="noreferrer" data-i18n-skip>${i_esc(x.url)}</a></td>
              <td><ul class="bld-license-plist">${(x.pros || []).map((p) => `<li>${i_esc(p)}</li>`).join('')}</ul></td>
              <td><ul class="bld-license-plist cons">${(x.cons || []).map((p) => `<li>${i_esc(p)}</li>`).join('')}</ul></td>
            </tr>`).join('');
      bodyHtml = `
          <div class="bld-license-table-wrap"><table class="bld-license-table">
            <thead><tr><th>协议</th><th>定义</th><th>官网</th><th>优势</th><th>劣势</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>`;
    }
    return `
      <div class="rel-modal-wrap bld-license-wrap" id="bldLicenseWrap" role="dialog" aria-modal="true" aria-label="选择开源协议">
        <div class="rel-modal bld-license-modal">
          <header class="bld-review-head">
            <span>选择开源协议（LICENSE.md 尚未编写）</span>
            <button type="button" class="btn small quiet" data-license-close${lic.busy ? ' disabled' : ''} aria-label="关闭对话框">✕ 关闭</button>
          </header>
          <p class="muted small">AI 总结不覆盖 LICENSE.md：请选择开源协议，确认后写入该协议的标准文本（含占位符如 &lt;year&gt; &lt;copyright holders&gt;，审查时人工确认填写）；写入后 LICENSE.md 转为「待审核」，由人工在「审查」中通过审核。协议口径以官网为准。</p>
          ${bodyHtml}
          <footer class="bld-review-foot">
            <span class="muted small">选择协议即写入标准文本；也可暂不选择，稍后在「审查」中人工编写。</span>
            <span>
              <button type="button" class="btn small" data-license-skip${lic.busy ? ' disabled' : ''}>暂不选择，继续 AI 总结</button>
              <button type="button" class="btn small primary" data-license-confirm${!lic.sel || lic.busy ? ' disabled' : ''}>${lic.busy ? '写入中…' : '写入 LICENSE.md 并继续总结'}</button>
            </span>
          </footer>
        </div>
      </div>`;
  }

  // 挑选合并步（REQ-20260926-002 重排）：隔离分析收敛为「一行汇总 + 未选祖先明细折叠（只读
  // 参考，不再引导一键纳入）」；共享提交（多对多关联）单行说明按 hash 去重只执行一次；
  // 门禁锁定 / 不在 dev / 合并失败仍单行状态条（bld-iso-note），真实原因三通道可达：单行
  // title / 主按钮 title / 点击 toast（BUG-20260920-006「点击必反馈」不回退；服务端守卫不弱化）。
  // REQ-20260927-004：未选祖先按变更文件静态分类——发布文档提交（变更文件全部为根第一层
  // 发布文档）对合入 main 无影响（由「文档合并」步单独处理），从源码祖先明细拆出，单独
  // 折叠行展示（默认收起，M 单独计数）；汇总行合并「影响条目数」与去向说明为一句完整文案
  //（X 只统计源码祖先）。分类只读：折叠行不提供纳入 / 移出合并集合的任何入口。
  // REQ-20261208-003：隔离分析内容顺序调整为 汇总行 → 依赖纳入折叠区块（bld-iso-auto，按
  // merge.depsIncluded 账本渲染、无纳入不渲染）→ 发布文档折叠 → 未选祖先明细 → 共享说明；
  // 汇总行后半句改依赖纳入新口径。
  function renderMergePane(v) {
    const pf = pfOf(v);
    if (!pf || pf.phase === 'loading') return '<div class="bld-merge-pane"><p class="muted" role="status">正在加载合并分析…</p></div>';
    if (pf.phase === 'error' || !pf.plan) {
      return `<div class="bld-merge-pane"><p class="rel-form-err" role="alert">合并分析读取失败：${i_esc(pf.error || '未知原因')}</p>
        <p><button type="button" class="btn small" data-pf-retry>重试</button></p></div>`;
    }
    if (pf.mergeAnalysis === undefined) return '<div class="bld-merge-pane"><p class="muted" role="status">正在加载合并分析…</p></div>'; // BUG-20261207-004：分析改合并步按需拉取
    const p = pf.plan;
    const { gate, an, onDev, depN, docN, affectedN, depRows, docRows, docCommits, autoRows } = buildActions().mergeScopeModel(p, pf.mergeAnalysis, v); // BUG-20261207-004：懒加载结果优先
    const ISO_MAX = 50;
    // 依赖纳入折叠区块（REQ-20261208-003）：合并执行中自动纳入的被依赖提交按账本只读展示——
    // summary 一行汇总数量，展开逐条 短 hash + 主题 + 归属徽标（沿用 bld-iso-doc-tag 形态）+
    // 「被 短hash（条目号）依赖」说明；无纳入不渲染，不提供纳入 / 移出入口（纳入只发生在
    // 用户触发的合并执行中，隔离分析本身零写入）。BUG-20261209-006：归属新增「已发布条目」
    // 一种（origin=released-item，徽标附条目号与原版本编号，与已删除条目 / 无单号提交并列）。
    const autoDetails = autoRows.length
      ? `<details class="bld-iso-auto"><summary>自动纳入 ${autoRows.length} 个被依赖提交（合并时按文件重叠判定）</summary>
          <ul>${autoRows.slice(0, ISO_MAX).map((d) => `<li><code data-i18n-skip>${i_esc(short(d.hash))}</code> <span data-i18n-skip>${i_esc(d.subject || '')}</span><br><span class="bld-iso-doc-tag">${d.origin === 'deleted-item' ? `已删除条目 ${i_esc(d.ticket || '')}` : d.origin === 'released-item' ? `已发布条目 ${i_esc(d.ticket || '')}（原版本 ${i_esc(d.releasedIn || '')}）` : '无单号提交'}</span> <span class="muted small">被 ${i_esc(short(d.dependedBy))}（${i_esc(d.owner || '')}）依赖</span></li>`).join('')}</ul>
          ${autoRows.length > ISO_MAX ? `<p class="muted small">（其余 ${autoRows.length - ISO_MAX} 个略）</p>` : ''}
        </details>`
      : '';
    const depDetails = depN
      ? `<details class="bld-iso-deps"><summary>查看未选祖先明细</summary>
          <ul>${depRows.slice(0, ISO_MAX).map((i) => `<li><code data-i18n-skip>${i_esc(short(i.hash))}</code> <span data-i18n-skip>${i_esc(i.subject || '')}</span><br><span class="muted small">为 ${i_esc(i.owner)} 的未选祖先</span></li>`).join('')}</ul>
          ${depN > ISO_MAX ? `<p class="muted small">（其余 ${depN - ISO_MAX} 个略）</p>` : ''}
        </details>`
      : '';
    // 发布文档提交折叠行（REQ-20260927-004）：默认收起，一行汇总数量与去向；展开逐条
    // 短 hash + 主题 + 徽标（颜色 + 文字）+ 去向说明；上限 50 同源码明细分别生效
    const docDetails = docN
      ? `<details class="bld-iso-docs"><summary>另有 ${docN} 个发布文档提交 · 随『文档合并』步处理，不随挑选合并</summary>
          <ul>${docRows.slice(0, ISO_MAX).map((i) => `<li><code data-i18n-skip>${i_esc(short(i.hash))}</code> <span data-i18n-skip>${i_esc(i.subject || '')}</span><br><span class="bld-iso-doc-tag">发布文档提交</span> <span class="muted small">仅根第一层发布文档 · 不随挑选合并进入 main，随『文档合并』步处理</span></li>`).join('')}</ul>
          ${docN > ISO_MAX ? `<p class="muted small">（其余 ${docN - ISO_MAX} 个略）</p>` : ''}
        </details>`
      : '';
    // 共享提交（同一提交关联多个条目）：单行说明按 hash 去重只执行一次（各关联条目结果一致）
    const sharedLine = (an.shared || []).length
      ? `<p class="bld-iso-note" title="${i_esc((an.shared || []).map((s) => `${short(s.commit)}（关联 ${(s.itemIds || []).join('、')}）`).join('；'))}">共享提交 ${(an.shared || []).length} 处按提交 hash 去重，挑选合并只执行一次（各关联条目展示一致的合入结果）</p>`
      : '';
    // 汇总行（REQ-20260927-004 落定文案；REQ-20261208-003 随依赖纳入口径微调后半句）：
    // 「影响 Y 个所选条目」与去向说明合并为一句完整文案
    const sumLine = depN
      ? `<p class="bld-iso-sum"><span class="small">发现 ${affectedN} 个所选条目的共 ${depN} 个未选祖先提交。无条目归属且改过冲突文件的祖先将自动纳入并留痕，其余冲突仍会阻止并说明原因。</span></p>`
      : '';
    let isoBody;
    if (depN) {
      isoBody = `${sumLine}
        ${autoDetails}
        ${docDetails}
        ${depDetails}
        ${sharedLine}`;
    } else {
      isoBody = `<p class="small muted">所选提交无未选祖先：变更可独立进入主分支。</p>
        ${autoDetails}
        ${docDetails}
        ${sharedLine}`;
    }
    const devBar = onDev
      ? `<p class="small muted">当前分支 dev · 目标主分支 ${i_esc(p.mainBranch || 'main')}（合并经临时工作树隔离执行，完成后工作目录仍在 dev）</p>`
      : `<p class="bld-iso-note" role="alert">${p.currentBranch ? `当前分支是 ${i_esc(p.currentBranch)}，不在 dev：请自行切换回 dev 后重试（不自动切分支）` : '当前处于 detached HEAD，不在 dev：请自行切换回 dev 后重试（不自动切分支）'}</p>`;
    const merged = buildActions().versionControls(v).merged;
    // BUG-20261215-006 合并警告只读区块：已落账的 mergeWarnings（顶层字段，随版本记录持久化）
    // 逐条展示服务端原文，位置在失败提示行 / 合并完成行之后——「请手工核对」类提示在合并结束
    // 后（含刷新、重开页面）仍可查。无警告（数组为空或字段缺失）不渲染空壳；合并执行中不渲染
    //（结果未定，落账后随本次结果整组替换）。标题走 i18n 词条（中文原文为键）；警告正文为
    // 服务端动态文本，与现有 toast 同源，原样展示不翻译（data-i18n-skip）。
    const mergeWarningsRows = v.status === 'merging'
      ? []
      : (Array.isArray(v.mergeWarnings) ? v.mergeWarnings : []).map((w) => String(w || '').trim()).filter(Boolean);
    const mergeWarningsBlock = mergeWarningsRows.length
      ? `<div class="bld-iso-note" role="alert">⚠ <strong>合并警告</strong>
          <ul class="small">${mergeWarningsRows.map((w) => `<li data-i18n-skip>${i_esc(w)}</li>`).join('')}</ul>
        </div>`
      : '';
    // BUG-20260920-006：主按钮禁用改 aria-disabled（HTML disabled 不派发 click，点击无反馈）；
    // title 归因统一走 mergeBlockReason——不在 dev / 合并执行中不再误回落「前置条件未满足」，
    // 与真实禁用原因一一对应；点击由 openMergeConfirm 守卫 toast 真实原因。
    const mergeReason = mergeBlockReason(v);
    return `
      <div class="bld-merge-pane">
        <section><strong>隔离分析</strong>
          ${isoBody}
        </section>
        ${devBar}
        ${gate?.locked ? `<p class="bld-iso-note" role="alert">⚠ 暂不可合并：${i_esc(gate.reason || '前置条件未满足')}</p>` : ''}
        <p><button type="button" class="btn primary" data-ver-merge="${i_esc(v.id)}"${mergeReason ? ` aria-disabled="true" title="${i_esc(mergeReason)}"` : ''}>${buildActions().versionControls(v).failed ? '重试挑选合并' : '挑选合并到 main'}</button>
          <span class="muted small">把所选提交按 hash 去重、按拓扑顺序 cherry-pick 进 main；冲突会展示具体提交、文件和原因，已合入提交不重复执行。</span></p>
        ${buildActions().versionControls(v).failed && v.merge?.error ? `<p class="bld-iso-note" role="alert">⚠ 合并失败：${i_esc(v.merge.error)}（可重试，只补未合并条目）</p>` : ''}
        ${merged && v.merge?.mainSha ? `<p class="small muted">合并完成：主分支头 <code>${i_esc(short(v.merge.mainSha))}</code>；重放证据 ${(v.merge?.replays || []).filter((r) => !r.via).length} 条。</p>` : ''}
        ${mergeWarningsBlock}
      </div>`;
  }

  // 文档合并步（REQ-20260926-002 新增第四步）：审核通过的发布文档单独提交后合入 main。
  // 文档提交直接关联 BLD 版本计划（不要求额外需求 / Bug 单，也不通过功能条目的 done 门禁）；
  // 重试幂等——已合入的文档提交不重复执行；落账证据（重放提交 / main 头）就展示。
  function renderDocMergePane(v) {
    const pf = pfOf(v);
    if (!pf || pf.phase === 'loading') return '<div class="bld-docmerge-pane"><p class="muted" role="status">正在加载文档状态…</p></div>';
    if (pf.phase === 'error' || !pf.plan) {
      return `<div class="bld-docmerge-pane"><p class="rel-form-err" role="alert">文档状态读取失败：${i_esc(pf.error || '未知原因')}</p>
        <p><button type="button" class="btn small" data-pf-retry>重试</button></p></div>`;
    }
    const p = pf.plan;
    const gate = (p.steps || []).find((s) => s.key === 'docmerge');
    // REQ-20261201-007：技能核对门禁（没有技能文档的项目不设），与服务端合并接口同文案
    const skillsGate = buildActions().skillsMergeGate(p);
    const mergeReason = skillsGate || (gate?.locked ? (gate.reason || '前置条件未满足') : '');
    const docs = p.docs || {};
    const committed = docs.overall === 'committed';
    const dm = v.docsMerge || null;
    const dmTime = dm ? (dm.mergedAt || v.updatedAt) : null;
    return `
      <div class="bld-docmerge-pane">
        <section><strong>文档合并</strong>
          <p class="muted small">把审核通过的发布文档提交 cherry-pick 重放进 main：文档单独提交、直接关联版本计划 ${i_esc(v.id)}，合入结果落账到本版本计划（重放证据可追溯）。</p>
          ${docs.commitHash
            ? `<p class="small">文档提交 <code data-i18n-skip>${i_esc(short(docs.commitHash))}</code>${committed ? '（已提交且基于当前范围）' : '（有未提交修改或发布范围已变化，请回「文档与翻译」重新提交后再合并）'}</p>`
            : '<p class="small muted">尚未提交发布文档：请先在「文档与翻译」步完成编写、翻译、审核并提交。</p>'}
          ${dm ? `<p class="small" role="status">已合并入 main：重放提交 <code data-i18n-skip>${i_esc(short(dm.replayedHash || dm.commitHash))}</code>${dm.mainSha ? ` · main 头 <code data-i18n-skip>${i_esc(short(dm.mainSha))}</code>` : ''}${dmTime ? `（合并时间 ${i_esc(i_fmtTime(dmTime))}）` : ''}；重放证据 ${(dm.replays || []).length} 条。</p>` : ''}
          ${gate?.locked ? `<p class="bld-iso-note" role="alert">⚠ 暂不可合并文档：${i_esc(gate.reason || '前置条件未满足')}</p>` : ''}
          ${skillsGate ? `<p class="bld-iso-note" role="alert">⚠ ${i_esc(skillsGate)}</p>` : ''}
          <p><button type="button" class="btn primary" data-docs-merge="${i_esc(v.id)}"${pf.dmBusy ? ' disabled' : (mergeReason ? ` aria-disabled="true" title="${i_esc(mergeReason)}"` : '')}>${pf.dmBusy ? '合并中…' : (dm ? '重新执行文档合并（幂等）' : '文档合并入 main')}</button>
            <span class="muted small">已合入的文档提交重试不重复执行；失败保留已完成结果，可重试。</span></p>
        </section>
      </div>`;
  }

  // REQ-20260921-014：概况页签就地编辑表单——名称 + 描述同一表单一次保存；字数计数器
  //（N / 上限）输入时由监听直接更新文本节点（不整页重渲染保焦点）；错误区承载客户端校验
  // 与保存失败原因（失败内容保留可重试）；保存中双按钮禁用防重复提交
  function renderPlanEditForm(pe) {
    const nameLen = String(pe.name ?? '').length;
    const descLen = String(pe.description ?? '').length;
    return `
        <div class="bld-plan-edit bld-edit-form" role="form" aria-label="编辑版本信息">
          <label class="field">版本名称
            <input class="bld-plan-name" id="bldPlanNameInput" type="text" value="${i_esc(pe.name)}" autocomplete="off"${pe.busy ? ' disabled' : ''}></label>
          <p class="small muted bld-plan-count" data-plan-count="name">${nameLen} / ${INFO_NAME_MAX}</p>
          <label class="field">版本描述
            <textarea class="bld-plan-desc" id="bldPlanDescInput" rows="4"${pe.busy ? ' disabled' : ''}>${i_esc(pe.description)}</textarea></label>
          <p class="small muted bld-plan-count" data-plan-count="desc">${descLen} / ${INFO_DESC_MAX}</p>
          ${pe.error ? `<p class="rel-form-err bld-plan-err" role="alert">${i_esc(pe.error)}</p>` : ''}
          <div class="bld-edit-row">
            <button type="button" class="btn small primary" id="bldPlanSave"${pe.busy ? ' disabled' : ''}>${pe.busy ? '保存中…' : '保存'}</button>
            <button type="button" class="btn small" id="bldPlanCancel"${pe.busy ? ' disabled' : ''}>取消</button>
          </div>
        </div>`;
  }

  function renderDetail(v) {
    // REQ-20261207-004 SPEC-02：版本卡片改顶部页签后，引导方向由「左侧版本」改「上方页签」
    if (!v) return '<div class="rel-detail muted">点击上方版本页签查看详情</div>';
    // BUG-20260928-005：条目锁基准——merging 与发布确认（正式发布）锁定增删 / 换 commit，
    // merged（含已推送未确认）放开（补关联后重开合并只补未合并条目）。
    const lockItems = buildActions().versionControls(v).lockItems;
    const itemsLockTitle = buildActions().versionControls(v).merging ? '合并中，条目不可增删' : '已正式发布，条目已锁定';
    const editing = state.edit && state.edit.id === v.id ? state.edit : null;
    const nameCell = editing?.field === 'name'
      ? `<div class="bld-edit-row"><input class="bld-name-input" value="${i_esc(v.name)}"><button type="button" class="btn small primary" id="bldSaveName">保存</button><button type="button" class="btn small" id="bldCancelEdit">取消</button></div>`
      : `<strong class="bld-name" title="点击编辑名称" role="button" tabindex="0">${i_esc(v.name || v.id)}</strong> ${statusChipFor(v)}`;
    const descCell = editing?.field === 'desc'
      ? `<div class="bld-edit-row"><textarea class="bld-desc-input" rows="3">${i_esc(v.description)}</textarea><button type="button" class="btn small primary" id="bldSaveDesc">保存</button><button type="button" class="btn small" id="bldCancelEdit">取消</button></div>`
      : `<span class="bld-desc" title="点击编辑描述" role="button" tabindex="0">${v.description ? i_esc(v.description) : '<span class="muted">（无描述）</span>'}</span>`;
    // REQ-20260915-003：关联条目联合列表——先对当前版本全量关联行按关键词过滤（覆盖所有页），
    // 再分页（每页 ITEMS_PAGE_SIZE）；渲染时把越界页码校正回写（数据减少回落最后有效页）。
    const searching = !!state.itemsQuery;
    const pg = itemsPageView() || paginateItems([], 1, ITEMS_PAGE_SIZE);
    // BUG-20261208-003：条目行状态徽标——全部提交均按「已包含」合并的条目显示「已包含」
    // 徽标（沿用 st-ok 现有样式），title 带判定依据（依据提交短号，未定位到时展示判定
    // 事实）；混合条目与普通合入沿用「✓」，失败沿用「✕」，失败态下已包含条目保持徽标。
    // BUG-20261209-007：全部提交均按「文档合并托管」合并的条目显示「文档随文档合并」徽标，
    // title 说明「文档部分以文档合并为准」并带依据提交短号（文档部分不参与重放比对的留痕）。
    const statusBadgeOf = (it) => {
      if (it.mergedAt && it.mergedVia === 'content') {
        const title = it.mergeBasis
          ? `内容与 main 提交 ${it.mergeBasis} 一致（冲突文件按 main 现状保留后无剩余差异）`
          : '冲突文件按 main 现状保留后无剩余差异';
        return `<span class="st st-ok" title="${i_esc(title)}">已包含</span>`;
      }
      if (it.mergedAt && it.mergedVia === 'docs-merge') {
        const title = it.mergeBasis
          ? `文档部分以文档合并为准（依据 main 提交 ${it.mergeBasis}）`
          : '文档部分以文档合并为准';
        return `<span class="st st-ok" title="${i_esc(title)}">文档随文档合并</span>`;
      }
      if (it.mergedAt) return `<span class="st st-ok" title="已合并入 main">✓</span>`;
      if (it.mergeError) return `<span class="st st-fail" title="${i_esc(it.mergeError)}">✕</span>`;
      return '';
    };
    const itemRows = pg.rows.map((it) => `
      <div class="bld-item-row" data-row-item="${i_esc(it.itemId)}">
        <span class="bld-item-id">${i_esc(it.itemId)}</span>
        <span class="bld-item-title" title="${i_esc(it.title || '')}">${i_esc(it.title || '')}</span>
        <span class="bld-item-commits" title="该条目关联的全部提交${lockItems ? `（${itemsLockTitle}）` : ''}">${commitsOf(it).map((h) => `<code class="bld-item-commit" data-i18n-skip>${i_esc(short(h))}</code>`).join('') || '暂无关联提交'}</span>
        ${statusBadgeOf(it)}
        <button type="button" class="btn small quiet bld-item-remove" data-remove-item="${i_esc(it.itemId)}" ${lockItems ? `disabled title="${itemsLockTitle}"` : 'title="移出该条目（连同全部 commit 关联）"'}>移出</button>
      </div>`).join('');
    // 计数行：搜索态显示「匹配 X / 共 Y 条」（零结果显示 0 条，不伪装成空数据），默认显示总数
    const countBar = searching || pg.total
      ? `<div class="bld-items-count small" role="status">${searching ? `匹配 ${pg.total} / 共 ${v.items.length} 条` : `共 ${pg.total} 条`}</div>`
      : '';
    // 分页条：仅在有数据时出现（零结果 / 零关联不出可翻页的虚假页数）；首末页禁用对应按钮
    const pager = pg.total ? `
          <div class="bld-items-pager" role="navigation" aria-label="关联条目分页">
            <button type="button" data-items-pg="prev"${pg.page <= 1 ? ' disabled' : ''}>上一页</button>
            <span class="bld-items-pageinfo">第 ${pg.page} / ${pg.pages} 页</span>
            <button type="button" data-items-pg="next"${pg.page >= pg.pages ? ' disabled' : ''}>下一页</button>
          </div>` : '';
    // 空态区分：零关联给添加引导；有数据但无匹配给关键词与清空入口（两种空态互斥）
    const listBody = !v.items.length
      ? '<p class="muted small">暂无条目：点「＋ 添加条目」纳入需求单 / Bug 单</p>'
      : !pg.total
        ? `<p class="muted small">没有匹配的关联条目（关键词：${i_esc(state.itemsQuery)}）</p>
          <p><button type="button" class="btn small quiet" data-items-search-clear>清空</button></p>`
        : itemRows;
    const mergeState = buildActions().versionControls(v).merging
      ? '<p class="muted small bld-merge-note">合并中，请稍候……（执行中已禁用重复触发与条目编辑）</p>'
      : buildActions().versionControls(v).failed && v.merge?.error
        ? `<p class="rel-form-err bld-merge-note" role="alert">合并失败：${i_esc(v.merge.error)}（可重试，只补未合并条目）</p>`
        : '';
    // REQ-20260920-003：右侧详情改为五步流程导航——1 概况（原「版本计划」，REQ-20260921-013
    // 更名并迁入 AI 完善，信息编辑）→ 2 关联条目与提交（原概况的关联列表）→ 3 文档编写
    // → 4 合并入 main → 5 正式发布（含原产品发布记录页签）
    // REQ-20260922-006：详情头部版本号优先取 x.y.z 字段（存量计划回退派生）；已发布追加「发布于」。
    const versionNumber = v.version || ((v.id && /^BLD-\d{8}-\d{3}$/.test(v.id)) ? v.id.replace(/^BLD-/, '') : '');
    // REQ-20260921-014：概况页签显式编辑——可见「编辑」按钮（merging 禁用 + title 文字
    // 原因），点开就地替换描述区为名称 + 描述同一表单（见 renderPlanEditForm）；与遗留
    // 行内点击编辑并存（快捷路径，见 bindCommon 绑定）。
    // BUG-20260921-016：概况内容区去冗余——删除元信息行（计划号 / 版本号 / 目标分支 /
    // 来源分支，计划号与版本号详情头部已有）与「描述」标签行；编辑态「编辑」键随表单打开
    // 让位（表单自带保存 / 取消），「AI 完善」保留原位。锁定口径不变：BUG-20260920-005
    // 基准（merging 禁用、推送完成即正式发布后禁用并说明，merged 未推送可用）+
    // REQ-20260921-014 编辑键 merging 禁用。data-ver-answer 行为标记与绑定循环保留，
    // openAnswerModal(verId) 仍按当前版本打开。
    // REQ-20261207-004 SPEC-05（2026-12-08 修订）：原概况步内容区顶部的操作行上移到详情
    // 标题栏右侧（header.rel-detail-head 内、与版本名称 / 元信息行同一栏、靠右对齐），仅
    // 「选择条目与提交」步渲染，切到其余步骤整组隐藏、切回恢复。
    const planEdit = planEditOf(v);
    const answerLocked = buildActions().versionControls(v).lockItems;
    const answerBtn = `<button type="button" class="btn small bld-ver-answer" data-ver-answer="${i_esc(v.id)}"${answerLocked ? ` disabled title="${releasedOf(v) ? '已正式发布，不允许再 AI 完善' : '合并中，请稍候……'}"` : ''} aria-label="AI 完善 ${i_esc(v.id)}"${answerLocked ? '' : ` title="复制提示词给 Agent，回答直接粘贴回本弹窗自动解析"`}>AI 完善</button>`;
    const editBtn = buildActions().versionControls(v).merging
      ? '<button type="button" class="btn small quiet" id="bldEditInfo" disabled title="版本合并中，暂不可修改">编辑</button>'
      : '<button type="button" class="btn small quiet" id="bldEditInfo" title="编辑版本名称与描述">编辑</button>';
    // REQ-20261207-004 SPEC-05：删除入口从版本卡片迁入详情标题栏操作行，排「AI 完善 → 编辑 →
    // 删除」第三位——沿用 data-ver-delete 属性、quiet 弱化样式与 aria-label「删除 <计划号>」，
    // 作用于当前选中版本；禁用口径不变（已发布只读 / merging 禁删，title 给原因），确认弹窗与
    // 执行中防重复口径不变（openDeleteConfirm → #bldDeleteGo）。页签行内不渲染任何操作入口。
    const delDisabled = buildActions().versionControls(v).deleteDisabled;
    const delBtn = `<button type="button" class="btn small quiet bld-ver-del" data-ver-delete="${i_esc(v.id)}"${delDisabled ? ` disabled title="${publishedOf(v) ? PUBLISHED_READ_ONLY : buildActions().versionControls(v).merging ? '合并中，不可删除' : '合并中，请勿重复触发'}"` : ''} aria-label="删除 ${i_esc(v.id)}"${delDisabled ? '' : ' title="删除该版本计划（需确认，删除后不可恢复）"'}>删除</button>`;
    const planActs = `<div class="bld-plan-acts">${answerBtn}${planEdit ? '' : editBtn}${delBtn}</div>`;
    const descBlock = planEdit
      ? renderPlanEditForm(planEdit)
      : `<div class="bld-desc-block">${descCell}</div>`;
    // 操作行仅在「选择条目与提交」步进标题栏（state.step 缺省即 plan，其余四步整组不渲染）
    const planHeadActs = state.step === 'plan' ? planActs : '';
    const planBody = `
        ${descBlock}
        ${publishedOf(v) ? `<p class="muted small" role="status">${i_esc(PUBLISHED_READ_ONLY)}</p>` : ''}${mergeState}`;
    const linkBody = `
        <div class="bld-items">
          <div class="bld-items-head"><strong>关联条目与 commit</strong>
            <div class="bld-items-search" role="search">
              <input type="search" id="bldItemsSearchInput" placeholder="搜单号 / 标题 / commit…" value="${i_esc(state.itemsQueryInput)}" aria-label="搜索关联条目与 commit">
              <button type="button" class="btn small" id="bldItemsSearchGo">搜索</button>
              ${state.itemsQuery ? '<button type="button" class="btn small quiet" data-items-search-clear>清空</button>' : ''}
            </div>
            <button type="button" class="btn small" id="bldAddItem" ${lockItems ? `disabled title="${itemsLockTitle}"` : ''}>＋ 添加条目</button>
          </div>
          ${countBar}
          ${listBody}
          ${pager}
        </div>`;
    let stepBody;
    if (state.step === 'docs') stepBody = renderDocsPane(v);
    else if (state.step === 'merge') stepBody = renderMergePane(v);
    else if (state.step === 'docmerge') stepBody = renderDocMergePane(v);
    else if (state.step === 'beta') stepBody = renderBetaPane(v); // REQ-20260929-004：内测步（App Store 目标六步形态）
    else if (state.step === 'release') stepBody = renderReleasePane(v); // REQ-20260929-002：发布步收敛为发布动作区 + 结果面板（推送 / 官网动作区已删除）
    // REQ-20260926-002：第一步「选择条目与提交」= 概况（信息编辑 / AI 完善）+ 条目与提交关联
    //（原 link 步内容并入；同时展示条目、去重后的提交及关联）
    else stepBody = `${planBody}${linkBody}`;
    return `
      <div class="rel-detail">
        <header class="rel-detail-head">
          <div class="bld-detail-head-main">
            <h3>${nameCell}</h3>
            <p class="muted small">${i_esc(v.id)}${versionNumber ? ` · 版本号 ${i_esc(versionNumber)}` : ''} · 更新 ${i_esc(i_fmtTime(v.updatedAt))}${v.releasedAt ? ` · 发布于 ${i_esc(i_fmtTime(v.releasedAt))}` : ''} · 阶段 ${i_esc(stageOf(v))} · ${v.items.length} 个关联单</p>
          </div>
          ${planHeadActs}
        </header>
        ${renderStepNav(v)}
        ${stepBody}
      </div>`; // REQ-20260915-003：产品发布操作区（原 bld-release-block）已迁入左侧版本卡片，详情不再重复渲染
  }

  function renderAnswerModal() {
    const a = state.answer;
    if (!a) return '';
    const v = (state.data?.versions || []).find((x) => x.id === a.verId);
    // REQ-20260913-006：解析成功后预览区为可编辑表单（名称单行 / 描述多行，预填解析值），
    // label 内以 muted「当前：<旧值>」保留对照语境；名称空即时显错并禁用「应用」
    const nameEmpty = !!a.parsed && buildActions().isNameEmpty(a.draft?.name);
    const applyDisabled = a.busy || !a.parsed || nameEmpty;
    return `
      <div class="rel-modal-wrap" id="bldAnswerWrap" role="dialog" aria-label="AI 完善">
        <div class="rel-modal">
          <h3>AI 完善（${i_esc(v?.id || '')}）</h3>
          <div class="rel-modal-body">
            <p class="muted small">上段：复制提示词交给 Agent；下段：把回答粘贴回来，解析预览后应用——全程无需关闭本弹窗。</p>
            <div class="bld-prompt-box">
              <textarea class="bld-prompt-text" rows="7" readonly>${i_esc(v ? buildPrompt(v) : '')}</textarea>
              <button type="button" class="btn small primary" id="bldCopyPrompt">复制提示词</button>
              ${a.copied ? '<span class="muted small">已复制 ✓</span>' : ''}
              <div class="bld-session-entry">${answerSessionLinksHtml()}</div>
            </div>
            <div class="bld-answer-box">
              <label class="field">Agent 回答（粘贴后点「解析并预览」）
                <textarea class="bld-answer-input" rows="5" placeholder="版本名称：…&#10;版本描述：…">${i_esc(a.text)}</textarea></label>
              ${a.error ? `<p class="rel-form-err" role="alert">${i_esc(a.error)}</p>` : ''}
              ${a.parsed ? `<div class="bld-preview bld-edit-form">
                <p class="muted small">解析结果可直接修改，点「应用」保存修改后的值</p>
                <label class="field">版本名称（当前：${i_esc(v?.name || '（空）')}）
                  <input class="bld-name-edit" type="text" value="${i_esc(a.draft?.name ?? '')}"></label>
                <p class="rel-form-err bld-name-err${nameEmpty ? '' : ' hidden'}" role="alert">版本名称不能为空</p>
                <label class="field">版本描述（当前：${i_esc(v?.description || '（空）')}）
                  <textarea class="bld-desc-edit" rows="4">${i_esc(a.draft?.description ?? '')}</textarea></label>
              </div>` : ''}
            </div>
          </div>
          <footer class="modal-foot">
            <button type="button" class="btn" id="bldAnswerClose">关闭</button>
            <button type="button" class="btn" id="bldParseBtn" ${a.busy ? 'disabled' : ''}>解析并预览</button>
            <button type="button" class="btn primary" id="bldApplyBtn"${applyDisabled ? ' disabled' : ''}${nameEmpty && !a.busy ? ' title="版本名称不能为空"' : ''}>${a.busy ? '应用中…' : '应用'}</button>
          </footer>
        </div>
      </div>`;
  }

  function renderMergeConfirm() {
    const m = state.mergeConfirm;
    if (!m) return '';
    const v = (state.data?.versions || []).find((x) => x.id === m.verId);
    if (!v) return '';
    return `
      <div class="rel-modal-wrap" id="bldMergeWrap" role="dialog" aria-label="合并入 main 确认">
        <div class="rel-modal">
          <h3>合并入 main 确认（${i_esc(v.id)}）</h3>
          <div class="rel-modal-body">
            <p>将把以下提交逐条合并入 <strong>main</strong>（--no-ff，在临时工作树执行，不影响当前分支与未提交改动）：</p>
            <ul>${v.items.map((it) => `<li>${i_esc(it.itemId)} ${commitsOf(it).map((h) => i_esc(short(h))).join(' ')} ${i_esc(it.title || '')}</li>`).join('')}</ul>
            <p class="muted small">确认即授权本合并计划；合并中不可重复触发或增删条目。</p>
          </div>
          <footer class="modal-foot">
            <button type="button" class="btn" id="bldMergeCancel">取消</button>
            <button type="button" class="btn primary" id="bldMergeGo">确认合并</button>
          </footer>
        </div>
      </div>`;
  }

  function renderPushConfirm() {
    const p = state.pushConfirm;
    if (!p) return '';
    const branches = state.branches || { local: [], remote: [] };
    const remoteNames = [...new Set((branches.remote || []).map((r) => r.split('/')[0]))];
    const hasUp = buildActions().branchHasUpstream(p.branch, branches);
    return `
      <div class="rel-modal-wrap" id="bldPushWrap" role="dialog" aria-label="推送分支确认">
        <div class="rel-modal">
          <h3>推送分支 ${i_esc(p.branch)}</h3>
          <div class="rel-modal-body">
            <label class="field">目标远端
              <select class="bld-push-remote">${(remoteNames.length ? remoteNames : ['origin']).map((r) => `<option>${i_esc(r)}</option>`).join('')}</select></label>
            <p class="muted small">${hasUp
              ? `该分支已有远端分支：本次推送将更新 origin/${i_esc(p.branch)}。`
              : '该分支尚未建立上游跟踪：首推将加 -u 建立跟踪。'}</p>
          </div>
          <footer class="modal-foot">
            <button type="button" class="btn" id="bldPushCancel">取消</button>
            <button type="button" class="btn primary" id="bldPushGo" ${state.pushBusy ? 'disabled' : ''}>确认推送</button>
          </footer>
        </div>
      </div>`;
  }

  // REQ-20260913-004 删除确认弹窗（沿用 rel-modal 居中口径）：正文列名称 / 状态 / 关联单数，
  // 按状态给差异化不可恢复提示；确认键危险主样式，执行期间（deleteBusy）双键禁用防重复触发。
  function renderDeleteConfirm() {
    const m = state.deleteConfirm;
    if (!m) return '';
    const v = (state.data?.versions || []).find((x) => x.id === m.verId);
    if (!v) return '';
    const statusHint = buildActions().versionControls(v).merged
      ? '仅删除看板版本记录，不影响已合并入 main 的提交与代码。'
      : '删除后不可恢复，关联条目与 commit 关联一并移除；条目本身可重新纳入其他版本。';
    return `
      <div class="rel-modal-wrap" id="bldDeleteWrap" role="dialog" aria-label="删除版本确认">
        <div class="rel-modal">
          <h3>删除版本（${i_esc(v.id)}）</h3>
          <div class="rel-modal-body">
            <p>版本「<strong>${i_esc(v.name || v.id)}</strong>」当前状态：${statusChipFor(v)}，共 ${v.items.length} 个关联单。</p>
            <p class="muted small">${statusHint}</p>
            <p class="muted small">此操作不可撤销，请确认后再继续。</p>
          </div>
          <footer class="modal-foot">
            <button type="button" class="btn" id="bldDeleteCancel"${state.deleteBusy ? ' disabled' : ''}>取消</button>
            <button type="button" id="bldDeleteGo"${state.deleteBusy ? ' disabled' : ''} class="btn danger">${state.deleteBusy ? '删除中…' : '确认删除'}</button>
          </footer>
        </div>
      </div>`;
  }

  // BUG-20260914-011：同步（fetch + push）成功后远端列表仍为空的确定性解释——按推送结果细分：
  // 有失败分支 → 解释推送失败并引导重试（fetch 拉到的新分支已在列表，推送可重试）；
  // 一支未推 → 本地无开发分支可推（main 由发布模块管理，不在此推送）；
  // 推送成功却仍空 → 正常不可达（推送成功远端必非空），保留 BUG-20260914-006 断言兜底时序窗口。
  function remoteSyncedEmptyHint() {
    const ls = state.lastSync || { pushed: [], failed: [] };
    if ((ls.failed || []).length) {
      return `<div class="bld-remote-hint" role="note"><strong>同步拉取已完成，但推送失败。</strong>
        <span class="small">本次推送未能完成：失败分支与原因见上方提示。可在上方「本地」分组对分支点「推送」重试，或再次点击「⟳ 和远端同步」。</span></div>`;
    }
    if (!(ls.pushed || []).length) {
      return `<div class="bld-remote-hint" role="note"><strong>远端仓库尚无任何分支（从未推送）。</strong>
        <span class="small">本次同步未推送任何分支：没有可推送的开发分支；main 必须通过发布流程推送。</span></div>`;
    }
    return `<div class="bld-remote-hint" role="note"><strong>远端仓库尚无任何分支（从未推送）。</strong>
      <span class="small">刚才的同步已成功——列表仍为空说明远端仓库本身就是空的。可在上方「本地」分组对分支点「推送」，首推将建立上游跟踪。</span></div>`;
  }

  function renderBranchesPane() {
    if (!state.data?.isRepo) {
      return `<div class="rel-empty"><h3>当前项目不是 git 仓库</h3>
        <p class="muted">分支浏览与同步需要 git 仓库：可在终端执行 git init，或经 <code>atb init</code> 初始化项目（设置模块「Git 工作流」亦有初始化入口）。</p></div>`;
    }
    const b = state.branches;
    let list = '';
    if (state.branchesPhase === 'loading' || !b) {
      list = '<p class="muted">加载分支中…</p>';
    } else if (state.branchesPhase === 'error') {
      list = `<p class="rel-form-err" role="alert">分支读取失败：${i_esc(state.branchesError || '')} <button type="button" class="btn small" id="bldBranchRetry">重试</button></p>`;
    } else {
      const remotes = b.remotes || [];
      // BUG-20260914-006：同步成功后仍为空 ⇒ 远端仓库确实为空——本地分支「推送」高亮为出路。
      const pushAttn = remotes.length > 0 && state.remoteSynced && (b.remote || []).length === 0;
      const cur = b.current ? `<div class="bld-branch bld-cur" data-branch="${i_esc(b.current)}" role="button" tabindex="0"><strong>${i_esc(b.current)}</strong> <span class="st st-run">当前</span></div>` : '';
      // BUG-20260914-018：main 行不再渲染「通过发布流程推送」说明徽标（用户要求删掉该文字，
      // 亦不新增任何替代说明）；main 既不随「和远端同步」推送（BUG-20260914-011），推送按钮也已按
      // BUG-20260914-012 去除，行上仅保留分支名，行点击查看提交记录语义不变。
      const local = (b.local || []).filter((x) => x !== b.current).map((x) => `
        <div class="bld-branch" data-branch="${i_esc(x)}" role="button" tabindex="0"><span>${i_esc(x)}</span>${x === 'main' ? '' : `
          <button type="button" class="btn small quiet bld-push${pushAttn ? ' attn' : ''}" data-push="${i_esc(x)}" title="推送到远端">推送</button>`}</div>`).join('');
      const remote = (b.remote || []).map((x) => `<div class="bld-branch bld-remote" data-branch="${i_esc(x)}" role="button" tabindex="0"><span>${i_esc(x)}</span></div>`).join('');
      // BUG-20260914-006：远端空态三分支——未配置远端保持既有文案（范围外）；
      // 已配置远端未同步 → 解释成因并引导同步；本会话同步成功后仍为空 → 按 BUG-20260914-011
      // 的推送结果细分（同步含推送后「推送成功 ⇒ 远端必非空」，见 remoteSyncedEmptyHint）。
      const remoteEmpty = !remotes.length
        ? '<p class="muted small">（无远端分支：先「和远端同步」或推送本地分支）</p>'
        : state.remoteSynced
          ? remoteSyncedEmptyHint()
          : '<p class="muted small">本地无远端跟踪分支：尚未与远端同步，可点上方「⟳ 和远端同步」拉取并推送；若同步后仍为空，说明推送未成功或远端仓库尚无任何分支（从未推送），可在上方「本地」分组推送分支。</p>';
      // BUG-20260914-003：本地有分支但缺 main 时给出可解释提示（与「合并入 main」
      // precheckMerge「main 分支不存在」报错口径一致），引导经设置页 Git 工作流幂等补建。
      // 空仓库（无任何本地分支 = 尚无提交、无补建基点）不出提示。
      // REQ-20260916-005：主分支按解析结果判定（/api/build/branches 的 mainBranch 字段；
      // 旧载荷无该字段时回退「local 含 main」推断）——仅 master 的历史仓库主分支已解析
      // 为 master，不再显示「本地缺少 main」误导提示。
      const locals = b.local || [];
      const mainBranch = b.mainBranch || (locals.includes('main') ? 'main' : null);
      const mainMissing = locals.length > 0 && !mainBranch;
      const mainHint = mainMissing
        ? `<p class="bld-main-hint" role="note">⚠ 本地缺少 main 分支：版本计划「合并入 main」将报「main 分支不存在」。可到「设置 → Git 工作流」执行初始化（幂等，将在首个提交上补建 main，不推送远端）。</p>`
        : '';
      list = `
        <div class="bld-branch-group"><div class="bld-group-head">本地</div>${cur}${local || '<p class="muted small">（无其他本地分支）</p>'}${mainHint}</div>
        <div class="bld-branch-group"><div class="bld-group-head">远端</div>${remote || remoteEmpty}</div>`;
    }
    const log = state.logBranch ? (() => {
      // REQ-20260914-002：搜索执行中指示与默认加载同范式（防重复：输入框与按钮随 loading 禁用）
      if (state.logPhase === 'loading') return `<p class="muted">${state.logQuery ? '搜索中…' : '加载提交记录中…'}</p>`;
      if (state.logPhase === 'error') return `<p class="rel-form-err" role="alert">提交记录读取失败：${i_esc(state.logError || '')}</p>`;
      const commits = state.branchLog?.commits || [];
      const inSearch = !!state.logQuery;
      // REQ-20260914-002：无命中空态（与「该分支暂无提交」区分；一键清除回默认列表）。
      // REQ-20260921-002：highlight 模式数据集不变（无命中仍显示全量 + 「高亮 0 处」计数），
      // 空集仅出现在 filter（闭包保留集空 = 无匹配）或默认列表。
      if (inSearch && !commits.length && !state.logError && state.branchLog?.mode !== 'highlight') {
        return `<p class="muted small">没有匹配的提交（关键词：${i_esc(state.logQuery)}）</p>
          <p><button type="button" class="btn small quiet" data-log-search-clear>清除</button></p>`;
      }
      if (!commits.length) return '<p class="muted small">该分支暂无提交</p>';
      // BUG-20260914-009：分页展示全部提交（替代 50 条静默截断）——翻页失败保留旧内容时
      // 在列表上方显示行内错误 + 重试（重发失败时的目标页）
      const errBar = state.logError ? `<p class="rel-form-err" role="alert">提交记录读取失败：${i_esc(state.logError)} <button type="button" class="btn small" id="bldLogRetry">重试</button></p>` : '';
      // REQ-20260921-002：双模式计数行——仅在展示数据与当前关键词一致时显示（翻页失败保留旧
      // 内容时不误报计数）；highlight = 命中处数（数据集为全量分页）；filter = 匹配数与
      // 保留集（匹配 ∪ 祖先闭包）/全量数。
      const countBar = inSearch && state.branchLog?.query === state.logQuery && !state.logError
        ? (state.branchLog?.mode === 'highlight'
          ? `<div class="bld-log-count small" role="status">高亮 ${Number(state.branchLog.matchedTotal ?? 0)} 处匹配（message / 分支名 / tag）</div>`
          : `<div class="bld-log-count small" role="status">匹配 ${Number(state.branchLog?.matchedTotal ?? 0)} 条 · 保留 ${Number(state.branchLog?.total ?? 0)}/${Number(state.branchLog?.allTotal ?? state.branchLog?.total ?? 0)} 条（含祖先，泳道连通）</div>`)
        : '';
      // BUG-20260920-002：双支并集上下文——载荷含 heads（≥2 支本地头）即双支模式（渲染按载荷
      // 驱动；BUG-20260921-008 起服务端所有分支一律单支口径、不再下发 heads / mergeBase /
      // side，本分支仅作载荷兼容保留）；分支名标签（gitgraph refs / 降级列表徽标）与 side 稳定配色。
      const heads = Array.isArray(state.branchLog?.heads) ? state.branchLog.heads.filter((x) => x && x.name && x.hash) : [];
      const dual = heads.length >= 2;
      const mergeBase = state.branchLog?.mergeBase || null;
      // 并集提示：双支模式常驻说明（真实分支名插值，含未合并提交口径）
      const unionHint = dual
        ? `<div class="bld-log-union muted small" role="note">并集视图：同时显示 ${i_esc(heads[0].name)} 与 ${i_esc(heads[1].name)} 的提交（含未合并提交）</div>`
        : '';
      // REQ-20260921-002：选中详情区（click 切换选中，树路径与降级列表同口径）——父提交清单
      // 如实列出（页外父也展示短 hash）；合并提交附「合并 · N 父提交」；双支 merge-base 标注。
      const selCommit = state.logSelected ? commits.find((c) => c.hash === state.logSelected) : null;
      const detail = selCommit ? (() => {
        const parents = Array.isArray(selCommit.parents) ? selCommit.parents : [];
        const parentsPart = parents.length
          ? `<span>父提交：</span>${parents.map((p) => `<code>${i_esc(short(p))}</code>`).join(' ')}`
          : '<span>无父提交（根提交）</span>';
        const mergePart = parents.length >= 2 ? ` <span class="bld-merge-tag">合并 · ${parents.length} 父提交</span>` : '';
        const mbPart = dual && mergeBase && selCommit.hash === mergeBase
          ? ' <span class="bld-branch-tag bt-mb" title="main 与 dev 的汇聚点（merge-base）">main ∩ dev 汇聚点</span>'
          : '';
        return `<div class="bld-log-detail" id="bldLogDetail" role="status"><code>${i_esc(selCommit.short || selCommit.hash.slice(0, 8))}</code> ${i_esc(selCommit.subject)}；${parentsPart}${mergePart}${mbPart}</div>`;
      })() : '';
      // REQ-20260921-002：提交树——vendor @gitgraph/js 在位时空容器（bindCommon 后 mountTree
      // 画树：泳道 / 圆点 / 分支合并曲线 / 分支名与 tag 标签 / message + 短 hash，浅深色跟随
      // 系统）；vendor 加载失败降级行式列表（保底可读可交互）。
      const hasGG = typeof window !== 'undefined' && !!window.GitgraphJS;
      const treeBox = `<div class="bld-tree" id="bldTreeBox" role="list">${hasGG ? '' : fallbackTreeHtml(commits)}</div>`;
      const total = Number(state.branchLog?.total ?? commits.length);
      // 页边界延续提示：本页未到分支历史末尾时，最老行的父提交必在后续页（父提交恒更旧）——
      // 提示轨道继续，不把页边界提交画成根。
      const boundary = !inSearch && Number(state.branchLog?.offset ?? 0) + commits.length < total
        ? '<div class="bld-log-eof muted small" role="note">父提交在后续页，轨道继续；此处不是历史起点。</div>'
        : '';
      const size = state.logPageSize;
      const pages = Math.max(1, Math.ceil(total / size));
      const page = Math.min(Math.max(1, state.logPage), pages);
      const start = (page - 1) * size;
      // 末页反馈按展示数据自身模式选词（搜索态 = 匹配 / 默认 = 提交）
      const eof = page === pages
        ? (state.branchLog?.query
          ? `<div class="bld-log-eof muted small" role="note">已到末尾 · 共 ${total} 条匹配</div>`
          : `<div class="bld-log-eof muted small" role="note">已到末尾 · 共 ${total} 条提交（可翻至分支首个提交）</div>`)
        : '';
      return errBar + countBar + unionHint + detail + treeBox + boundary + eof + logPagerHtml(page, pages, size, total);
    })() : '<div class="rel-detail muted">点击左侧分支查看提交记录</div>';
    // REQ-20260914-002：搜索控件——关键词输入 + 搜索触发 + 清除入口；执行中禁用防重复触发；
    // 清除入口仅在已有生效关键词时出现（无匹配空态内另有同口径入口）。
    // BUG-20260914-016：搜索控件并入 bld-log-head 头部行（与分支名同一行），
    // 不再在头部行下方独占一行；搜索行为与状态反馈口径不变。
    // REQ-20260921-002：双模式 radio（高亮定位 / 过滤（保留祖先））——默认高亮定位，
    // 模式为视图偏好（切分支不重置）；搜索范围 message / 分支名 / tag / 作者 / hash。
    const searchRow = state.logBranch ? `
          <div class="bld-log-search" role="search">
            <input type="search" id="bldLogSearchInput" placeholder="搜 message / 分支 / tag / 作者 / hash…" value="${i_esc(state.logQueryInput)}" aria-label="搜索提交记录"${state.logPhase === 'loading' ? ' disabled' : ''}>
            <span class="bld-log-modes" role="radiogroup" aria-label="搜索模式">
              <label class="bld-log-mode"><input type="radio" name="logSearchMode" value="highlight" data-log-mode="highlight"${state.logSearchMode !== 'filter' ? ' checked' : ''}${state.logPhase === 'loading' ? ' disabled' : ''}>高亮定位</label>
              <label class="bld-log-mode"><input type="radio" name="logSearchMode" value="filter" data-log-mode="filter"${state.logSearchMode === 'filter' ? ' checked' : ''}${state.logPhase === 'loading' ? ' disabled' : ''}>过滤（保留祖先）</label>
            </span>
            <button type="button" class="btn small" id="bldLogSearchGo"${state.logPhase === 'loading' ? ' disabled' : ''}>${state.logPhase === 'loading' ? '搜索中…' : '搜索'}</button>
            ${state.logQuery ? '<button type="button" class="btn small quiet" data-log-search-clear>清除</button>' : ''}
          </div>` : '';
    return `
      <div class="rel-split bld-branch-split">
        <div class="rel-list" aria-label="分支列表">
          <div class="bld-branch-tools">
            <button type="button" class="btn small" id="bldFetchBtn" ${state.syncBusy ? 'disabled' : ''} title="fetch --all --prune 拉取远端，再推送本地开发分支（main 除外）：确保本地与远端一致">${state.syncBusy ? '同步中…' : '⟳ 和远端同步'}</button>
            <button type="button" class="btn small quiet" id="bldBranchRefresh">刷新</button>
          </div>
          <p class="bld-sync-note" role="note">同步仅推送 main 以外的本地分支；main 必须通过发布流程推送。</p>
          ${list}
        </div>
        <div class="rel-detail" aria-label="提交记录">
          <div class="bld-log-head"><strong>${i_esc(state.logBranch || '提交记录')}</strong>${searchRow}
            ${state.logBranch ? '<button type="button" class="btn small quiet" id="bldLogRefresh">刷新</button>' : ''}</div>
          ${log}
        </div>
      </div>`;
  }

  // syncModalDrafts=false 供 parseAnswerPreview 跳过草稿回同步（解析结果刚写入 state，
  // 旧 DOM 输入值不应覆盖预填值）；其余调用方默认 true——重渲染前把弹窗内未保存的
  // 回答草稿与回填编辑值写回 state，防止后台刷新冲掉用户输入（REQ-20260913-006）；
  // BUG-20260925-006：审查对话框只读化后无编辑草稿，不再回同步（二次编辑弹窗草稿由
  // pf.edit.content 承载，input 即回写）
  function render(syncModalDrafts = true) {
    const view = $('#buildView');
    if (!view) return;
    if (syncModalDrafts && state.rendered) {
      syncAnswerDraft();
      syncPlanEditDraft(); // REQ-20260921-014：概况页签编辑草稿回同步（防后台重渲染冲掉输入）
    }
    if (state.phase === 'loading') {
      view.innerHTML = '<div class="rel-loading muted">加载发布模块…</div>';
      state.rendered = true;
      return;
    }
    if (state.phase === 'error') {
      view.innerHTML = `<div class="rel-error"><p>发布模块读取失败：${i_esc(state.error || '')}</p>
        <button type="button" class="btn" id="bldRetryLoad">重试</button></div>`;
      bindCommon(view);
      state.rendered = true;
      return;
    }
    const d = state.data;
    // REQ-20261207-004 SPEC-01：左缘竖向导航（沿用需求模块左缘状态栏的 .filter-chip chips 形态，
    // 竖排直排文字）替代原顶部水平页签行；data-bld-tab 属性与 active 高亮语义不变。
    const rail = `<nav class="bld-rail" aria-label="发布模块导航">${TABS.map(([k, label]) => `<button type="button" class="filter-chip${state.tab === k ? ' active' : ''}" data-bld-tab="${k}">${label}</button>`).join('')}</nav>`;
    let body = '';
    if (state.tab === 'branches') {
      // 分支浏览（renderBranchesPane 自带非 git 引导空态「分支浏览与同步需要 git 仓库…」，
      // SPEC-06 左缘导航切换在非 git 世界同样生效）
      body = renderBranchesPane();
    } else if (!d?.isRepo) {
      // 非 git 仓库：版本计划同样受不可用（创建 / 合并均需 git），给统一引导空态；
      // SPEC-06：左缘导航仍在，内容区不渲染版本页签行、「更多」与「＋ 新建版本」。
      body = `<div class="rel-empty"><h3>当前项目不是 git 仓库</h3>
        <p class="muted">发布模块基于 git（版本计划合并入 main、分支浏览与同步）：可在终端执行 git init，或经 <code>atb init</code> 初始化项目（设置模块「Git 工作流」亦有初始化入口）。</p></div>`;
    } else {
      // REQ-20261207-004 SPEC-02：版本计划改「顶部版本页签行 + 下方全宽详情」（原左卡片列表
      // + 右详情分栏退场）；「＋ 新建版本」随页签行右端工具区渲染（见 renderVersionTabsBar）。
      body = `${renderVersionTabsBar()}${renderDetail(selVersion())}`;
    }
    // BUG-20260925-001：重建前记忆校对建议列表滚动位置（重建后 applyChkScrollAfterRender 恢复 / 锚定）
    const chkScrollSaved = captureChkScroll(view);
    view.innerHTML = `
      <div class="bld-layout">${rail}<div class="bld-content">${body}</div></div>
      ${d?.isRepo ? renderPanel(state.createPanel, '新建版本', '仅待测试中已合入且未纳入任何版本的需求单 / Bug 单可纳入版本；勾选条目即整组自动关联其全部提交', 'bldCreateBtn', '创建版本计划') : ''}
      ${d?.isRepo ? renderPanel(state.addPanel, '添加条目', '仅待测试中已合入且未纳入任何版本的需求单 / Bug 单可加入本版本（已纳入版本的条目不再出现）；勾选条目即整组自动关联其全部提交', 'bldAddSubmit', '添加所选条目') : ''}
      ${renderAnswerModal()}
      ${renderMergeConfirm()}
      ${renderPushConfirm()}
      ${renderDeleteConfirm()}
      ${renderPublishConfirm()}
      ${renderReviewModal(selVersion())}
      ${renderLicenseModal(selVersion())}
      ${renderSecondaryEditModal(selVersion())}`;
    lockPublishedControls(view);
    bindCommon(view);
    // BUG-20260925-001：校对建议列表滚动位置恢复 / 刚操作条目锚定（轮询等被动重渲染不打断）
    applyChkScrollAfterRender(view, chkScrollSaved);
    state.rendered = true;
    ensureMainTestTick(); // REQ-20261201-009：main 全量测试进行中时按最新状态重启秒级进度刷新
  }

  const PUBLISHED_READ_ONLY = '已发布，版本计划仅可查看；如需调整请新建版本';
  const publishedOf = (...args) => buildActions().publishedOf(...args);
  function blockPublished(v) {
    return buildActions().blockPublished(...arguments);
  }
  // 修改入口集中列举；导航、搜索、复制、关闭与新建其他版本保持可用。
  const VERSION_WRITE_CONTROLS = [
    '.bld-edit-editor', '.bld-name-edit', '.bld-desc-edit', '.bld-name', '.bld-desc', '.bld-name-input', '.bld-desc-input', '.bld-plan-name', '.bld-plan-desc',
    '#bldEditInfo', '#bldPlanSave', '#bldSaveName', '#bldSaveDesc', '#bldApplyBtn', '#bldAddItem', '#bldAddSubmit',
    '[data-ver-answer]', '[data-ver-merge]', '[data-ver-delete]', '[data-remove-item]', '[data-commit-item]',
    '#bldMergeGo', '#bldDeleteGo', '[data-docs-merge]', '[data-pf-edit]', '[data-pf-langs]',
    '[data-pf-summary]', '[data-pf-translate]', '[data-pf-proofstep]', '[data-pf-commit]', '[data-pf-skillscheck]',
    '[data-skc-accept]', '[data-skc-reject]', '[data-skc-accept-all]', '[data-skc-retry]',
    '[data-doc-add-open]', '[data-doc-add-confirm]', '[data-doc-rm]', '[data-review-approve]',
    '[data-chk-edit]', '[data-chk-accept]', '[data-chk-reject]', '[data-chk-retry]', '[data-edit-save]', '[data-edit-keep]',
    '[data-edit-mode="edit"]', '[data-license-confirm]', '[data-license-skip]',
    '[data-rel-publish]', '[data-rel-retry-publish]', '#bldRelGo', '#bldRelQuery', '[data-rel-query]',
    '[data-beta-push]', '[data-beta-complete]', '[data-sf-run]', '#bldBetaConfirmGo',
    '[data-beta-fixcap]', '#bldBetaFixGo', '[data-beta-rebuild]', '#bldBetaRebuildGo',
  ].join(',');
  function controlVersion(i_el) {
    const card = i_el.closest?.('[data-ver-id]');
    if (card) return findVersion(card.dataset.verId);
    if (i_el.closest?.('#bldDeleteWrap')) return findVersion(state.deleteConfirm?.verId);
    if (i_el.closest?.('#bldMergeWrap')) return findVersion(state.mergeConfirm?.verId);
    if (i_el.closest?.('#bldAnswerWrap')) return findVersion(state.answer?.verId);
    if (i_el.closest?.('#bldPublishWrap')) return findVersion(state.releaseFlow?.verId);
    return selVersion();
  }
  // REQ-20261201-010（SPEC-05-1 / 05-2）：版本已是「已发布」而 npm 一步失败 / 待核对时，发布页签的
  //「重试」「查询版本」与它们带起的确认弹窗不受已发布只读锁限制——重试只续跑 npm 一步（重新
  // 检查、再次确认，不跳过确认）。其余已发布版本的写操作照旧锁定。
  function npmResumeControl(i_el, v) {
    return !!v && buildActions().npmResumable(v)
      && !!i_el.matches?.('[data-rel-retry-publish], [data-rel-query], #bldRelGo, #bldRelQuery, #bldRelCancel, #bldRelBack, #bldRelVersion');
  }
  function stopPublishedEvent(e) {
    const i_el = e.target?.closest?.(VERSION_WRITE_CONTROLS);
    if (!i_el || !publishedOf(controlVersion(i_el))) return;
    if (npmResumeControl(i_el, controlVersion(i_el))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  function lockPublishedControls(view) {
    for (const i_el of view.querySelectorAll(VERSION_WRITE_CONTROLS)) {
      if (!publishedOf(controlVersion(i_el))) continue;
      if (npmResumeControl(i_el, controlVersion(i_el))) continue;
      i_el.disabled = true;
      i_el.setAttribute('aria-disabled', 'true');
      i_el.setAttribute('title', PUBLISHED_READ_ONLY);
      i_el.removeAttribute?.('contenteditable');
      if (i_el.matches?.('.bld-name, .bld-desc')) { i_el.style.cursor = 'default'; i_el.tabIndex = -1; }
    }
    // 捕获阶段再读实时状态，阻止键盘及手动派发事件穿透禁用控件。
    for (const type of ['click', 'keydown', 'change', 'input']) {
      view.removeEventListener?.(type, stopPublishedEvent, true);
      view.addEventListener(type, stopPublishedEvent, true);
    }
  }

  function bindCommon(view) {
    const q = (s) => view.querySelector(s);
    q('#bldRetryLoad')?.addEventListener('click', () => refresh());
    // 子页签
    for (const i_el of view.querySelectorAll('[data-bld-tab]')) {
      i_el.addEventListener('click', () => setTab(i_el.dataset.bldTab));
    }
    // 版本页签行（REQ-20261207-004 SPEC-02/03：原左侧卡片列表改顶部页签行）——点页签切换选中
    //（selectVersion 统一口径，REQ-20260915-003：清关联列表搜索回第一页）；点「更多」一次性
    // 展开全部剩余页签；工具区「＋ 新建版本」另有绑定（openCreatePanel），不在此处理。
    q('.bld-ver-tabs')?.addEventListener('click', (e) => {
      if (e.target?.closest?.('#bldMoreVers')) {
        buildActions().expandVersions();
        return;
      }
      const tab = e.target?.closest?.('[data-ver-id]');
      if (tab?.dataset?.verId) {
        selectVersion(tab.dataset.verId);
        render();
        window.dispatchEvent?.(new CustomEvent('atb:build-state'));
      }
    });
    // 详情
    q('#bldNewBtn')?.addEventListener('click', openCreatePanel);
    q('.bld-name')?.addEventListener('click', () => {
      const v = selVersion();
      if (!v) return;
      // REQ-20260921-014：概况页签编辑表单已开时聚焦表单名称字段（两编辑入口互斥不叠开）
      if (state.planEdit) { try { $('#bldPlanNameInput')?.focus(); } catch (error) { console.debug('build：表单名称输入框聚焦失败（测试环境无 DOM focus），忽略', error); } return; }
      // REQ-20260921-014：merging 锁定口径与显式入口一致——不进编辑，toast 文字原因
      if (buildActions().versionControls(v).merging) { i_toast('版本合并中，暂不可修改', true); return; }
      buildActions().beginInlineEdit('name');
    });
    q('.bld-desc')?.addEventListener('click', () => {
      const v = selVersion();
      if (!v) return;
      if (state.planEdit) return; // 表单打开时描述块已替换为表单，此路径仅防御
      if (buildActions().versionControls(v).merging) { i_toast('版本合并中，暂不可修改', true); return; }
      buildActions().beginInlineEdit('desc');
    });
    q('#bldSaveName')?.addEventListener('click', () => { const v = selVersion(); const val = q('.bld-name-input')?.value; buildActions().submitInlineEdit('name', val); });
    q('#bldSaveDesc')?.addEventListener('click', () => { const v = selVersion(); const val = q('.bld-desc-input')?.value; buildActions().submitInlineEdit('desc', val); });
    q('#bldCancelEdit')?.addEventListener('click', () => { buildActions().cancelInlineEdit(); });
    // REQ-20260921-014：概况页签显式编辑（名称 + 描述同一表单，一次保存）
    q('#bldEditInfo')?.addEventListener('click', openPlanEdit);
    // submitPlanEdit(input) 的 input 形参只供测试直调带值；点击事件不得透传（Event 无
    // name/description，会把编辑草稿覆盖成空导致「版本名称不能为空」假错），无参走表单同步
    q('#bldPlanSave')?.addEventListener('click', () => submitPlanEdit());
    q('#bldPlanCancel')?.addEventListener('click', cancelPlanEdit);
    const planNameInput = q('.bld-plan-name');
    planNameInput?.addEventListener('input', () => {
      const pe = state.planEdit;
      if (!pe) return;
      buildActions().updatePlanDraft({ name: planNameInput.value }); // 草稿即时回写：重渲染不丢输入
      const c = q('[data-plan-count="name"]');
      if (c) c.textContent = `${String(pe.name ?? '').length} / ${INFO_NAME_MAX}`; // 计数直改文本节点，不整页重渲染保焦点
    });
    planNameInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitPlanEdit(); });
    const planDescInput = q('.bld-plan-desc');
    planDescInput?.addEventListener('input', () => {
      const pe = state.planEdit;
      if (!pe) return;
      buildActions().updatePlanDraft({ description: planDescInput.value });
      const c = q('[data-plan-count="desc"]');
      if (c) c.textContent = `${String(pe.description ?? '').length} / ${INFO_DESC_MAX}`;
    });
    // 条目增删与 commit 换选（REQ-20260915-003：行来自过滤分页后的当前页，data-* 均绑定真实条目 ID）
    q('#bldAddItem')?.addEventListener('click', openAddPanel);
    for (const i_el of view.querySelectorAll('[data-remove-item]')) {
      i_el.addEventListener('click', () => itemAction('remove', { itemIds: [i_el.dataset.removeItem] }));
    }
    for (const i_el of view.querySelectorAll('[data-commit-item]')) {
      i_el.addEventListener('change', () => itemAction('commit', { itemId: i_el.dataset.commitItem, commit: i_el.value }));
    }
    // REQ-20260915-003：关联条目联合列表搜索与分页——草稿随输入回写（防重渲染丢字）、
    // 回车 / 按钮提交、一键清除（头部行与无匹配空态共用 data-items-search-clear 口径）、翻页
    const itemsSearchInput = q('#bldItemsSearchInput');
    itemsSearchInput?.addEventListener('input', () => { buildActions().setItemsQueryInput(itemsSearchInput.value); });
    itemsSearchInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitItemsSearch(); });
    q('#bldItemsSearchGo')?.addEventListener('click', submitItemsSearch);
    for (const i_el of view.querySelectorAll('[data-items-search-clear]')) {
      i_el.addEventListener('click', clearItemsSearch);
    }
    for (const i_el of view.querySelectorAll('[data-items-pg]')) {
      i_el.addEventListener('click', () => {
        const a = i_el.dataset.itemsPg;
        if (a === 'prev') gotoItemsPage(state.itemsPage - 1);
        else if (a === 'next') gotoItemsPage(state.itemsPage + 1);
        else gotoItemsPage(Number(a));
      });
    }
    // 行内操作绑定（REQ-20261207-004：原「卡片行内操作」随卡片迁详情——AI 完善与删除在概况步
    // 操作行按当前选中版本绑定，data-ver-* 值即版本号，合并入口在「挑选合并」步）
    for (const i_el of view.querySelectorAll('[data-ver-answer]')) {
      i_el.addEventListener('click', () => openAnswerModal(i_el.dataset.verAnswer));
    }
    for (const i_el of view.querySelectorAll('[data-ver-merge]')) {
      i_el.addEventListener('click', () => openMergeConfirm(i_el.dataset.verMerge));
    }
    // REQ-20260913-004 删除确认（REQ-20261207-004 起入口在详情概况步操作行，按当前选中版本打开；
    // 遮罩点击关闭，执行中不关防误触）
    for (const i_el of view.querySelectorAll('[data-ver-delete]')) {
      i_el.addEventListener('click', () => openDeleteConfirm(i_el.dataset.verDelete));
    }
    q('#bldDeleteCancel')?.addEventListener('click', () => {
      if (state.deleteBusy) return;
      buildActions().closeConfirmation('delete');
    });
    q('#bldDeleteGo')?.addEventListener('click', doDelete);
    q('#bldDeleteWrap')?.addEventListener('click', (e) => {
      if (state.deleteBusy || e.target !== e.currentTarget) return;
      buildActions().closeConfirmation('delete');
    });
    // 回填弹窗（同一弹窗内完成复制 → 粘贴 → 解析 → 编辑 → 应用）
    q('#bldCopyPrompt')?.addEventListener('click', copyPrompt);
    q('#bldParseBtn')?.addEventListener('click', parseAnswerPreview);
    // applyParsed(input) 的 input 形参只供测试直调带值；点击事件不得透传（Event 无
    // name/description，会把回填草稿覆盖成空导致永远走「版本名称不能为空」不发保存）
    q('#bldApplyBtn')?.addEventListener('click', () => applyParsed());
    // REQ-20260913-006：回填编辑表单输入即时校验（名称空显错禁用应用；描述无即时校验）
    q('.bld-name-edit')?.addEventListener('input', onAnswerEditInput);
    q('.bld-desc-edit')?.addEventListener('input', onAnswerEditInput);
    q('#bldAnswerClose')?.addEventListener('click', () => { buildActions().closeAnswer(); });
    // BUG-20260913-005：弹窗内「去新建 XX 会话」——守卫与点击口径同任务面板
    // （未选项目 / 未检测到 → 仅 toast 说明，不复制不导航；守卫通过后先复制本弹窗提示词后跳深链）。
    // 单一触发路径（preventDefault 后统一按最新 state.project 构造深链），键盘 Enter 同路径。
    for (const i_el of view.querySelectorAll('[data-bld-new-session]')) {
      i_el.addEventListener('click', (ev) => {
        ev?.preventDefault?.();
        const agent = i_el.dataset.bldNewSession;
        const url = buildActions().newSessionTarget(agent);
        if (!url) return;
        copyPromptAndOpenSession(agent, url); // fire-and-forget：先复制后跳转（含失败/空态 toast）
      });
    }
    // 探测失败后的「重新检测」（force 绕过 failed 防重，探测结束自动刷出结果）
    q('[data-bld-ws-retry]')?.addEventListener('click', (ev) => { ev?.preventDefault?.(); i_refreshWorkspaceApps(true); });
    // 合并确认
    q('#bldMergeCancel')?.addEventListener('click', () => { buildActions().closeConfirmation('merge'); });
    q('#bldMergeGo')?.addEventListener('click', doMerge);
    // 新建 / 添加面板
    q('#bldPanelClose')?.addEventListener('click', () => { buildActions().closeConfirmation('panels'); });
    q('#bldPanelMask')?.addEventListener('click', () => { buildActions().closeConfirmation('panels'); });
    q('#bldPanelRetry')?.addEventListener('click', () => { buildActions().retryCandidatePanel(); });
    q('#bldCreateBtn')?.addEventListener('click', submitCreate);
    q('#bldAddSubmit')?.addEventListener('click', submitAdd);
    // BUG-20260914-002：pickAll 内部统一渲染，全选与全不选即时同步，两个面板共用。
    q('#bldPickAll')?.addEventListener('click', () => {
      const key = buildActions().currentPanelKey();
      pickAll(key, true);
    });
    q('#bldPickNone')?.addEventListener('click', () => {
      const key = buildActions().currentPanelKey();
      pickAll(key, false);
    });
    for (const i_el of view.querySelectorAll('[data-pick]')) {
      i_el.addEventListener('change', () => pickItem(i_el.dataset.pick, i_el.dataset.item, i_el.checked));
    }
    // REQ-20261211-007 SC-5：特性开关提示区——勾选状态集合驱动（含去掉按钮可用态），点击
    // 「创建去掉开关需求」一键创建去掉单（未勾选时按钮已禁用，双保险再校验一次）。
    for (const i_el of view.querySelectorAll('[data-flag-check]')) {
      i_el.addEventListener('change', () => toggleFlagPick(i_el.value, i_el.checked));
    }
    q('#buildView [data-flag-remove]')?.addEventListener('click', () => createRemoveFlagItem());
    // REQ-20260927-002：宽口径命中折叠行展开 / 收起（只读；关联提交不再有逐个选择控件，
    // 旧 [data-panel] commit 下拉 change 绑定随之移除）
    for (const i_el of view.querySelectorAll('[data-broad-toggle]')) {
      i_el.addEventListener('click', () => toggleBroadHits(i_el.dataset.broadToggle, i_el.dataset.item));
    }
    const nameInput = q('#bldNewName');
    nameInput?.addEventListener('input', () => { buildActions().updateCreateDraft({ name: nameInput.value }); });
    // REQ-20260922-006：版本号输入（x.y.z，预填建议值可改；空则服务端自动分配）
    const versionInput = q('#bldNewVersion');
    versionInput?.addEventListener('input', () => { buildActions().updateCreateDraft({ version: versionInput.value }); });
    // 分支浏览
    q('#bldFetchBtn')?.addEventListener('click', doSync);
    q('#bldBranchRefresh')?.addEventListener('click', loadBranches);
    q('#bldBranchRetry')?.addEventListener('click', loadBranches);
    // BUG-20260914-009：刷新=重新加载当前页；翻页失败重试重发目标页
    q('#bldLogRefresh')?.addEventListener('click', () => state.logBranch && loadLog(state.logPage));
    q('#bldLogRetry')?.addEventListener('click', retryLogPage);
    q('#bldLogSize')?.addEventListener('change', (e) => setLogPageSize(Number(e.target?.value)));
    // REQ-20260914-002：提交搜索——草稿随输入回写（防重渲染丢字）、回车 / 按钮提交、
    // 一键清除（搜索行与无匹配空态共用 data-log-search-clear 口径）
    const searchInput = q('#bldLogSearchInput');
    searchInput?.addEventListener('input', () => { buildActions().updateLogQueryInput(searchInput.value); });
    searchInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitLogSearch(); });
    q('#bldLogSearchGo')?.addEventListener('click', submitLogSearch);
    for (const i_el of view.querySelectorAll('[data-log-search-clear]')) {
      i_el.addEventListener('click', clearLogSearch);
    }
    // REQ-20260921-002：搜索模式 radio（highlight / filter）——切模式带词重查；树挂载在
    // 全部行绑定之后（渲染后置，容器内容替换为 gitgraph 树）
    for (const i_el of view.querySelectorAll('[data-log-mode]')) {
      i_el.addEventListener('change', () => setLogSearchMode(i_el.dataset.logMode));
    }
    mountTree(view);
    // REQ-20260920-001：提交节点选择——click 切换选中 / focus 直选（键盘 Tab 即出详情）
    for (const i_el of view.querySelectorAll('[data-log-row]')) {
      i_el.addEventListener('click', () => selectLogRow(i_el.dataset.logRow, { toggle: true }));
      i_el.addEventListener('focus', () => selectLogRow(i_el.dataset.logRow));
    }
    for (const i_el of view.querySelectorAll('[data-pg]')) {
      i_el.addEventListener('click', () => {
        const v = i_el.dataset.pg;
        if (v === 'prev') gotoLogPage(state.logPage - 1);
        else if (v === 'next') gotoLogPage(state.logPage + 1);
        else gotoLogPage(Number(v));
      });
    }
    for (const i_el of view.querySelectorAll('[data-branch]')) {
      i_el.addEventListener('click', (e) => {
        if (e.target?.closest?.('button')) return;
        selectBranch(i_el.dataset.branch);
      });
    }
    for (const i_el of view.querySelectorAll('[data-push]')) {
      i_el.addEventListener('click', () => openPushConfirm(i_el.dataset.push));
    }
    q('#bldPushCancel')?.addEventListener('click', () => { buildActions().closeConfirmation('push'); });
    q('#bldPushGo')?.addEventListener('click', doPush);
    // BUG-20260928-012 唯一发布入口：详情「正式发布」步「发布」按钮开启直线流程
    //（openPublishConfirm：检查提示 → 二次确认 → 执行 → 出结果；运行记录展示模块已删除，
    // openReleaseTab 仍作为程序化激活入口保留）。
    for (const i_el of view.querySelectorAll('[data-rel-publish]')) {
      i_el.addEventListener('click', () => openPublishConfirm(i_el.dataset.relPublish));
    }
    // 直线流程弹窗：取消 / 遮罩关闭（busy 中不可关）；主按钮按 phase 分派（补填版本号 →
    // 开始检查；二次确认 → 确认执行）；检查未通过「返回」关闭；版本号输入即时回写防重渲染丢字
    q('#bldRelCancel')?.addEventListener('click', closePublishFlow);
    q('#bldRelBack')?.addEventListener('click', closePublishFlow);
    q('#bldRelVersion')?.addEventListener('input', () => {
      const flow = state.releaseFlow;
      const input = q('#bldRelVersion');
      if (flow && flow.phase === 'version' && input) flow.version = input.value;
    });
    q('#bldRelGo')?.addEventListener('click', () => {
      const phase = state.releaseFlow?.phase;
      if (phase === 'version') doPublishCheck();
      else if (phase === 'confirm') doPublishConfirm();
    });
    // REQ-20261127-003：结果待核对「查询版本」出口（弹窗内主按钮 + 结果面板入口，只查询不提交）
    q('#bldRelQuery')?.addEventListener('click', () => doNpmQuery());
    for (const i_el of view.querySelectorAll('[data-rel-query]')) {
      i_el.addEventListener('click', () => doNpmQuery(i_el.dataset.relQuery));
    }
    // REQ-20261210-005 两步验证面板：网页验证入口 / 验证码提交（输入值随 rel.otpCode 回写防重渲染
    // 丢字）/ 取消等待（既有运行取消动作）
    for (const i_el of view.querySelectorAll('[data-rel-otp-web]')) {
      i_el.addEventListener('click', () => doNpmWebAuth());
    }
    for (const i_el of view.querySelectorAll('[data-rel-otp-code]')) {
      i_el.addEventListener('input', () => {
        const relNow = relOf(selVersion() || {});
        if (relNow) relNow.otpCode = i_el.value;
      });
    }
    for (const i_el of view.querySelectorAll('[data-rel-otp-submit]')) {
      i_el.addEventListener('click', () => doNpmOtpSubmit(i_el.closest('[data-rel-otp-panel]')?.querySelector('[data-rel-otp-code]')?.value));
    }
    for (const i_el of view.querySelectorAll('[data-rel-otp-cancel]')) {
      i_el.addEventListener('click', () => doNpmWebAuthCancel());
    }
    // BUG-20261215-009 看板内 npm 登录：失败区「登录 npm」/ 检查弹窗「去登录」发起；等待中
    // 「取消」终止登录进程；网址「复制」；结束面板「关闭」收起（结果行保留，可再次发起）。
    for (const i_el of view.querySelectorAll('[data-rel-login-npm]')) {
      i_el.addEventListener('click', () => doNpmLogin(null, 'pane'));
    }
    for (const i_el of view.querySelectorAll('[data-rel-login-check]')) {
      i_el.addEventListener('click', () => doNpmLogin(null, 'flow'));
    }
    for (const i_el of view.querySelectorAll('[data-rel-login-cancel]')) {
      i_el.addEventListener('click', () => doNpmLoginCancel());
    }
    for (const i_el of view.querySelectorAll('[data-rel-login-close]')) {
      i_el.addEventListener('click', () => buildActions().closeNpmLoginPane());
    }
    for (const i_el of view.querySelectorAll('[data-rel-login-copy]')) {
      i_el.addEventListener('click', async () => {
        const url = i_el.closest('[data-rel-login-pane]')?.querySelector('code')?.textContent || '';
        const ok = await copyText(url);
        if (ok) i_toast('✓ 登录网址已复制');
        else i_toast('剪贴板不可用：请手动选中网址复制', true);
      });
    }
    q('#bldPublishWrap')?.addEventListener('click', (e) => {
      if (e.target?.id === 'bldPublishWrap') closePublishFlow();
    });
    // REQ-20260920-003 五步流程导航 + 发布数据只读重试（BUG-20260915-014 迁移）
    for (const i_el of view.querySelectorAll('[data-step]')) {
      i_el.addEventListener('click', () => setStep(i_el.dataset.step));
    }
    // REQ-20260929-004 内测 / 上架动作：推送（含失败重试）→ doBetaPush；「内测完成」二次确认
    // → doBetaComplete（弹窗确认 / 取消）；上架自动化（含重试失败项）→ doStorefrontRun。
    // BUG-20260930-008：What's New 手动同步入口及事件绑定已随展示区删除。
    // BUG-20260930-009：同步失败提示区的「重试同步」→ doBetaWnSync（复用 /beta/info 路由）。
    for (const i_el of view.querySelectorAll('[data-beta-push]')) {
      i_el.addEventListener('click', () => doBetaPush());
    }
    for (const i_el of view.querySelectorAll('[data-beta-wn-retry]')) {
      i_el.addEventListener('click', () => doBetaWnSync());
    }
    for (const i_el of view.querySelectorAll('[data-beta-complete]')) {
      i_el.addEventListener('click', () => doBetaComplete());
    }
    for (const i_el of view.querySelectorAll('[data-sf-run]')) {
      i_el.addEventListener('click', () => doStorefrontRun());
    }
    // REQ-20260930-002 签名能力一键修复：入口 → 确认弹窗；确认 / 取消提交。
    for (const i_el of view.querySelectorAll('[data-beta-fixcap]')) {
      i_el.addEventListener('click', () => doBetaFixCap());
    }
    // REQ-20260930-004 重新上传新构建：入口（testing / failed 双态共用）→ 确认弹窗；
    // 确认 / 取消提交。
    for (const i_el of view.querySelectorAll('[data-beta-rebuild]')) {
      i_el.addEventListener('click', () => doBetaRebuild());
    }
    q('#bldBetaRebuildCancel')?.addEventListener('click', () => {
      const pf = state.pf;
      buildActions().closeBetaConfirmation('betaRebuildConfirm');
    });
    q('#bldBetaRebuildGo')?.addEventListener('click', () => submitBetaRebuild());
    q('#bldBetaCancel')?.addEventListener('click', () => {
      const pf = state.pf;
      buildActions().closeBetaConfirmation('betaConfirm');
    });
    q('#bldBetaConfirmGo')?.addEventListener('click', () => submitBetaComplete());
    q('#bldBetaFixCancel')?.addEventListener('click', () => {
      const pf = state.pf;
      buildActions().closeBetaConfirmation('betaFixConfirm');
    });
    q('#bldBetaFixGo')?.addEventListener('click', () => submitBetaFixCap());
    for (const i_el of view.querySelectorAll('[data-pf-retry]')) {
      i_el.addEventListener('click', () => ensurePublishPlan(true));
    }
    // REQ-20260926-002 文档合并（第四步动作；幂等重试，失败可重试）
    for (const i_el of view.querySelectorAll('[data-docs-merge]')) {
      i_el.addEventListener('click', () => doDocsMerge(i_el.dataset.docsMerge));
    }
    // REQ-20260921-008 文档编写页按钮：刷新 / AI 总结 / 审查 / 提交；
    // REQ-20260921-012 新增 AI 翻译（默认语言全审后解锁）；整体审查绑定随阶段去除（BUG-20260926-002）
    // BUG-20260921-013 语言页签切换：激活语言记忆于 pf.docLang（重渲染保持；语言集变化后
    // 不在新集合内由渲染端回落默认语言）；键盘可达沿用既有页签口径（原生 button）
    for (const i_el of view.querySelectorAll('[data-doc-lang]')) {
      i_el.addEventListener('click', () => {
        const pf = state.pf;
        const lang = i_el.dataset.docLang;
        buildActions().selectDocLanguage(lang);
      });
    }
    q('[data-pf-refresh]')?.addEventListener('click', refreshDocsPane);
    // BUG-20260925-004 后台静默同步失败横幅的重试入口（轻量重试，不清窗格）
    q('[data-pf-sync-retry]')?.addEventListener('click', () => syncDocsPlanSilently());
    q('[data-pf-summary]')?.addEventListener('click', startSummary);
    q('[data-pf-translate]')?.addEventListener('click', startTranslation);
    q('[data-pf-review]')?.addEventListener('click', () => openReview()); // REQ-20260924-004：无参调用保持现状（防事件对象被误作跳转目标）
    q('[data-pf-commit]')?.addEventListener('click', commitDocs);
    // REQ-20261201-007 技能及配套文档块：AI 技能核对启动 / 重试 / 单条接受拒绝 / 全部采纳
    q('[data-pf-skillscheck]')?.addEventListener('click', startSkillsCheck);
    q('[data-skc-retry]')?.addEventListener('click', startSkillsCheck);
    for (const i_el of view.querySelectorAll('[data-skc-accept]')) {
      i_el.addEventListener('click', () => {
        const [file, idx] = String(i_el.dataset.skcAccept || '').split('|');
        decideSkillsSuggestion(file, parseInt(idx, 10), 'accepted');
      });
    }
    for (const i_el of view.querySelectorAll('[data-skc-reject]')) {
      i_el.addEventListener('click', () => {
        const [file, idx] = String(i_el.dataset.skcReject || '').split('|');
        decideSkillsSuggestion(file, parseInt(idx, 10), 'rejected');
      });
    }
    q('[data-skc-accept-all]')?.addEventListener('click', () => acceptAllSkills());
    // REQ-20261201-006 API 接口文档块：查漏补缺启动 / 重试 / 改稿提示词 / 定稿 / 单条接受拒绝 / 全部采纳
    q('[data-pf-apidocs]')?.addEventListener('click', startApiDocsCheck);
    q('[data-api-retry]')?.addEventListener('click', startApiDocsCheck);
    q('[data-api-draft-prompt]')?.addEventListener('click', generateApiDraftPrompt);
    q('[data-api-finalize]')?.addEventListener('click', finalizeApiDocs);
    q('[data-api-accept-all]')?.addEventListener('click', () => acceptAllApiIssues());
    for (const i_el of view.querySelectorAll('[data-api-accept]')) {
      i_el.addEventListener('click', () => {
        const [file, idx] = String(i_el.dataset.apiAccept || '').split('|');
        decideApiIssue(file, parseInt(idx, 10), 'accepted');
      });
    }
    for (const i_el of view.querySelectorAll('[data-api-reject]')) {
      i_el.addEventListener('click', () => {
        const [file, idx] = String(i_el.dataset.apiReject || '').split('|');
        decideApiIssue(file, parseInt(idx, 10), 'rejected');
      });
    }
    // REQ-20260924-006 五步条新增入口：② 二次编辑（默认语言单语言弹窗）与 ③ AI 校对（直接启动）
    q('[data-pf-edit]')?.addEventListener('click', () => openSecondaryEdit());
    q('[data-pf-proofstep]')?.addEventListener('click', startProofread);
    // REQ-20260924-006 ③ 校对建议侧栏：文件切换 / 接受 / 拒绝 / 重试 / 跳二次编辑定位
    const chkSel = q('[data-chk-file]');
    chkSel?.addEventListener('change', () => {
      const pf = state.pf;
      // BUG-20260925-001：主动换文件是切列表——清锚点并从顶部开始（不沿用旧文件滚动偏移）
      buildActions().selectProofreadFile(chkSel.value);
    });
    for (const i_el of view.querySelectorAll('[data-chk-accept]')) {
      i_el.addEventListener('click', () => {
        const [file, idx] = String(i_el.dataset.chkAccept || '').split('|');
        acceptChkSuggestion(file, parseInt(idx, 10));
      });
    }
    for (const i_el of view.querySelectorAll('[data-chk-reject]')) {
      i_el.addEventListener('click', () => {
        const [file, idx] = String(i_el.dataset.chkReject || '').split('|');
        rejectChkSuggestion(file, parseInt(idx, 10));
      });
    }
    q('[data-chk-retry]')?.addEventListener('click', startProofread);
    for (const i_el of view.querySelectorAll('[data-chk-edit]')) {
      i_el.addEventListener('click', () => openSecondaryEdit({ file: i_el.dataset.chkEdit, line: i_el.dataset.chkLine }));
    }
    // REQ-20260924-006 ② 二次编辑弹窗：文件切换 / 刷新 / 编辑·预览 / 保存 / 关闭 / 未保存
    // 挂起三动作（内联保护，不用阻塞式 confirm——BUG-20260907-009 口径）；编辑框 input 即
    // 回写草稿（重渲染不丢字）；遮罩点击走关闭保护。
    const editSel = q('[data-edit-file]');
    editSel?.addEventListener('change', () => requestEditSwitch(editSel.value));
    q('[data-edit-refresh]')?.addEventListener('click', requestEditRefresh);
    q('[data-edit-retry]')?.addEventListener('click', () => { if (state.pf?.edit?.open) doEditRefresh(); });
    for (const i_el of view.querySelectorAll('[data-edit-mode]')) {
      i_el.addEventListener('click', () => {
        const pf = state.pf;
        if (!pf?.edit?.open) return;
        buildActions().setEditMode(i_el.dataset.editMode);
      });
    }
    q('[data-edit-save]')?.addEventListener('click', saveEditFile);
    // BUG-20260927-002：弹窗头部与底部各有一个 data-edit-close 按钮，必须循环绑定全部
    // （q 只命中 DOM 顺序第一个，曾致底部「关闭」无监听点击无响应；与 data-review-close 同口径）
    for (const i_el of view.querySelectorAll('[data-edit-close]')) {
      i_el.addEventListener('click', requestEditClose);
    }
    q('[data-edit-keep]')?.addEventListener('click', () => resolveEditPending('save'));
    q('[data-edit-discard]')?.addEventListener('click', () => resolveEditPending('discard'));
    q('[data-edit-stay]')?.addEventListener('click', () => resolveEditPending('cancel'));
    const editBox = q('.bld-edit-editor');
    if (editBox) editBox.addEventListener('input', () => { buildActions().updateSecondaryEditContent(editBox.value); });
    const editWrap = q('#bldEditWrap');
    editWrap?.addEventListener('click', (e) => {
      if (e.target?.id === 'bldEditWrap' && !state.pf?.edit?.busy) requestEditClose();
    });
    // BUG-20260925-005 二次编辑预览富媒体增强：与审查对话框（BUG-20260923-002）逐字同口径
    // ——仓库相对路径图片改写 /api/fs/raw 白名单端点（project 绑定当前项目，越权 / 超限 /
    // 不存在由端点拒绝 → 前端占位提示）+ mermaid 渲染 / plantuml 降级（md-rich 共享层，
    // 可选链调用：模块或图表库缺失均静默降级不白屏；render 重建后随 bindCommon 重跑）。
    if (editWrap) {
      for (const i_el of editWrap.querySelectorAll('.bld-review-preview.md')) {
        window.ATBMdRich?.enhance(i_el, { imgBase: state.project ? (raw) => `/api/fs/raw?path=${encodeURIComponent(raw)}&project=${encodeURIComponent(state.project)}` : null });
      }
    }
    // REQ-20260921-010 语言集输入框：输入草稿回写（重渲染不丢字）；回车触发失焦统一走应用；
    // 失焦应用（校验镜像 + 保存 + 联动刷新）
    const langsBox = q('[data-pf-langs]');
    if (langsBox) {
      langsBox.addEventListener('input', () => { buildActions().updatePublishDraft({ langsInput: langsBox.value }); });
      langsBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); langsBox.blur(); } });
      langsBox.addEventListener('blur', () => { const pf = state.pf; if (pf) applyDocLangs(langsBox.value); });
    }
    // REQ-20260922-003 自定义文档：添加入口 / 内联行（输入草稿回写不重渲染防丢焦点、
    // 回车提交、打开时聚焦一次）/ 移除入口（运行中禁用由渲染端 + 守卫双保险）
    q('[data-doc-add-open]')?.addEventListener('click', openAddDoc);
    q('[data-doc-add-cancel]')?.addEventListener('click', closeAddDoc);
    q('[data-doc-add-confirm]')?.addEventListener('click', submitAddDoc);
    const addBox = q('[data-doc-add-input]');
    if (addBox) {
      addBox.addEventListener('input', () => { buildActions().updatePublishDraft({ addDocInput: addBox.value }); });
      addBox.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitAddDoc(); } });
      if (state.pf?.addDoc?.focus) { state.pf.addDoc.focus = false; addBox.focus(); }
    }
    for (const i_el of view.querySelectorAll('[data-doc-rm]')) {
      i_el.addEventListener('click', () => removeCustomDocFile(i_el.dataset.docRm));
    }
    q('[data-pf-copy-prompt]')?.addEventListener('click', async () => {
      const box = q('.bld-docs-prompt');
      const ok = await copyText(box?.value || '');
      if (ok) i_toast('✓ AI 总结提示词已复制：交给 AI Agent 逐文件执行，进度在本页与任务模块自动刷新');
      else i_toast('剪贴板不可用：请在提示词文本框中全选（⌘A）并手动复制', true);
    });
    q('[data-pf-copy-sprompt]')?.addEventListener('click', async () => {
      const box = q('.bld-docs-skills .bld-docs-prompt');
      const ok = await copyText(box?.value || '');
      if (ok) i_toast('✓ AI 技能核对提示词已复制：交给 AI Agent 只读核对技能文档，建议自动回执到本页');
      else i_toast('剪贴板不可用：请在提示词文本框中全选（⌘A）并手动复制', true);
    });
    q('[data-pf-copy-tprompt]')?.addEventListener('click', async () => {
      const box = q('.bld-docs-prompt');
      const ok = await copyText(box?.value || '');
      if (ok) i_toast('✓ AI 翻译提示词已复制：交给 AI Agent 以已审核默认语言文档为基准逐文件翻译，进度在本页与任务模块自动刷新');
      else i_toast('剪贴板不可用：请在提示词文本框中全选（⌘A）并手动复制', true);
    });
    // REQ-20260929-002：发布步删除推送与官网两动作区（源码远端推送与官网物料
    // 不再由构建模块发布步承担，发布收敛为更新版本计划状态），相关绑定随渲染入口移除。
    // REQ-20260921-008 审查对话框交互：类型页签 / 每栏通过审核 / 关闭（含遮罩点击）。
    // BUG-20260925-006：编辑·预览切换与保存控件随审查只读化移除，编辑走「② 二次编辑」弹窗。
    for (const i_el of view.querySelectorAll('[data-review-tab]')) {
      i_el.addEventListener('click', () => switchReviewTab(i_el.dataset.reviewTab));
    }
    for (const i_el of view.querySelectorAll('[data-review-approve]')) {
      i_el.addEventListener('click', () => approveReviewFile(i_el.dataset.reviewApprove));
    }
    for (const i_el of view.querySelectorAll('[data-review-close]')) {
      i_el.addEventListener('click', closeReview);
    }
    const reviewWrap = q('#bldReviewWrap');
    reviewWrap?.addEventListener('click', (e) => {
      if (e.target?.id === 'bldReviewWrap' && !state.pf?.review?.busy) closeReview();
    });
    if (reviewWrap) bindReviewSyncScroll(reviewWrap); // 各栏同步滚动（恒预览态，BUG-20260925-006）
    // BUG-20260923-002 预览富媒体增强：仓库相对路径图片改写到 /api/fs/raw 白名单端点
    //（发布文档位于被管理项目根，与端点的项目根解析一致；project 参数绑定当前项目，
    // 越权 / 超限 / 不存在由端点拒绝 → 前端占位提示）+ mermaid 渲染 / plantuml 降级（md-rich 共享层）。
    if (reviewWrap) {
      for (const i_el of reviewWrap.querySelectorAll('.bld-review-preview.md')) {
        window.ATBMdRich?.enhance(i_el, { imgBase: state.project ? (raw) => `/api/fs/raw?path=${encodeURIComponent(raw)}&project=${encodeURIComponent(state.project)}` : null });
      }
    }
    // REQ-20260922-005 选择开源协议弹框：行选中 / 写入并继续 / 暂不选择 / 关闭 / 重试（Esc + 遮罩）
    for (const i_el of view.querySelectorAll('[data-license-row]')) {
      i_el.addEventListener('click', () => {
        const pf = state.pf;
        if (!pf?.license?.open || pf.license.busy) return;
        buildActions().selectLicense(i_el.dataset.licenseRow);
      });
    }
    q('[data-license-confirm]')?.addEventListener('click', confirmLicensePick);
    q('[data-license-skip]')?.addEventListener('click', skipLicensePick);
    q('[data-license-close]')?.addEventListener('click', closeLicensePicker);
    q('[data-license-retry]')?.addEventListener('click', () => {
      const pf = state.pf;
      if (!pf?.license?.open) return;
      buildActions().retryLicenses();
    });
    const licenseWrap = q('#bldLicenseWrap');
    licenseWrap?.addEventListener('click', (e) => {
      if (e.target?.id === 'bldLicenseWrap' && !state.pf?.license?.busy) closeLicensePicker();
    });
    // BUG-20260928-012：运行记录展示模块已删除——原运行卡片 / 详情动作 / 目录打开 /
    // 计划确认弹窗绑定随之移除；新增失败结果面板「重试」入口。
    // REQ-20261201-009：失败详情展开 / 收起（默认展开；状态记在当前版本的发布数据上）
    for (const i_el of view.querySelectorAll('[data-rel-mt-toggle]')) {
      i_el.addEventListener('click', () => {
        const rel = state.rel;
        if (rel) rel.mainTestCollapsed = !rel.mainTestCollapsed;
        render();
      });
    }
    for (const i_el of view.querySelectorAll('[data-rel-retry-publish]')) {
      i_el.addEventListener('click', () => retryPublish());
    }
    q('#bldRelRetry')?.addEventListener('click', () => ensureReleaseData(true));
  }

  document.addEventListener?.('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (state.pf?.license?.open) { closeLicensePicker(); return; } // REQ-20260922-005：选择开源协议弹框 Esc 关闭（不启动总结）
    buildActions().dismissOverlay();
  });
  // 浏览态变化落快照（app.js 统一监听本事件持久化）
  const notify = () => window.dispatchEvent?.(new CustomEvent('atb:build-state'));

  return {
    enter, refresh, setTab, setQuery, snapshot, restoreView, notifyState: notify,
    openCreatePanel, openAddPanel, selectBranch,
    // BUG-20260914-009：提交记录分页行为接缝（测试与翻页交互）
    gotoLogPage, setLogPageSize, retryLogPage,
    // REQ-20260914-002：提交记录搜索行为接缝（测试与搜索交互）
    submitLogSearch, clearLogSearch, markMatch,
    // REQ-20260921-002：提交树（vendored @gitgraph/js）——数据适配纯函数 / 挂载入口 /
    // 搜索模式切换接缝（测试与交互）
    treeData, mountTree, setLogSearchMode,
    // REQ-20260920-001：节点选择行为接缝（测试与交互）
    selectLogRow,
    // 纯函数接缝（测试与面板复用）
    scopeCandidates, selectableCandidates, occupiedItemIds, parseAnswer, buildPrompt, logPagerHtml,
    // BUG-20260928-001：状态标签 / 阶段文案纯函数接缝（三处标签与卡片 meta 共用口径）
    statusChipFor, versionChip, stageOf,
    // REQ-20260927-002：整组自动关联纯函数与宽口径折叠行接缝（测试与交互共用）
    autoAssociationOf, broadHitsOf, pickedCommitCount, toggleBroadHits,
    // REQ-20260921-014：概况页签显式编辑（行为接缝 + 客户端校验纯函数，测试与交互共用）
    openPlanEdit, cancelPlanEdit, submitPlanEdit, validateVersionInfo,
    // REQ-20260915-003：关联条目联合列表搜索 / 分页纯函数与行为接缝（测试与交互）
    filterVersionItems, paginateItems, submitItemsSearch, clearItemsSearch, gotoItemsPage,
    // 行为接缝（BUG-20260913-004：openAnswerModal / openMergeConfirm 支持 verId 定位卡片版本；
    // REQ-20260913-004：openDeleteConfirm / doDelete 删除确认与执行；
    // BUG-20260920-006：doMerge 守卫分支（执行中 / 版本不存在）补反馈测试接缝）
    openAnswerModal, openMergeConfirm, openDeleteConfirm, doDelete, doMerge,
    // REQ-20260926-002：文档合并动作接缝（测试与交互共用；一键加入已随流程简化移除）
    doDocsMerge,
    // REQ-20260915-003：切换选中版本（清空关联列表搜索并回第一页）
    selectVersion,
    // REQ-20260915-002 产品发布入口接缝；BUG-20260928-012 直线流程（检查提示 → 二次确认 →
    // 执行 → 出结果）：入口（openPublishConfirm / retryPublish / closePublishFlow）、
    // 检查（doPublishCheck）与确认执行（doPublishConfirm）、执行轮询单轮（releasePoll）、
    // 本地时间格式化（fmtTimeLocal，发布时间展示）
    openPublishConfirm, doPublishCheck, doPublishConfirm, retryPublish, closePublishFlow, releasePoll, fmtTimeLocal,
    // BUG-20260915-014：详情「正式发布」步接缝（运行记录展示模块已删除）；
    // REQ-20260920-003 更名 setDetailTab → setStep（五步流程）
    setStep, openReleaseTab, refreshReleasePane,
    // REQ-20261210-005：npm 两步验证接缝（网页验证 / 验证码提交 / 取消等待）
    doNpmWebAuth, doNpmOtpSubmit, doNpmWebAuthCancel,
    // REQ-20260920-003：发布流程接缝（推送 / 官网检测）；
    // REQ-20260921-008：文档编写页流水线接缝（刷新 / AI 总结 / 审查对话框 / 提交）；
    // REQ-20260921-012：AI 翻译接缝（BUG-20260926-002：整体审查完结接缝随阶段去除）
    ensurePublishPlan, refreshDocsPane, startSummary, startTranslation, openReview, closeReview,
    // REQ-20260924-006：② 二次编辑弹窗（打开 / 未保存保护 / 保存）与 ③ 建议接受 / 拒绝、
    // 校对建议解析与应用纯函数（测试与交互共用）
    openSecondaryEdit, requestEditSwitch, requestEditRefresh, requestEditClose, resolveEditPending,
    saveEditFile, acceptChkSuggestion, rejectChkSuggestion,
    parseChkSuggestion, classifyChkIssue, applyChkSuggestion, chkPendingCount,
    // BUG-20260925-002：决断播种与已应用识别纯函数（测试与交互共用）
    seedChkDecisions, alreadyAppliedChk,
    // REQ-20260922-005：选择开源协议弹框（行为接缝，测试与交互共用）
    confirmLicensePick, skipLicensePick, closeLicensePicker,
    loadReviewPair, approveReviewFile, commitDocs, summaryPoll,
    getCandidates: () => state.createPanel?.candidates || [],
    searchHits,
  };
})();

window.pkg_ATBBuild = ATBBuild;
