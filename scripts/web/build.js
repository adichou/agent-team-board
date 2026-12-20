'use strict';
// 构建模块前端（REQ-20260913-001，版本管理 + 分支浏览与同步）—— 由 app.js 在 view=build 时激活。
// REQ-20261215-004 发布模块整体流程改造后的界面形态：
//   - 版本计划按版本号组织：版本页签直接显示「版本计划编号 · 版本号」（如 BLD-20261211-001 · 2.0.2，
//     SPEC-01）；「＋ 新建版本」只填版本号（不再填名称、不再手选条目，范围自动为当前已合入条目）。
//   - 版本计划内为四个页签（SPEC-04）：①基本信息（创建时间 / 版本计划状态 / 版本稳定性 +
//     从 CHANGELOG 引用的变更记录，找不到版本号显示「变更记录尚未生成」）②清单对比（以 main
//     为基准，按 配置变更 / 公开接口变更 / 产品文档变更 三类分组；REQ-20261216-016 起为
//     左文件列表 + 右差异详情分栏：点左栏文件右栏用 diff-view.js 语义渲染该文件差异，
//     文件名正常前景色、目录淡色，行内不再重复「新增 / 修改 / 删除」文字）③发布
//     （点「发布」直接执行十三步动作清单，失败即停、从失败步重试，无预检与二次确认弹窗）
//     ④需求和 Bug（未发布版本自动列当前已合入条目，已发布版本读 items.json 固化结果）。
//   - 「分支浏览」内容区沿用既有口径：左分支列表（当前 / 本地 / 远端分组）+ 右提交记录（拓扑图）。
// 状态机：loading → ready | error（读取失败重试）；发布页签数据 / 变更记录 / 清单对比按版本
// id 归属隔离（切换版本 / 项目整体替换）。

const ATBBuild = (() => {
  // View 仅注入状态与展示能力，业务实现由 action 工厂持有。
  let actionInstance;
  function buildActions() {
    if (!actionInstance) actionInstance = window.ATBActions.build.createBuildActions({
      applyPendingRestore: (...args) => applyPendingRestore(...args),
      LEGACY_STEP_KEY: LEGACY_STEP_KEY,
      MAIN_TEST_TICK_MS,
      OTP_POLL_MS,
      RELEASE_POLL_MS,
      STEP_KEYS: STEP_KEYS,
      TABS,
      notifyState: (...args) => notify(...args),
      readPushRemote: (...args) => readPushRemote(...args),
      render: (...args) => render(...args),
      short: (...args) => short(...args),
      state,
      toast: (...args) => i_toast(...args),
    });
    return actionInstance;
  }

  function readPushRemote() { return $('.bld-push-remote', $('#buildView'))?.value; }

  const $ = (s, i_el = document) => i_el.querySelector(s);

  const STATUS_LABEL = { draft: '计划中', merging: '合并中', merged: '已合并', failed: '失败' };
  const STATUS_CLS = { draft: 'st-mute', merging: 'st-run', merged: 'st-ok', failed: 'st-fail' };
  // 发布运行状态标签（succeeded 为「已发布」；draft 是草稿，不显示为已发布）
  const REL_STATUS_LABEL = { draft: '草稿', running: '进行中', succeeded: '已发布', failed: '失败', canceled: '已取消' };
  const REL_STEP_STATUS_CLS = { pending: 'st-mute', running: 'st-run', done: 'st-ok', skipped: 'st-mute', failed: 'st-fail' };
  const REL_STEP_STATUS_LABEL = { pending: '待执行', running: '进行中', done: '已完成', skipped: '已跳过', failed: '失败' };
  const TABS = [['versions', '版本计划'], ['branches', '分支浏览']];
  // 版本计划内四个页签（SPEC-04）：键与 data-step 一一对应。
  const STEP_KEYS = ['info', 'diff', 'release', 'items'];
  const STEP_LABEL = { info: '基本信息', diff: '清单对比', release: '发布', items: '需求和 Bug' };
  // 旧快照步骤键归一（旧五步 / 六步流程已随 REQ-20261215-004 删除，落回基本信息）。
  const LEGACY_STEP_KEY = { link: 'info', plan: 'info', merge: 'release', docs: 'release', docmerge: 'release', beta: 'release' };
  // REQ-20261207-004 SPEC-03：版本页签默认只渲染前 3 个（创建倒序），其余经「更多」一次性展开。
  const VER_TAB_VISIBLE = 3;
  const HASH_RE = /^[0-9a-f]{40}$/i;
  // BUG-20260928-012：发布执行轮询间隔（3 秒一轮）；REQ-20261201-009：全量测试进度秒级刷新；
  // REQ-20261210-005：npm 网页验证等待轮询间隔（2 秒）。
  const RELEASE_POLL_MS = 3000;
  const MAIN_TEST_TICK_MS = 1000;
  const OTP_POLL_MS = 2000;
  // 稳定性展示（SPEC-08 / SPEC-09）：红绿文案，只读服务端落盘结果。
  // BUG-20261218-014：已发布版本用独立短文案 stableReleased——「可以准备发布」隐含的下一步动作
  // 对已发布版本早已走完，读起来像还没发布；未发布两种文案维持原状（对未发布版本仍是准确指引）。
  const STABILITY_TEXT = { stable: '版本稳定，可以准备发布', stableReleased: '版本稳定', unstable: '版本未稳定，不建议发布' };
  // 清单对比三类分组标题（SPEC-18）与变更类型标记。
  const DIFF_GROUPS = [['config', '配置变更'], ['api', '公开接口变更'], ['docs', '产品文档变更']];
  const DIFF_STATUS_LABEL = { A: '新增', M: '修改', D: '删除' };
  // REQ-20261216-016 清单对比左列表右详情布局的固定小图标：分组头折叠箭头与右栏空态文件图标。
  const DIFF_CHEV_SVG = '<svg class="bld-diff-chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const DIFF_EMPTY_ICON_SVG = '<svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>';

  const state = window.ATBActions?.build?.createBuildState() || {};

  const i_esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  // REQ-20261216-014：变更记录引用块按 markdown 渲染。净化与回退口径逐字同 app.js 的
  // f_sanitizeHtml / f_renderMd（剥 <script> 元素与 on* 事件属性；解析异常回退转义纯文本，
  // 不白屏），不引入新的净化规则。
  function f_sanitizeHtml(html) {
    return html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  }
  function f_renderMd(md) {
    try {
      return f_sanitizeHtml(window.marked.parse(md || ''));
    } catch {
      return `<pre>${i_esc(md)}</pre>`;
    }
  }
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

  /* ---------- 数据与导航（委托 action 域） ---------- */

  async function refresh() {
    return buildActions().refresh(...arguments);
  }

  function selectVersion(id) {
    return buildActions().selectVersion(...arguments);
  }

  function setStep(step) {
    return buildActions().setStep(...arguments);
  }

  function setTab(i_t) {
    return buildActions().setTab(...arguments);
  }

  function notify(...args) {
    return buildActions().notifyState(...args);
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

  function filteredVersions() {
    return buildActions().filteredVersions(...arguments);
  }

  function setQuery(q) {
    return buildActions().setQuery(...arguments);
  }

  function searchHits() {
    return buildActions().searchHits(...arguments);
  }

  function findVersion(id) {
    return buildActions().findVersion(...arguments);
  }

  function selVersion() {
    return buildActions().selVersion(...arguments);
  }

  /* ---------- 提交树（沿用既有口径：gitgraph 拓扑图 + 降级行式列表） ---------- */

  // 泳道配色（浅 / 深两套；gitgraph 模板需具体色值，深浅切换重画树）
  const TREE_COLORS_LIGHT = ['#2563eb', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#16a34a'];
  const TREE_COLORS_DARK = ['#60a5fa', '#fbbf24', '#a78bfa', '#22d3ee', '#f87171', '#4ade80'];

  // 双支并集泳道名判定（历史口径保留：载荷兼容）。
  function dualLogNames(heads, commits) {
    const hs = (Array.isArray(heads) ? heads : []).filter((x) => x && x.name && x.hash);
    if (hs.length < 2) return null;
    if (!(Array.isArray(commits) ? commits : []).some((c) => c && (c.side === 'main' || c.side === 'dev'))) return null;
    const dev = hs.find((x) => x.name === 'dev') || hs[1];
    const main = hs.find((x) => x !== dev) || hs[0];
    return [main.name, dev.name];
  }

  function laneOrderOf(names) {
    const order = (n) => (n === names[0] ? 0 : n === names[1] ? 1 : 2);
    return (a, b) => order(a) - order(b);
  }

  // 纯函数：commits（新→旧，含 parents / tags / side / heads 上下文）→ @gitgraph/js import()
  // 支持的扁平 DAG 数组（git2json 形态）。单支按集合内截断保真 + 页外断层「分支名·n」续锚；
  // 双支并集按本页锚改写首父链（历史口径，详见旧版实现说明）。
  function treeData(commits, { heads = [], branchName = null } = {}) {
    const list = Array.isArray(commits) ? commits : [];
    const shown = new Set(list.map((c) => c && c.hash));
    const headByHash = new Map((Array.isArray(heads) ? heads : [])
      .filter((x) => x && x.name && x.hash).map((x) => [x.hash, x.name]));
    const dualNames = dualLogNames(heads, list);
    const anchorAt = new Map();
    let rewired = null;
    if (dualNames) {
      const [mainName, devName] = dualNames;
      const nameOfSide = { main: mainName, dev: devName };
      const sideOf = (c) => (c && c.side === 'dev' ? 'dev' : 'main');
      for (const side of ['main', 'dev']) {
        const idx = list.findIndex((c) => sideOf(c) === side);
        if (idx >= 0) anchorAt.set(idx, nameOfSide[side]);
      }
      const oldestMain = [...list].reverse().find((c) => sideOf(c) === 'main');
      if (oldestMain) {
        const idx = list.indexOf(oldestMain);
        if (!anchorAt.has(idx)) anchorAt.set(idx, mainName);
      }
      rewired = new Map();
      list.forEach((c, i) => {
        const side = sideOf(c);
        const inPage = (Array.isArray(c.parents) ? c.parents : []).filter((p) => shown.has(p));
        let chain = null;
        for (let j = i + 1; j < list.length; j++) {
          if (sideOf(list[j]) === side) { chain = list[j].hash; break; }
        }
        const ps = [];
        if (chain) ps.push(chain);
        for (const p of inPage) if (!ps.includes(p)) ps.push(p);
        rewired.set(c.hash, ps);
      });
    } else {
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

  let treeThemeWatched = false;
  function watchTreeTheme() {
    if (treeThemeWatched) return;
    treeThemeWatched = true;
    try {
      const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
      mq?.addEventListener?.('change', () => render());
    } catch (error) { console.debug('build：外观变化监听注册失败（无 matchMedia），跳过树主题跟随', error); }
  }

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

  function mountTree(view) {
    const GG = (typeof window !== 'undefined' && window.GitgraphJS) || null;
    const box = view.querySelector('#bldTreeBox');
    if (!GG || !box) return;
    const commits = state.branchLog?.commits || [];
    if (!commits.length || !state.logBranch) return;
    const heads = Array.isArray(state.branchLog?.heads) ? state.branchLog.heads : [];
    const dualNames = dualLogNames(heads, commits);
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

  function selectLogRow(hash, opts = {}) {
    if (!buildActions().selectLogRow(hash, opts)) return;
    try { document.querySelector('#buildView')?.querySelector(`[data-log-row="${hash}"]`)?.focus?.(); } catch (error) { console.debug('build：选中行回焦失败，忽略', error); }
  }

  // BUG-20260914-009：提交记录分页条（纯函数）。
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

  // REQ-20260914-002：命中关键词高亮（大小写不敏感固定子串切分包裹 <mark>）。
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

  /* ---------- 渲染 ---------- */

  function statusChip(status) {
    return `<span class="st ${STATUS_CLS[status] || 'st-mute'}">${i_esc(STATUS_LABEL[status] || status)}</span>`;
  }

  // 状态标签（SPEC-07：计划中 / 已发布 / 失败等，与现状取值一致）。
  function statusChipFor(v) {
    if (v?.release?.published || v?.released) return `<span class="st st-ok" title="${i_esc(`发布成功：${v.release?.runId || ''}`)}">已发布</span>`;
    return statusChip(v && v.status);
  }

  // 版本页签（SPEC-01）：显示「版本计划编号 · 版本号」（如 BLD-20261211-001 · 2.0.2），
  // 不再显示版本名称（版本名称字段随本单删除）。
  function versionNo(v) {
    return v.version || ((v.id && /^BLD-\d{8}-\d{3}$/.test(v.id)) ? v.id.replace(/^BLD-/, '') : '');
  }

  function renderVersionTabsBar() {
    const versions = filteredVersions();
    const tools = '<span class="bld-tabs-tools"><button type="button" class="btn primary" id="bldNewBtn">＋ 新建版本</button></span>';
    if (!versions.length) {
      return `<div class="bld-ver-tabs" role="tablist" aria-label="版本计划页签"><div class="rel-empty-mini muted">暂无版本计划：点右上「＋ 新建版本」创建（只填版本号，范围自动为当前已合入条目）</div>${tools}</div>`;
    }
    const shown = state.versExpanded ? versions : versions.slice(0, VER_TAB_VISIBLE);
    const hidden = versions.length - shown.length;
    const tabsHtml = shown.map((v) => {
      const sel = v.id === state.selVerId;
      const verNo = versionNo(v);
      // 页签悬停提示：计划号 · 版本号 · 状态 · 关联单数 · 更新 / 发布时间
      const tip = `${v.id}${verNo ? ` · ${verNo}` : ''} · ${stageText(v)} · ${(v.items || []).length} 个关联单 · 更新 ${i_fmtTime(v.updatedAt)}${v.releasedAt ? ` · 发布于 ${i_fmtTime(v.releasedAt)}` : ''}`;
      return `<button type="button" class="bld-ver-tab${sel ? ' active' : ''}" data-ver-id="${i_esc(v.id)}" role="tab" aria-selected="${sel}" title="${i_esc(tip)}"><span class="bld-ver-tab-name">${i_esc(verNo ? `${v.id} · ${verNo}` : v.id)}</span>${statusChipFor(v)}</button>`;
    }).join('');
    const more = hidden > 0
      ? `<button type="button" class="btn small quiet" id="bldMoreVers" title="显示其余 ${hidden} 个版本计划">更多</button>`
      : '';
    return `<div class="bld-ver-tabs" role="tablist" aria-label="版本计划页签">${tabsHtml}${more}${tools}</div>`;
  }

  function stageText(v) {
    return buildActions().stageOf(v);
  }

  // 版本计划内页签导航（SPEC-04）：恰为 基本信息 / 清单对比 / 发布 / 需求和 Bug 四个。
  // REQ-20261218-016 SPEC-01：页签行随标题栏收进 .rel-detail-head，在版本名称右侧同排显示
  // （窄屏由标题栏 flex-wrap 换行），不再单独占一行；顺序、选中反馈与点击行为不变。
  function renderStepNav() {
    return `<nav class="bld-step-nav" role="tablist" aria-label="版本计划页签">${STEP_KEYS.map((k) => `<button type="button" class="rel-tab${state.step === k ? ' active' : ''}" data-step="${k}" role="tab" aria-selected="${state.step === k}">${STEP_LABEL[k]}</button>`).join('')}</nav>`;
  }

  /* ---------- ①基本信息页签（SPEC-04 ～ SPEC-07） ---------- */

  function stabilityChip(v) {
    // BUG-20261216-017：已发布版本状态已固化（服务端按 release.confirmedAt 兜底注入 released），
    // 「已发布」语义蕴含稳定——固定显示稳定徽标，存量已发布版本无 stability 落盘也不再显示
    // 「—」无数据兜底；未发布版本维持服务端落盘判定展示（本单不改服务端判定与落盘）。
    // BUG-20261218-014：已发布分支改用独立短文案「版本稳定」，不带发布前的下一步措辞。
    if (v?.released || v?.release?.published) return `<span class="st st-ok" role="status">${i_esc(STABILITY_TEXT.stableReleased)}</span>`;
    const stable = v?.stability?.stable;
    if (typeof stable !== 'boolean') return '<span class="muted">—</span>';
    return stable
      ? `<span class="st st-ok" role="status">${i_esc(STABILITY_TEXT.stable)}</span>`
      : `<span class="st st-fail" role="status">${i_esc(STABILITY_TEXT.unstable)}</span>`;
  }

  function renderInfoPane(v) {
    const c = state.changelog && state.changelog.verId === v.id ? state.changelog : null;
    let changelogBody;
    if (!c || c.phase === 'loading') changelogBody = '<p class="muted" role="status">正在读取变更记录…</p>';
    else if (c.phase === 'error') changelogBody = `<p class="rel-form-err" role="alert">变更记录读取失败：${i_esc(c.error || '')}</p>`;
    else if (c.section?.missing) changelogBody = '<p class="muted" role="status">变更记录尚未生成</p>';
    // REQ-20261216-014：正常态按 markdown 渲染展示（容器沿用 bld-changelog-quote 类名标识，
    // 加挂既有 .md 样式取得与条目文档一致的 markdown 展示风格）；只读展示，不提供编辑。
    else changelogBody = `<div class="bld-changelog-quote md">${f_renderMd(c.section?.text || '')}</div>`;
    // REQ-20261218-015（SPEC-05）：标题来源文件名跟随实际展示的文件——正常态用服务端回传的
    // 实际来源（对应语言命中或回退后的另一语言文件）；读取中 / 失败 / 未生成时按当前界面语言
    // 的主文件展示（即本语言变更记录所在文件），不再固定写 CHANGELOG.md。
    const changelogFile = (c && c.section && c.section.file) || (f_uiLang() === 'en' ? 'CHANGELOG_en.md' : 'CHANGELOG.md');
    // BUG-20261216-017：页签导航已有「基本信息」页签名，正文不再重复同名 h4 区块标题；字段区
    // 改用条目详情页同款 .meta-grid 三列网格（标签在上、值在下），颜色 / 圆角 / 留白沿用既有主题。
    // 创建时间值后带「（本地时间）」标注——标注为独立文本节点（i18n 静态词条按文本节点整段
    // 命中，英文界面显示「 (local time)」），与时间值连排不引入间隔。
    // REQ-20261218-016 SPEC-02：更新时间与关联单数量并入本网格（无关联单显示 0），
    // 随基本信息页签展示；其他页签不渲染本面板，标题栏不再重复这两项。
    // BUG-20261218-014：发布前判定说明只对未发布版本渲染——已发布版本稳定性已固化，服务端
    // 跳过重判与落盘、也不再创建发布检查需求，这段说明描述的事对已发布版本不会发生。
    const released = v?.released || v?.release?.published;
    const stabilityNote = released
      ? ''
      : '<p class="muted small">稳定性随条目状态变化由服务端重新判定并落盘（已接受 / 已计划 / 开发中的条目会使版本未稳定，发布检查需求不计入）；发布检查需求在版本从不稳定变为稳定时自动创建并直接置为已接受。</p>';
    return `
      <div class="bld-info-pane">
        <section class="bld-info-block">
          <div class="meta-grid">
            <div><label>创建时间</label><span>${i_esc(i_fmtTime(v.createdAt))}<span>（本地时间）</span></span></div>
            <div><label>版本计划状态</label><span>${statusChipFor(v)}</span></div>
            <div><label>版本稳定性</label><span>${stabilityChip(v)}</span></div>
            <div><label>更新时间</label><span>${i_esc(i_fmtTime(v.updatedAt))}<span>（本地时间）</span></span></div>
            <div><label>关联单数量</label><span>${(v.items || []).length}</span></div>
          </div>
          ${stabilityNote}
        </section>
        <section class="bld-info-block">
          <h4>变更记录（来自 ${i_esc(changelogFile)} · ${i_esc(versionNo(v) || v.id)}）</h4>
          <p class="muted small">本页签只做引用展示，不提供编辑；变更记录由发布检查需求在 CHANGELOG.md 中按版本号生成。</p>
          ${changelogBody}
        </section>
      </div>`;
  }

  // REQ-20261218-015：当前界面语言（浏览器侧由 i18n 层维护；未装配 ATBI18N 时按中文处理，
  // 同 actions 层 f_uiLang 同口径——本文件只用于标题来源文件名的兜底展示）。
  function f_uiLang() {
    try {
      const I = window.ATBI18N;
      return I && typeof I.getLang === 'function' && I.getLang() === 'en' ? 'en' : 'zh';
    } catch { return 'zh'; }
  }

  /* ---------- ②清单对比页签（SPEC-17 / SPEC-18；REQ-20261216-016 左文件列表 + 右差异详情；
     REQ-20261216-018 技术栈识别规则与手动补充；REQ-20261216-017 复制分析提示词） ---------- */

  // REQ-20261216-018：手动补充行的「补充」标记悬停文案（手动添加 · 所属分类）与补充清单索引。
  const diffCatTitle = (key) => (DIFF_GROUPS.find(([k]) => k === key) || [])[1] || String(key || '');
  const f_manualMapOf = (d) => new Map((d?.manual || []).map((x) => [x.path, x]));

  // 「复制分析提示词」按钮与最近一次成功 / 失败反馈（REQ-20261216-017 SPEC-01 ～ SPEC-05）。
  // 可用条件：清单对比数据加载成功（phase=idle）且三类不全为空；加载中 / 读取失败 / 三类全空
  // 三种不可用态按钮禁用并在 title 写明原因（加载中与失败沿用同一「对比数据是否就绪」分支，
  // 已发布版本的禁用与悬停说明由已发布只读锁统一接管，见 lockPublishedControls）。
  // 请求进行中按钮短暂禁用防重复点击（复制中…）；成功 / 失败文字固定显示在按钮右侧，
  // 再次点击后旧反馈被新结果覆盖。
  function diffPromptControl(v) {
    const d = state.diff && state.diff.verId === v.id ? state.diff : null;
    const ready = !!d && d.phase === 'idle';
    const hasChanges = ready && buildActions().diffHasChanges(d);
    const busy = !!d?.promptBusy;
    const reason = !ready
      ? (d?.phase === 'error' ? '清单对比读取失败，重试后可用' : '清单对比加载中')
      : (hasChanges ? '' : '无变更，无需分析');
    const disabled = busy || !!reason;
    const title = reason || '生成并发送一段提示词给 AI Agent：分析本版变更详情、用户影响与来源需求';
    const fb = d?.promptFeedback;
    const feedback = fb
      ? (fb.ok
        ? `<span class="st st-ok" role="status">${i_esc(fb.text)}</span>`
        : `<span class="rel-form-err" role="alert">${i_esc(fb.text)}</span>`)
      : '';
    return `<button type="button" class="btn small" data-diff-prompt${disabled ? ' disabled' : ''} title="${i_esc(title)}">${i_esc(busy ? '复制中…' : '复制分析提示词')}</button>${feedback}`;
  }

  // 变更类型只由徽标（A / M / D 字母）表达，不再跟行内「新增 / 修改 / 删除」文字重复；
  // 文字仅供徽标的 aria-label 与 title 使用。（REQ-20261216-016）
  function diffBadge(status) {
    return `<span class="bld-diff-badge ${i_esc(status || '')}" aria-label="${i_esc(DIFF_STATUS_LABEL[status] || status || '')}">${i_esc(status || '')}</span>`;
  }

  // 路径拆两段：目录部分（含末尾斜杠）淡色、文件名正常前景色。（REQ-20261216-016）
  function diffPathHtml(path) {
    const s = String(path || '');
    const i = s.lastIndexOf('/');
    const dir = i < 0 ? '' : s.slice(0, i + 1);
    return `${dir ? `<span class="bld-diff-dir">${i_esc(dir)}</span>` : ''}${i_esc(s.slice(i + 1))}`;
  }

  // 左栏一个分组（REQ-20261216-016 布局 + REQ-20261216-018 手动补充）：可折叠的分组头
  // （标题 + 数量 + 分组旁「＋」补充入口，SPEC-05）+ 文件按钮列表；手动补充的行带「补充」
  // 标记与「移出」按钮，默认规则命中的不标记、也不能在这里移除（SPEC-07）；空分组显示「无变更」。
  function diffGroupBlock(d, key, title, rows) {
    const open = !(d.collapsed && d.collapsed[key]);
    const manualMap = f_manualMapOf(d);
    const list = !(rows || []).length
      ? '<p class="bld-diff-grp-empty">无变更</p>'
      : rows.map((row) => {
        // 手动补充的行带「补充」标记（悬停显示 手动添加 · 所属分类）与「移出」按钮。
        const manual = manualMap.get(row.path);
        const manualBits = manual ? `
            <span class="bld-diff-manual" title="手动添加 · ${i_esc(diffCatTitle(manual.category))}">补充</span>
            <button type="button" class="bld-diff-remove" data-diff-remove="${i_esc(row.path)}" title="从补充清单移出，回到默认规则归类（通常不再列出）">移出</button>` : '';
        return `
          <div class="bld-diff-filerow">
            <button type="button" class="bld-diff-file" data-diff-file="${i_esc(row.path)}" aria-selected="${d.fileOpen === row.path ? 'true' : 'false'}" title="点选在右侧查看该文件的差异（${i_esc(DIFF_STATUS_LABEL[row.status] || row.status || '')}）">
              ${diffBadge(row.status)}
              <span class="bld-diff-path">${diffPathHtml(row.path)}</span>
            </button>${manualBits}
          </div>`;
      }).join('');
    return `<div class="bld-diff-grp" aria-expanded="${open ? 'true' : 'false'}">
      <button type="button" class="bld-diff-grp-h" data-diff-grp="${i_esc(key)}" aria-expanded="${open ? 'true' : 'false'}" title="折叠 / 展开该分组">${DIFF_CHEV_SVG}<span>${i_esc(title)}</span><span class="bld-diff-cnt">（${(rows || []).length}）</span></button>
      <button type="button" class="bld-diff-addgroup" data-diff-addgroup="${i_esc(key)}" title="把文件补充到这一类">＋</button>
      ${open ? `<div class="bld-diff-grp-body">${list}</div>` : ''}
    </div>`;
  }

  // 在三类分组里找文件行（右栏头部要复用它的状态徽标）。（REQ-20261216-016）
  function diffFindRow(d, path) {
    const g = d.groups || {};
    for (const [key] of DIFF_GROUPS) {
      const hit = (g[key] || []).find((row) => row.path === path);
      if (hit) return hit;
    }
    return null;
  }

  // 「添加文件」面板（REQ-20261216-018 SPEC-05）：选分类 → 勾选本次有变更但未归类的文件 /
  // 手填路径 → 添加；补充按项目保存、跨版本沿用，历史列表里不在仓库的路径如实标注。
  function renderDiffAddPanel(d) {
    const p = d.panel;
    if (!p) return '';
    const unclassified = d.extra || [];
    const checkboxList = unclassified.length
      ? unclassified.map((row) => `
          <label class="bld-diff-add-file"><input type="checkbox" data-diff-add-file="${i_esc(row.path)}"${p.checked[row.path] ? ' checked' : ''}><code>${i_esc(row.path)}</code><span class="muted small">${i_esc(DIFF_STATUS_LABEL[row.status] || row.status || '')}</span></label>`).join('')
      : '<p class="muted small">本次变更的文件都已归类</p>';
    const history = (d.manual || []).length
      ? `<div class="bld-diff-add-history"><p class="muted small">已添加（跨版本沿用）：</p>${d.manual.map((x) => `
          <div class="bld-diff-add-histrow"><code>${i_esc(x.path)}</code><span class="muted small">${i_esc(diffCatTitle(x.category))}${x.exists ? '' : ' · 仓库中暂无此路径'}</span></div>`).join('')}</div>`
      : '';
    // 按目录批量添加（REQ-20261218-017 SPEC-02 / SPEC-03）：目录输入 + 「预览目录」；预览
    // 列出符合条件的路径与总数，「确认添加」才写入所选分类（预览 / 取消都不写入）。改动
    // 目录输入即清除预览；加载中与无有效预览时禁用确认；反馈走 role=status 状态行（保留
    // 输入，修正后可再预览重试）。
    const dirRows = p.dirPreview?.paths || [];
    const dirConfirmDisabled = p.busy || p.dirBusy || !dirRows.length;
    const dirSection = `
      <label class="field">目录路径（仓库根相对目录，含子目录里的变更文件）
        <input id="bldDiffAddDir" value="${i_esc(p.dir || '')}" placeholder="如 docs/guide" autocomplete="off"></label>
      <div class="bld-diff-add-acts">
        <button type="button" class="btn small" data-diff-add-dirpreview${p.dirBusy ? ' disabled' : ''}>${i_esc(p.dirBusy ? '预览中…' : '预览目录')}</button>
        <button type="button" class="btn small primary" data-diff-add-dirconfirm${dirConfirmDisabled ? ' disabled' : ''}>确认添加</button>
      </div>
      ${dirRows.length ? `<div class="bld-diff-add-dirpreview" role="region" aria-label="目录预览">
        <p class="muted small">目录「${i_esc(p.dirPreview.directory)}」共 ${p.dirPreview.total} 个文件（确认后写入所选分类）：</p>
        ${dirRows.map((row) => `<div class="bld-diff-add-dirrow"><code>${i_esc(row.path)}</code><span class="muted small">${i_esc(DIFF_STATUS_LABEL[row.status] || row.status || '')}</span></div>`).join('')}
      </div>` : ''}
      ${p.dirStatus ? `<p class="${p.dirStatus.ok ? 'muted small' : 'rel-form-err'}" role="status">${i_esc(p.dirStatus.text)}</p>` : ''}`;
    return `<section class="bld-diff-add-panel" role="group" aria-label="添加文件到清单">
      <h4>添加文件到清单</h4>
      <div class="bld-diff-add-cats" role="radiogroup" aria-label="归入分类">
        ${DIFF_GROUPS.map(([key, title]) => `<label class="bld-diff-add-cat"><input type="radio" name="bldDiffAddCat" value="${i_esc(key)}"${p.category === key ? ' checked' : ''}>${i_esc(title)}</label>`).join('')}
      </div>
      <p class="muted small">本次有变更但未归类的文件</p>
      <div class="bld-diff-add-list">${checkboxList}</div>
      <label class="field">没有列出的文件可以手填路径（仓库根相对路径，多个用逗号或换行分隔）
        <input id="bldDiffAddManual" value="${i_esc(p.manual)}" placeholder="如 docs/guide/index.md" autocomplete="off"></label>
      ${dirSection}
      ${history}
      <p class="muted small">添加过的文件在之后的版本里都会带上；在清单里点「移出」才删除。同一文件默认规则和手动补充都命中时，按补充时指定的分类展示。</p>
      ${p.error ? `<p class="rel-form-err" role="alert">${i_esc(p.error)}</p>` : ''}
      <div class="bld-diff-add-acts">
        <button type="button" class="btn small quiet" data-diff-add-cancel>取消</button>
        <button type="button" class="btn small primary" data-diff-add-go${p.busy ? ' disabled' : ''}>${p.busy ? '添加中…' : '添加'}</button>
      </div>
    </section>`;
  }

  // 右栏差异详情：未选文件显示提示；读取中显示骨架；读取失败显示错误与「重试」；
  // 读取成功接 scripts/web/diff-view.js 语义渲染（带行号、增删行着色、字符级高亮、
  // 长段上下文折叠），不再是 git diff 原文。diff-view 缺失时降级纯文本 pre。（REQ-20261216-016）
  function renderDiffDetail(d) {
    if (!d.fileOpen) {
      return `<div class="bld-diff-dd-empty">${DIFF_EMPTY_ICON_SVG}<strong>选择左侧文件查看差异</strong><span>点一个文件，这里显示它相对 main 的具体改动</span></div>`;
    }
    const row = diffFindRow(d, d.fileOpen);
    const head = `<div class="bld-diff-dd-head">${diffBadge(row?.status)}<span class="bld-diff-dd-path">${i_esc(d.fileOpen)}</span>${diffDetailStats(d)}</div>`;
    if (d.filePhase === 'loading') {
      return `${head}<div class="bld-diff-dd-body"><div class="bld-diff-skel" role="status" aria-label="正在读取差异…"><i style="width:55%"></i><i style="width:82%"></i><i style="width:40%"></i><i style="width:68%"></i><i style="width:74%"></i><i style="width:30%"></i></div></div>`;
    }
    if (d.filePhase === 'error') {
      return `${head}<div class="bld-diff-dd-body"><div class="bld-diff-dd-err" role="alert"><span>差异读取失败：${i_esc(d.fileError || '')}</span><button type="button" class="bld-diff-retry" data-diff-retry-file>重试</button></div></div>`;
    }
    const dv = window.ATBDiffView;
    if (!dv || typeof dv.parseDiff !== 'function' || typeof dv.renderUnified !== 'function') {
      return `${head}<div class="bld-diff-dd-body"><pre class="bld-diff-plain">${i_esc(d.fileText || '（无内容差异）')}</pre></div>`;
    }
    const model = dv.parseDiff(d.fileText || '');
    if (model.kind === 'empty') {
      return `${head}<div class="bld-diff-dd-body"><p class="muted small bld-diff-dd-none">（无内容差异）</p></div>`;
    }
    const expanded = d.expanded instanceof Set ? d.expanded : new Set();
    return `${head}<div class="bld-diff-dd-body">${dv.renderUnified(model, expanded)}</div>`;
  }

  // 头部 +N / −N 统计：按解析后的行模型数新增 / 删除行；无增删（纯改动型文件等）不显示。
  // （REQ-20261216-016）
  function diffDetailStats(d) {
    const dv = window.ATBDiffView;
    if (!dv || typeof dv.parseDiff !== 'function' || d.filePhase !== 'idle') return '';
    const rows = dv.parseDiff(d.fileText || '').rows || [];
    let add = 0;
    let del = 0;
    for (const r of rows) {
      if (r.type === 'add') add += 1;
      else if (r.type === 'del') del += 1;
    }
    return (add || del)
      ? `<span class="bld-diff-dd-stat"><span class="bld-diff-stat-add">+${add}</span><span class="bld-diff-stat-del">−${del}</span></span>`
      : '';
  }

  function renderDiffPane(v) {
    const d = state.diff && state.diff.verId === v.id ? state.diff : null;
    const ready = !!d && d.phase === 'idle';
    // 说明文字随就绪态渲染（就绪信号，页面契约用例以它等对比数据就绪）；「复制分析提示词」
    // 按钮在加载中 / 读取失败态也渲染（禁用 + 悬停说明原因，SPEC-01 三种不可用态）。
    // 「添加文件」（REQ-20261216-018）与说明文字同随就绪态渲染；文案沿用 018 的三类识别说明。
    // BUG-20261218-021：已发布版本的说明行按响应携带的锚点说明（stack.anchorNote）描述实际
    // 锚点（精确：发布前 main 提交 + 版本标签；近似：上一版本标签 + 本版本标签；无法还原：
    // 说明拿不到锚点）；未发布版本（anchorNote 为空）保持现行「以 main 为基准……」文案。
    const lead = ready ? `<p class="muted small">${i_esc((d.stack && d.stack.anchorNote) || '以 main 为基准，列出 dev 相对 main 新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。三类按项目配置（package.json / Package.swift）识别，也可以手动补充。')}</p>` : '';
    const addOpen = ready ? '<button type="button" class="btn small" data-diff-addopen title="把默认规则没认出来的文件手动归到某一类；补充跨版本沿用">添加文件</button>' : '';
    let body;
    if (!d || d.phase === 'loading') body = '<p class="muted" role="status">正在加载清单对比…</p>';
    else if (d.phase === 'error') body = `<p class="rel-form-err" role="alert">清单对比读取失败：${i_esc(d.error || '')} <button type="button" class="btn small" data-diff-retry>重试</button></p>`;
    else {
      const g = d.groups || {};
      const stack = d.stack || {};
      // REQ-20261216-018 SPEC-08 与异常流程：识别不到技术栈 / 清单解析失败时如实提示，
      // 不静默显示「无变更」。
      const hint = stack.hint ? `<p class="bld-diff-hint" role="status">! ${i_esc(stack.hint)}</p>` : '';
      const notices = (stack.notices || []).map((n) => `<p class="bld-diff-notice" role="note">! ${i_esc(n)}</p>`).join('');
      // 说明文字与「添加文件」已随就绪态渲染在 bld-diff-head（见上方 lead / addOpen；
      // BUG-20261220-010：页首顺序为说明文字 → 复制分析提示词 → 添加文件）；
      // 此处渲染 018 识别提示、016 分栏布局与手动补充面板。
      body = `
        ${hint}${notices}
        <div class="bld-diff-split">
          <nav class="bld-diff-list" aria-label="发布文件清单">${DIFF_GROUPS.map(([key, title]) => diffGroupBlock(d, key, title, g[key] || [])).join('')}</nav>
          <div class="bld-diff-detail">${renderDiffDetail(d)}</div>
        </div>
        ${renderDiffAddPanel(d)}`;
    }
    return `<div class="bld-diff-pane">
      <div class="bld-diff-head">${lead}<div class="bld-diff-prompt">${diffPromptControl(v)}</div>${addOpen}</div>
      ${body}</div>`;
  }

  /* ---------- ③发布页签（SPEC-19 ～ SPEC-23：一键发布十三步动作清单） ---------- */

  function relStepRow(s) {
    const cls = REL_STEP_STATUS_CLS[s.status] || 'st-mute';
    const label = REL_STEP_STATUS_LABEL[s.status] || s.status;
    const rerun = s.rerun ? `<span class="muted small" role="note">失败用例重跑一次：${i_esc((s.rerun.failures || []).join('、'))}${s.rerun.passedOnRerun ? '（重跑通过）' : '（重跑仍未通过）'}</span>` : '';
    const error = s.status === 'failed' && s.error ? `<span class="rel-form-err" role="alert">${i_esc(s.error)}</span>` : '';
    const detail = s.detail ? `<span class="muted small">${i_esc(s.detail)}</span>` : '';
    // REQ-20261214-013：步骤带 links（推送 / 发布成功落盘的远端地址）时在说明文字后追加
    // 可点击链接——链接文字用 label（分支名、标签名或包名@版本），新标签页打开；无 links
    // 的步骤行（旧运行记录、检查步、跳过步）维持纯文本现状。
    const links = Array.isArray(s.links) && s.links.length
      ? s.links.map((l) => `<a href="${i_esc(l?.url || '')}" target="_blank" rel="noopener">${i_esc(l?.label || l?.url || '')}</a>`).join(' ')
      : '';
    return `<div class="rel-step" data-rel-step="${i_esc(s.key)}">
      <span class="st ${cls}">${i_esc(label)}</span>
      <span class="rel-step-label">${i_esc(s.label || s.key)}</span>
      <span class="rel-step-note">${detail}${links}${rerun}${error}</span>
    </div>`;
  }

  function npmOutcomePanel(v, run, rel) {
    // npm 上传失败 / 待核对出口（REQ-20261127-003 / REQ-20261210-005 口径，作用于 publish 步）。
    // BUG-20261218-019：Git 发布已成功而 npm 被跳过的历史运行（publish 步 skipped）同样开查询
    // 入口；查询确认版本缺失（uploadReady 标记）后再开「补传 npm 包」——待核对（npmPending）与
    // 等待两步验证（otpRequired）时补传入口收起，先查询 / 先验证。
    const step = (run.steps || []).find((s) => s.key === 'publish');
    const skippedNpm = run.status === 'succeeded' && step?.status === 'skipped' && !!run.npm?.registry;
    if (!skippedNpm && (run.status !== 'failed' || !run.npm?.registry)) return '';
    if (!skippedNpm && !(run.npmPending || step?.otpRequired || step?.uploadReady)) return '';
    if (run.status === 'running' && run.otp) {
      return `<div class="bld-otp-panel" role="note">
        <p>${run.otp.url ? `请在浏览器完成验证：<a href="${i_esc(run.otp.url)}" target="_blank" rel="noopener">${i_esc(run.otp.url)}</a>${run.otp.openFailed ? '<span class="muted small">浏览器自动打开失败，请点击上方链接手动打开。</span>' : ''}` : '正在等待 npm 返回验证网址…'}</p>
        <button type="button" class="btn small" data-rel-webauth-cancel>取消等待</button>
      </div>`;
    }
    const canUpload = step?.status === 'failed' && step?.uploadReady && !run.npmPending && !step?.otpRequired;
    const lead = skippedNpm
      ? 'npm 上传已跳过：可先查询仓库是否已有该版本（只查询不上传）；确认缺失时可用原运行产物补传。'
      : canUpload
        ? '仓库确认该版本尚未发布：可用原运行的打包产物补传 npm 包（按原包名与版本上传，成功后写回本运行）。'
        : 'npm 上传未完成：可向仓库查询该版本是否已存在（只查询不重复提交），或完成两步验证后重试。';
    return `<div class="bld-otp-panel" role="note">
      <p class="muted small">${lead}</p>
      <button type="button" class="btn small" data-rel-query="${i_esc(run.id)}">查询版本</button>
      ${canUpload ? `<button type="button" class="btn small" data-rel-upload="${i_esc(run.id)}">补传 npm 包</button>` : ''}
      ${step?.otpRequired ? `
        <label class="field bld-otp-field">验证码
          <input type="text" id="bldRelOtp" value="${i_esc(rel?.otpCode || '')}" autocomplete="off"></label>
        <span class="muted small" role="status">${i_esc(rel?.otpHint || '')}</span>
        <button type="button" class="btn small" data-rel-otp="${i_esc(run.id)}">提交验证码</button>
        <button type="button" class="btn small quiet" data-rel-webauth>网页验证</button>` : ''}
    </div>`;
  }

  function renderReleasePane(v) {
    const rel = state.rel && state.rel.verId === v.id ? state.rel : null;
    const loading = !rel || rel.phase === 'loading';
    const errorBar = rel?.phase === 'error'
      ? `<p class="rel-form-err" role="alert">发布数据读取失败：${i_esc(rel.error || '')} <button type="button" class="btn small" data-rel-refresh>重试</button></p>` : '';
    const runs = (rel?.runs || []).filter((r) => r.status !== 'draft');
    const latest = runs[0] || null;
    const running = runs.find((r) => r.status === 'running') || null;
    const busy = running || rel?.busyStart;
    const versionNoText = versionNo(v) || '（未填版本号）';
    let stepsHtml = '';
    if (latest) {
      stepsHtml = `
        <div class="rel-steps" role="list" aria-label="发布动作清单">
          ${(latest.steps || []).map((s) => relStepRow(s)).join('')}
        </div>
        ${latest.status === 'failed' && latest.error?.message ? `<p class="rel-form-err" role="alert">发布失败：${i_esc(latest.error.message)}</p>` : ''}
        ${latest.status === 'succeeded' ? `<p class="st-ok" role="status">发布成功：v${i_esc(latest.version)}（main 已打标签并推送，范围固化 items.json）</p>` : ''}
        ${npmOutcomePanel(v, latest, rel)}
        <div class="rel-actions">
          ${latest.status === 'failed' || latest.status === 'canceled' ? `<button type="button" class="btn primary" data-rel-retry="${i_esc(latest.id)}">从失败步骤重试</button>` : ''}
          ${running ? `<button type="button" class="btn quiet" data-rel-cancel="${i_esc(running.id)}">取消发布</button>` : ''}
          <button type="button" class="btn small quiet" data-rel-refresh>刷新</button>
        </div>`;
    } else if (!loading) {
      stepsHtml = '<p class="muted small">还没有发布记录。点「发布」开始执行十三步动作清单（前四步是检查：版本号已写入 dev、依赖库版本已发布、版本号与远端无冲突、dev 是干净的；检查不通过会停在对应步骤并给出原因）。</p>';
    }
    return `
      <div class="bld-release-pane">
        <section>
          <div class="rel-publish-bar">
            <button type="button" class="btn primary" data-rel-start="${i_esc(v.id)}"${busy ? ' disabled' : ''} title="点「发布」直接开始执行十三步动作清单；不该发布的版本由前四步检查拦住（失败即停）">${running ? '发布中…' : (rel?.busyStart ? '启动中…' : '发布')}</button>
            <span class="muted small">目标版本 v${i_esc(versionNoText)}；不再弹二次确认，任一步失败即停，可从失败步骤重试。</span>
          </div>
          ${rel?.publishError ? `<p class="rel-form-err" role="alert">${i_esc(rel.publishError)}</p>` : ''}
          ${errorBar}
          ${loading && !errorBar ? '<p class="muted" role="status">正在加载发布数据…</p>' : ''}
          ${stepsHtml}
        </section>
      </div>`;
  }

  /* ---------- ④需求和 Bug 页签（SPEC-24） ---------- */

  function renderItemsPane(v) {
    const rows = (v.items || []);
    const body = rows.length
      ? rows.map((it) => `
        <div class="bld-item-row" data-row-item="${i_esc(it.itemId)}">
          <span class="bld-item-id">${i_esc(it.itemId)}</span>
          <span class="bld-item-title" title="${i_esc(it.title || '')}">${i_esc(it.title || '')}</span>
          <button type="button" class="btn small quiet" data-goto-item="${i_esc(it.itemId)}" title="点开条目详情">详情</button>
        </div>`).join('')
      : '<p class="muted small">暂无关联条目：未发布版本的范围自动为当前已合入条目（待测试且代码已合回 dev）。</p>';
    return `
      <div class="bld-items-pane">
        <p class="muted small">未发布版本自动列出当前已合入的条目；已发布版本读版本计划目录 items.json 的固化结果。点「详情」查看条目。</p>
        <div class="bld-items">${body}</div>
      </div>`;
  }

  function renderDetail(v) {
    if (!v) return '<div class="rel-detail muted">点击上方版本页签查看详情</div>';
    const versionNumber = versionNo(v);
    const delDisabled = buildActions().versionControls(v).deleteDisabled;
    const delBtn = `<button type="button" class="btn small quiet bld-ver-del" data-ver-delete="${i_esc(v.id)}"${delDisabled ? ` disabled title="${publishedOf(v) ? '已发布，版本计划仅可查看；如需调整请新建版本' : '合并中，不可删除'}"` : ''} aria-label="删除 ${i_esc(v.id)}"${delDisabled ? '' : ' title="删除该版本计划（需确认，删除后不可恢复）"'}>删除</button>`;
    let stepBody;
    if (state.step === 'diff') stepBody = renderDiffPane(v);
    else if (state.step === 'release') stepBody = renderReleasePane(v);
    else if (state.step === 'items') stepBody = renderItemsPane(v);
    else stepBody = renderInfoPane(v);
    // REQ-20261218-016 SPEC-01 / SPEC-02：四个页签收进标题栏、在版本名称右侧同排显示（窄屏换行）；
    // 标题栏下的「更新 / 发布于 / 个关联单」元信息行撤除——更新时间与关联单数量改由基本信息
    // 正文（renderInfoPane）展示，发布时间在发布页签已有「发布时间」字段，不在标题栏重复。
    return `
      <div class="rel-detail">
        <header class="rel-detail-head">
          <div class="bld-detail-head-main">
            <h3><strong class="bld-name">${i_esc(versionNumber ? `${v.id} · ${versionNumber}` : v.id)}</strong></h3>
          </div>
          ${renderStepNav()}
          <div class="bld-plan-acts">${delBtn}</div>
        </header>
        ${stepBody}
      </div>`;
  }

  function publishedOf(v) {
    return buildActions().publishedOf(v);
  }

  /* ---------- 新建版本面板（SPEC-01：只填版本号） ---------- */

  function renderCreatePanel() {
    const p = state.createPanel;
    if (!p) return '';
    return `
      <div class="rel-panel-mask" id="bldPanelMask"></div>
      <aside class="rel-panel" role="dialog" aria-label="新建版本计划">
        <header class="rel-panel-head">
          <div class="rel-panel-title"><h3>新建版本计划</h3><p class="side-panel-scope">只填版本号；版本范围自动为当前所有已合入的条目，不需要手选</p></div>
          <button type="button" class="icon-btn" id="bldPanelClose" aria-label="关闭面板">✕</button>
        </header>
        <div class="rel-panel-body">
          <label class="field">版本号（x.y.z 语义化格式，留空自动分配）
            <input id="bldNewVersion" value="${i_esc(p.version)}" placeholder="0.1.0（自动递增，可修改）"></label>
          <p class="muted small">版本号就是之后写进项目、填充各处版本字段的文本；发布检查需求会把它写入 dev 并核对。</p>
          ${p.error ? `<p class="rel-form-err" role="alert">${i_esc(p.error)}</p>` : ''}
        </div>
        <footer class="rel-panel-foot">
          <button type="button" class="btn primary" id="bldCreateBtn" ${p.busy ? 'disabled' : ''}>${p.busy ? '创建中…' : '创建版本计划'}</button>
        </footer>
      </aside>`;
  }

  /* ---------- 确认弹窗（删除版本 / 推送分支） ---------- */

  function renderDeleteConfirm() {
    const m = state.deleteConfirm;
    if (!m) return '';
    const v = (state.data?.versions || []).find((x) => x.id === m.verId);
    if (!v) return '';
    const statusHint = '删除后不可恢复；已发布版本不可删除（如需调整请新建版本）。';
    return `
      <div class="rel-modal-wrap" id="bldDeleteWrap" role="dialog" aria-label="删除版本确认">
        <div class="rel-modal">
          <h3>删除版本（${i_esc(v.id)}）</h3>
          <div class="rel-modal-body">
            <p>版本「<strong>${i_esc(versionNo(v) || v.id)}</strong>」当前状态：${statusChipFor(v)}，共 ${(v.items || []).length} 个关联单。</p>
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

  /* ---------- 分支浏览（沿用既有口径） ---------- */

  // BUG-20260914-011：同步成功后远端列表仍为空的确定性解释（按推送结果细分）。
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
      const pushAttn = remotes.length > 0 && state.remoteSynced && (b.remote || []).length === 0;
      const cur = b.current ? `<div class="bld-branch bld-cur" data-branch="${i_esc(b.current)}" role="button" tabindex="0"><strong>${i_esc(b.current)}</strong> <span class="st st-run">当前</span></div>` : '';
      const local = (b.local || []).filter((x) => x !== b.current).map((x) => `
        <div class="bld-branch" data-branch="${i_esc(x)}" role="button" tabindex="0"><span>${i_esc(x)}</span>${x === 'main' ? '' : `
          <button type="button" class="btn small quiet bld-push${pushAttn ? ' attn' : ''}" data-push="${i_esc(x)}" title="推送到远端">推送</button>`}</div>`).join('');
      const remote = (b.remote || []).map((x) => `<div class="bld-branch bld-remote" data-branch="${i_esc(x)}" role="button" tabindex="0"><span>${i_esc(x)}</span></div>`).join('');
      const remoteEmpty = !remotes.length
        ? '<p class="muted small">（无远端分支：先「和远端同步」或推送本地分支）</p>'
        : state.remoteSynced
          ? remoteSyncedEmptyHint()
          : '<p class="muted small">本地无远端跟踪分支：尚未与远端同步，可点上方「⟳ 和远端同步」拉取并推送；若同步后仍为空，说明推送未成功或远端仓库尚无任何分支（从未推送），可在上方「本地」分组推送分支。</p>';
      const locals = b.local || [];
      const mainBranch = b.mainBranch || (locals.includes('main') ? 'main' : null);
      const mainMissing = locals.length > 0 && !mainBranch;
      const mainHint = mainMissing
        ? `<p class="bld-main-hint" role="note">⚠ 本地缺少 main 分支：发布合并到 main 将报「main 分支不存在」。可到「设置 → Git 工作流」执行初始化（幂等，将在首个提交上补建 main，不推送远端）。</p>`
        : '';
      list = `
        <div class="bld-branch-group"><div class="bld-group-head">本地</div>${cur}${local || '<p class="muted small">（无其他本地分支）</p>'}${mainHint}</div>
        <div class="bld-branch-group"><div class="bld-group-head">远端</div>${remote || remoteEmpty}</div>`;
    }
    const log = state.logBranch ? (() => {
      if (state.logPhase === 'loading') return `<p class="muted">${state.logQuery ? '搜索中…' : '加载提交记录中…'}</p>`;
      if (state.logPhase === 'error') return `<p class="rel-form-err" role="alert">提交记录读取失败：${i_esc(state.logError || '')}</p>`;
      const commits = state.branchLog?.commits || [];
      const inSearch = !!state.logQuery;
      if (inSearch && !commits.length && !state.logError && state.branchLog?.mode !== 'highlight') {
        return `<p class="muted small">没有匹配的提交（关键词：${i_esc(state.logQuery)}）</p>
          <p><button type="button" class="btn small quiet" data-log-search-clear>清除</button></p>`;
      }
      if (!commits.length) return '<p class="muted small">该分支暂无提交</p>';
      const errBar = state.logError ? `<p class="rel-form-err" role="alert">提交记录读取失败：${i_esc(state.logError)} <button type="button" class="btn small" id="bldLogRetry">重试</button></p>` : '';
      const countBar = inSearch && state.branchLog?.query === state.logQuery && !state.logError
        ? (state.branchLog?.mode === 'highlight'
          ? `<div class="bld-log-count small" role="status">高亮 ${Number(state.branchLog.matchedTotal ?? 0)} 处匹配（message / 分支名 / tag）</div>`
          : `<div class="bld-log-count small" role="status">匹配 ${Number(state.branchLog?.matchedTotal ?? 0)} 条 · 保留 ${Number(state.branchLog?.total ?? 0)}/${Number(state.branchLog?.allTotal ?? state.branchLog?.total ?? 0)} 条（含祖先，泳道连通）</div>`)
        : '';
      const heads = Array.isArray(state.branchLog?.heads) ? state.branchLog.heads.filter((x) => x && x.name && x.hash) : [];
      const dual = heads.length >= 2;
      const mergeBase = state.branchLog?.mergeBase || null;
      const unionHint = dual
        ? `<div class="bld-log-union muted small" role="note">并集视图：同时显示 ${i_esc(heads[0].name)} 与 ${i_esc(heads[1].name)} 的提交（含未合并提交）</div>`
        : '';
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
      const hasGG = typeof window !== 'undefined' && !!window.GitgraphJS;
      const treeBox = `<div class="bld-tree" id="bldTreeBox" role="list">${hasGG ? '' : fallbackTreeHtml(commits)}</div>`;
      const total = Number(state.branchLog?.total ?? commits.length);
      const boundary = !inSearch && Number(state.branchLog?.offset ?? 0) + commits.length < total
        ? '<div class="bld-log-eof muted small" role="note">父提交在后续页，轨道继续；此处不是历史起点。</div>'
        : '';
      const size = state.logPageSize;
      const pages = Math.max(1, Math.ceil(total / size));
      const page = Math.min(Math.max(1, state.logPage), pages);
      const start = (page - 1) * size;
      const eof = page === pages
        ? (state.branchLog?.query
          ? `<div class="bld-log-eof muted small" role="note">已到末尾 · 共 ${total} 条匹配</div>`
          : `<div class="bld-log-eof muted small" role="note">已到末尾 · 共 ${total} 条提交（可翻至分支首个提交）</div>`)
        : '';
      return errBar + countBar + unionHint + detail + treeBox + boundary + eof + logPagerHtml(page, pages, size, total);
    })() : '<div class="rel-detail muted">点击左侧分支查看提交记录</div>';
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

  // 清单对比左栏内容签名：可见文件路径顺序 + 各分组展开态（BUG-20261219-005）。点选文件、
  // 右栏加载反馈与重试都只改右栏，左栏签名不变；换版本、折叠 / 展开分组或清单增删文件都会
  // 改变签名。用于识别「同一版本同一清单」的重绘，决定是否恢复左栏滚动位置。
  function f_diffListSignature(list) {
    const groups = Array.from(list.querySelectorAll('[data-diff-grp]'), (el) => `${el.dataset.diffGrp}=${el.getAttribute('aria-expanded')}`);
    const files = Array.from(list.querySelectorAll('[data-diff-file]'), (el) => el.dataset.diffFile);
    return `${groups.join('|')}#${files.join('|')}`;
  }

  // 「添加文件」面板候选列表签名：候选路径集合（BUG-20261220-012）。勾选 / 取消勾选、切换
  // 分类单选、手填输入都只改勾选态或面板状态，不改候选集合，签名不变；候选增删（添加成功、
  // 换版本）或面板关闭再打开时签名不同。与左栏 f_diffListSignature 同口径，用于识别
  // 「同一候选集合」的重绘，决定是否恢复候选列表滚动位置。
  function f_diffAddListSignature(list) {
    return Array.from(list.querySelectorAll('[data-diff-add-file]'), (el) => el.dataset.diffAddFile).join('|');
  }

  // 全量重渲染（rendered 标记供 actions 层判断首帧）。
  function render() {
    const view = $('#buildView');
    if (!view) return;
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
    const rail = `<nav class="bld-rail" aria-label="发布模块导航">${TABS.map(([k, label]) => `<button type="button" class="filter-chip${state.tab === k ? ' active' : ''}" data-bld-tab="${k}">${label}</button>`).join('')}</nav>`;
    let body = '';
    if (state.tab === 'branches') {
      body = renderBranchesPane();
    } else if (!d?.isRepo) {
      body = `<div class="rel-empty"><h3>当前项目不是 git 仓库</h3>
        <p class="muted">发布模块基于 git（版本计划发布、分支浏览与同步）：可在终端执行 git init，或经 <code>atb init</code> 初始化项目（设置模块「Git 工作流」亦有初始化入口）。</p></div>`;
    } else {
      body = `${renderVersionTabsBar()}${renderDetail(selVersion())}`;
    }
    // BUG-20261219-005：左栏是独立滚动容器，整页重绘会把它换成新节点、滚动回到顶部。
    // 重绘前记录左栏滚动位置与内容签名，重绘后签名一致（同版本同一清单：点选文件 /
    // 差异反馈 / 重试只改右栏）就恢复位置；签名不同（换版本、折叠分组、清单变化）沿用原有行为。
    const prevDiffList = view.querySelector('.bld-diff-list');
    const keepDiffScroll = prevDiffList ? { top: prevDiffList.scrollTop, sig: f_diffListSignature(prevDiffList) } : null;
    // BUG-20261220-012：「添加文件」面板候选列表（.bld-diff-add-list）也是独立滚动容器，
    // 勾选候选触发整页重绘后 scrollTop 被重置为 0，视觉上是跳回第一个文件。与左栏同模式：
    // 重绘前记录滚动位置与候选集合签名，重绘后签名一致（勾选态 / 分类单选 / 手填输入变化）
    // 就恢复；签名不同（候选增删、面板收起再打开）沿用原有从头展示行为。
    const prevAddList = view.querySelector('.bld-diff-add-list');
    const keepAddScroll = prevAddList ? { top: prevAddList.scrollTop, sig: f_diffAddListSignature(prevAddList) } : null;
    view.innerHTML = `
      <div class="bld-layout">${rail}<div class="bld-content">${body}</div></div>
      ${d?.isRepo ? renderCreatePanel() : ''}
      ${renderDeleteConfirm()}
      ${renderPushConfirm()}`;
    const nextDiffList = view.querySelector('.bld-diff-list');
    if (keepDiffScroll && nextDiffList && f_diffListSignature(nextDiffList) === keepDiffScroll.sig) {
      nextDiffList.scrollTop = keepDiffScroll.top;
    }
    const nextAddList = view.querySelector('.bld-diff-add-list');
    if (keepAddScroll && nextAddList && f_diffAddListSignature(nextAddList) === keepAddScroll.sig) {
      nextAddList.scrollTop = keepAddScroll.top;
    }
    lockPublishedControls(view);
    bindCommon(view);
    state.rendered = true;
    ensureMainTestTick(); // 全量测试进行中时按最新状态重启秒级进度刷新
    ensureOtpPoll();
  }

  function ensureMainTestTick() {
    return buildActions().ensureMainTestTick(...arguments);
  }
  function ensureOtpPoll() {
    return buildActions().ensureOtpPoll(...arguments);
  }

  // 已发布只读锁：只锁写操作（删除版本 / 发起发布），保留发布续跑豁免（查询 / 验证 / 重试发布入口）。
  // 清单只列已发布版本自身作用域内的写控件——「＋ 新建版本」全局通道（#bldNewBtn /
  // #bldCreateBtn / #bldNewVersion）不在任何版本卡片内，是全局操作（BUG-20261216-016）；
  // 清单对比行与重试（[data-diff-file] / [data-diff-retry]）和条目跳转（[data-goto-item]）是
  // 只读查看，不修改版本数据，都不随「选中版本是否已发布」被禁用或拦截点击
  //（REQ-20261216-015 先移出条目详情；BUG-20261216-020 一并移出新建版本与清单对比行）。
  // 复制分析提示词按钮（[data-diff-prompt]）按 REQ-20261216-017 确认口径随已发布只读锁禁用。
  const PUBLISHED_READ_ONLY = '已发布，版本计划仅可查看；如需调整请新建版本';
  const VERSION_WRITE_CONTROLS = [
    '#bldEditInfo', '[data-ver-delete]', '#bldDeleteGo',
    '[data-rel-start]', '[data-diff-prompt]',
  ].join(',');
  function controlVersion(i_el) {
    const card = i_el.closest?.('[data-ver-id]');
    if (card) return findVersion(card.dataset.verId);
    if (i_el.closest?.('#bldDeleteWrap')) return findVersion(state.deleteConfirm?.verId);
    return selVersion();
  }
  function npmResumeControl(i_el, v) {
    return !!v && buildActions().npmResumable(v)
      && !!i_el.matches?.('[data-rel-start], [data-rel-retry], [data-rel-query], [data-rel-otp], [data-rel-webauth], [data-rel-webauth-cancel], #bldRelOtp');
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
    }
    for (const type of ['click', 'keydown', 'change', 'input']) {
      view.removeEventListener?.(type, stopPublishedEvent, true);
      view.addEventListener(type, stopPublishedEvent, true);
    }
  }

  function bindCommon(view) {
    const q = (s) => view.querySelector(s);
    q('#bldRetryLoad')?.addEventListener('click', () => refresh());
    // 左缘导航
    for (const i_el of view.querySelectorAll('[data-bld-tab]')) {
      i_el.addEventListener('click', () => setTab(i_el.dataset.bldTab));
    }
    // 版本页签行：点页签切换选中；「更多」一次性展开；「＋ 新建版本」开面板
    q('.bld-ver-tabs')?.addEventListener('click', (e) => {
      if (e.target?.closest?.('#bldMoreVers')) {
        buildActions().expandVersions();
        return;
      }
      const tab = e.target?.closest?.('[data-ver-id]');
      if (tab?.dataset?.verId) {
        selectVersion(tab.dataset.verId);
        // 切版本后须经 actions 层 render（含 reconcileLifecycle）：基本信息 / 清单对比 /
        // 发布页签的按版本数据在这里触发加载；视图层裸 render 不会触发。
        buildActions().render();
        window.dispatchEvent?.(new CustomEvent('atb:build-state'));
      }
    });
    q('#bldNewBtn')?.addEventListener('click', () => buildActions().openCreatePanel());
    q('#bldPanelClose')?.addEventListener('click', () => buildActions().closeCreatePanel());
    q('#bldPanelMask')?.addEventListener('click', () => buildActions().closeCreatePanel());
    const versionInput = q('#bldNewVersion');
    versionInput?.addEventListener('input', () => { buildActions().updateCreateDraft({ version: versionInput.value }); });
    versionInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') buildActions().submitCreate(); });
    q('#bldCreateBtn')?.addEventListener('click', () => buildActions().submitCreate());
    // 版本计划内四个页签（SPEC-04）
    for (const i_el of view.querySelectorAll('[data-step]')) {
      i_el.addEventListener('click', () => {
        setStep(i_el.dataset.step);
        window.dispatchEvent?.(new CustomEvent('atb:build-state'));
      });
    }
    // 详情标题栏：删除入口（按当前选中版本）
    for (const i_el of view.querySelectorAll('[data-ver-delete]')) {
      i_el.addEventListener('click', () => buildActions().openDeleteConfirm(i_el.dataset.verDelete));
    }
    q('#bldDeleteCancel')?.addEventListener('click', () => buildActions().closeConfirmation('delete'));
    q('#bldDeleteGo')?.addEventListener('click', () => buildActions().doDelete());
    q('#bldDeleteWrap')?.addEventListener('click', (e) => {
      if (state.deleteBusy || e.target !== e.currentTarget) return;
      buildActions().closeConfirmation('delete');
    });
    // 清单对比（REQ-20261216-016）：点选左栏文件在右栏看差异（选中保持不收起）；分组头
    // 折叠 / 展开；右栏读取失败「重试」重读当前文件；语义差异的折叠段就地展开。
    // 「复制分析提示词」生成并写入剪贴板（REQ-20261216-017）。
    for (const i_el of view.querySelectorAll('[data-diff-file]')) {
      i_el.addEventListener('click', () => buildActions().selectDiffFile(i_el.dataset.diffFile));
    }
    for (const i_el of view.querySelectorAll('[data-diff-grp]')) {
      i_el.addEventListener('click', () => buildActions().toggleDiffGroup(i_el.dataset.diffGrp));
    }
    q('[data-diff-retry]')?.addEventListener('click', () => buildActions().ensureReleaseDiff(true).catch(() => {}));
    q('[data-diff-retry-file]')?.addEventListener('click', () => buildActions().retryDiffFile());
    for (const i_el of view.querySelectorAll('[data-dv-unfold]')) {
      i_el.addEventListener('click', () => buildActions().expandDiffSegment(i_el.dataset.dvUnfold));
    }
    // 清单对比手动补充（REQ-20261216-018 SPEC-05 ～ SPEC-07）：页签右上「添加文件」/
    // 分组旁「＋」/ 面板内勾选与手填 / 行上「移出」。
    q('[data-diff-addopen]')?.addEventListener('click', () => buildActions().openDiffAddPanel(''));
    for (const i_el of view.querySelectorAll('[data-diff-addgroup]')) {
      i_el.addEventListener('click', (e) => {
        e.stopPropagation();
        buildActions().openDiffAddPanel(i_el.dataset.diffAddgroup);
      });
    }
    for (const i_el of view.querySelectorAll('[data-diff-add-file]')) {
      i_el.addEventListener('change', () => buildActions().toggleDiffAddFile(i_el.dataset.diffAddFile, i_el.checked));
    }
    for (const i_el of view.querySelectorAll('[name="bldDiffAddCat"]')) {
      i_el.addEventListener('change', () => buildActions().updateDiffAddCategory(i_el.value));
    }
    const diffAddManual = q('#bldDiffAddManual');
    diffAddManual?.addEventListener('input', function () { buildActions().updateDiffAddManual(this.value); });
    diffAddManual?.addEventListener('keydown', (e) => { if (e.key === 'Enter') buildActions().submitDiffAdd(); });
    // 按目录批量添加（REQ-20261218-017 SPEC-02）：目录输入改动清预览；Enter /「预览目录」
    // 预览，「确认添加」批量登记。
    const diffAddDir = q('#bldDiffAddDir');
    diffAddDir?.addEventListener('input', function () { buildActions().updateDiffAddDir(this.value); });
    diffAddDir?.addEventListener('keydown', (e) => { if (e.key === 'Enter') buildActions().previewDiffAddDir(); });
    q('[data-diff-add-dirpreview]')?.addEventListener('click', () => buildActions().previewDiffAddDir());
    q('[data-diff-add-dirconfirm]')?.addEventListener('click', () => buildActions().confirmDiffAddDir());
    q('[data-diff-add-cancel]')?.addEventListener('click', () => buildActions().closeDiffAddPanel());
    q('[data-diff-add-go]')?.addEventListener('click', () => buildActions().submitDiffAdd());
    for (const i_el of view.querySelectorAll('[data-diff-remove]')) {
      i_el.addEventListener('click', (e) => {
        e.stopPropagation();
        buildActions().removeDiffDeclare(i_el.dataset.diffRemove);
      });
    }
    // 复制分析提示词（REQ-20261216-017 SPEC-02）。
    q('[data-diff-prompt]')?.addEventListener('click', () => buildActions().copyDiffPrompt());
    // 需求和 Bug：点开条目详情——走 app 层官方事件通道（atb:open-item → 切状态视图并开抽屉，
    // app.js 监听端）；window.ATBActions.application 是 action 工厂对象、没有 .app 实例属性，
    // 旧的直接可选链调用恒为空操作（同类陷阱先例见 actions/application.mjs 轮询回调注释，
    // REQ-20261216-015 / BUG-20261216-020 一并修复跳转通道，合并保留事件通道版本）。
    for (const i_el of view.querySelectorAll('[data-goto-item]')) {
      i_el.addEventListener('click', () => {
        window.dispatchEvent?.(new CustomEvent('atb:open-item', { detail: { id: i_el.dataset.gotoItem } }));
      });
    }
    // 发布：一键启动 / 重试 / 取消 / 刷新 / npm 出口
    for (const i_el of view.querySelectorAll('[data-rel-start]')) {
      i_el.addEventListener('click', () => buildActions().doPublishStart());
    }
    for (const i_el of view.querySelectorAll('[data-rel-retry]')) {
      i_el.addEventListener('click', () => buildActions().doPublishRetry(i_el.dataset.relRetry));
    }
    for (const i_el of view.querySelectorAll('[data-rel-cancel]')) {
      i_el.addEventListener('click', () => buildActions().doPublishCancel(i_el.dataset.relCancel));
    }
    q('[data-rel-refresh]')?.addEventListener('click', () => buildActions().refreshReleasePane());
    for (const i_el of view.querySelectorAll('[data-rel-query]')) {
      i_el.addEventListener('click', () => buildActions().doNpmQuery(i_el.dataset.relQuery));
    }
    for (const i_el of view.querySelectorAll('[data-rel-upload]')) {
      i_el.addEventListener('click', () => buildActions().doNpmUpload(i_el.dataset.relUpload));
    }
    const otpInput = q('#bldRelOtp');
    otpInput?.addEventListener('input', () => {
      const rel = state.rel;
      if (rel) rel.otpCode = otpInput.value;
    });
    for (const i_el of view.querySelectorAll('[data-rel-otp]')) {
      i_el.addEventListener('click', () => buildActions().doNpmOtpSubmit());
    }
    q('[data-rel-webauth]')?.addEventListener('click', () => buildActions().doNpmWebAuth());
    q('[data-rel-webauth-cancel]')?.addEventListener('click', () => buildActions().doNpmWebAuthCancel());
    // 分支浏览
    q('#bldFetchBtn')?.addEventListener('click', () => buildActions().doSync());
    q('#bldBranchRefresh')?.addEventListener('click', () => buildActions().loadBranches());
    q('#bldBranchRetry')?.addEventListener('click', () => buildActions().loadBranches());
    q('.bld-branch-split .rel-list')?.addEventListener('click', (e) => {
      const pushBtn = e.target?.closest?.('[data-push]');
      if (pushBtn) {
        e.stopPropagation();
        buildActions().openPushConfirm(pushBtn.dataset.push);
        return;
      }
      const row = e.target?.closest?.('[data-branch]');
      if (row?.dataset?.branch) buildActions().selectBranch(row.dataset.branch);
    });
    const logSearchInput = q('#bldLogSearchInput');
    logSearchInput?.addEventListener('input', () => { buildActions().updateLogQueryInput?.(logSearchInput.value); state.logQueryInput = logSearchInput.value; });
    logSearchInput?.addEventListener('keydown', (e) => { if (e.key === 'Enter') buildActions().submitLogSearch(); });
    q('#bldLogSearchGo')?.addEventListener('click', () => buildActions().submitLogSearch());
    for (const i_el of view.querySelectorAll('[data-log-mode]')) {
      i_el.addEventListener('change', () => buildActions().setLogSearchMode(i_el.dataset.logMode));
    }
    for (const i_el of view.querySelectorAll('[data-log-search-clear]')) {
      i_el.addEventListener('click', () => buildActions().clearLogSearch());
    }
    q('#bldLogRefresh')?.addEventListener('click', () => { if (state.logBranch) buildActions().loadLog(state.logPage); });
    q('#bldLogRetry')?.addEventListener('click', () => buildActions().retryLogPage());
    q('.bld-log-pager')?.addEventListener('click', (e) => {
      const b = e.target?.closest?.('[data-pg]');
      if (!b) return;
      const a = b.dataset.pg;
      if (a === 'prev') buildActions().gotoLogPage(state.logPage - 1);
      else if (a === 'next') buildActions().gotoLogPage(state.logPage + 1);
      else buildActions().gotoLogPage(Number(a));
    });
    q('#bldLogSize')?.addEventListener('change', (e) => buildActions().setLogPageSize(e.target.value));
    for (const i_el of view.querySelectorAll('[data-log-row]')) {
      i_el.addEventListener('click', () => selectLogRow(i_el.dataset.logRow, { toggle: true }));
      i_el.addEventListener('focus', () => selectLogRow(i_el.dataset.logRow));
    }
    // 推送确认弹窗
    q('#bldPushCancel')?.addEventListener('click', () => buildActions().closeConfirmation('push'));
    q('#bldPushGo')?.addEventListener('click', () => buildActions().doPush());
    q('#bldPushWrap')?.addEventListener('click', (e) => {
      if (state.pushBusy || e.target !== e.currentTarget) return;
      buildActions().closeConfirmation('push');
    });
    // 渲染后处理：提交树挂载（vendor 在位时画拓扑图，失败降级行式列表）
    mountTree(view);
  }

  /* ---------- 导出（app.js 装配面） ---------- */

  // 定时发布提醒「去发布」跳转（app.mjs openBuildRelease）：选中版本并落到发布页签。
  function openReleaseTab(verId) {
    const v = verId ? findVersion(verId) : selVersion();
    if (!v) return Promise.resolve();
    selectVersion(v.id);
    state.step = 'release';
    // actions 层 render 含 reconcileLifecycle：发布数据与执行轮询随选中版本接上
    buildActions().render();
    window.dispatchEvent?.(new CustomEvent('atb:build-state'));
    return Promise.resolve();
  }

  function refreshReleasePane() {
    return buildActions().refreshReleasePane();
  }

  // REQ-20261218-015（SPEC-04）：界面语言切换后变更记录即时跟随——i18n 层手动切换语言后派发
  // atb:lang-change，发布模块在此接住并重取基本信息页签的变更记录（重取守卫与加载态见 actions
  // 层 onLangChange / ensureChangelog；模块脚本只加载一次，监听不会随渲染叠加）。
  window.addEventListener('atb:lang-change', () => {
    try { buildActions().onLangChange(); } catch (error) { console.debug('build：语言切换重取变更记录失败，忽略', error); }
  });

  const exports = {
    enter: (project) => buildActions().enter(project),
    refresh,
    render,
    snapshot,
    restoreView,
    applyPendingRestore,
    selectVersion,
    setStep,
    setTab,
    setQuery,
    searchHits,
    selectLogRow,
    openReleaseTab,
    refreshReleasePane,
    state,
    notify,
    notifyState: notify,
  };
  return exports;
})();

window.pkg_ATBBuild = ATBBuild;
