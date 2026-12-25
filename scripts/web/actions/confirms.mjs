// 挂起确认域 action：聚合清单 / 详情 / 差异 / 任务状态读取，与已答确认、保留挂起、
// 重新核验（异步任务）、指纹确认继续与解除挂起（BUG-20261128-006：作废待人工确认提交）。
// 两层形态：
// - 数据薄壳（fetchConfirms / fetchConfirm / fetchConfirmDiff / answerConfirm / keepConfirm /
//   fetchConfirmTask / triggerConfirmVerify / confirmContinue / cancelConfirm）：透传原始响应，调用方判定契约。
// - 业务 action（View–Action 契约，行为覆盖见 web-actions/confirms-flow.mjs）：清单收敛
//   （busyId 防打断 / 失败保留旧值）、详情写入、核验触发与任务态读取、保留挂起、草稿作答、
//   挂起原因归类。面板业务编排（seq 迟到丢弃 / busy / 显式归属校验）归本模块；DOM 归 View。
import { i_fetchApi, i_fetchApiResponse } from './http.mjs';
// REQ-20261217-001 SPEC-03：模块间互调改具名导入，不再经 window.ATBActions 全局。
import { i_tasksActions } from './tasks.mjs';

const f_call = (components, pathname, opts = {}) =>
  i_fetchApiResponse(pathname, opts, components.state.project);
const f_post = (components, pathname, payload) => f_call(components, pathname, { method: 'POST', body: payload ?? {} });
const f_withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

const f_fetchConfirms = (components, all) => f_call(components, f_withQuery('/api/confirms', 'all', all ? '1' : null));
const f_fetchConfirm = (components, id) => f_call(components, `/api/confirms/${encodeURIComponent(id)}`);
const f_fetchConfirmDiff = (components, id) => f_call(components, `/api/confirms/${encodeURIComponent(id)}/diff`);
const f_answerConfirm = (components, id, answers) => f_post(components, `/api/confirms/${encodeURIComponent(id)}/answer`, { answers });
const f_keepConfirm = (components, id, payload) => f_post(components, `/api/confirms/${encodeURIComponent(id)}/keep`, payload ?? {});
const f_fetchConfirmTask = (components, id) => f_call(components, `/api/confirms/${encodeURIComponent(id)}/task`);
const f_triggerConfirmVerify = (components, id, payload) => f_post(components, `/api/confirms/${encodeURIComponent(id)}/verify`, payload ?? {});
const f_confirmContinue = (components, id, payload) => f_post(components, `/api/confirms/${encodeURIComponent(id)}/continue`, payload ?? {});
// BUG-20261128-006 解除挂起：作废一条待人工确认提交（服务端人工专属接口；不核验、不补交、不跑测试）。
const f_cancelConfirm = (components, id, payload) => f_post(components, `/api/confirms/${encodeURIComponent(id)}/cancel`, payload ?? {});
// REQ-20261220-004 退回修改（同步）：返回 { ok, itemId, state:'cancelled', idempotent, batchId }；
// 服务端拒绝（非受保护挂起 / 已闭环 / 无记录 → 400，核验或确认任务运行中 → 409）按非 2xx 抛错，
// 错误文案取服务端 error；请求超时口径与其他面板动作一致（60 秒，f_reqFetch）。
async function f_protectedReturn(components, id, payload = {}) {
  const { state } = components;
  return f_reqFetch(`/api/confirms/${encodeURIComponent(id)}/protected-return`, { method: 'POST', body: { reason: payload.reason || '' } }, state.project);
}
// REQ-20261203-004 加载答案：读取条目问题文件 confirm-answers.md（只读文件，服务端解析按问题 ID）。
// 非 2xx 抛错（文案 = 服务端 error），与 answerPending 等面板动作同一通道与超时口径。
const f_fetchConfirmAnswersFile = (components, id) => f_reqFetch(`/api/confirms/${encodeURIComponent(id)}/answers-file`, { method: 'POST', body: {} }, components.state.project);

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/confirms-flow.mjs） ----------

// components 契约：state（confirms 域：{ data, error, busyId, detail: Map }）+ renderConfirmArea()
// 渲染回调。清单任务页置顶卡片与队列横幅共用，是任务模块阻塞呈现的数据源。

// 清单收敛：busyId（面板 / 卡片操作进行中）时跳过防打断表单（force = 操作完成后的强制
// 刷新，绕过守卫）；失败保留上次数据并记录 error（下轮 / 重试自动恢复）；渲染回调始终
// 驱动（错误条 / 卡片重绘归 View）。
async function f_refreshConfirmList(components, { force = false } = {}) {
  const { state } = components;
  if (!force && state.confirms.busyId) return { skipped: true };
  try {
    const r = await i_fetchApi('/api/confirms', {}, state.project);
    state.confirms.data = r;
    state.confirms.error = null;
  } catch (e) {
    state.confirms.error = String(e.message || e);
  }
  components.renderConfirmArea?.();
  return { ok: !state.confirms.error };
}

// 详情纯读：GET 返回载荷（detail 映射写入归 View——迟到丢弃由面板 seq 守卫在 View 判定后
// 才落账；非 2xx 抛错，View 就近显示读取失败并给重试）。
function f_loadConfirmDetailData(components, id) {
  return i_fetchApi(`/api/confirms/${encodeURIComponent(id)}`, {}, components.state.project);
}

// 面板动作请求统一 60 秒客户端超时（BUG-20260923-001：请求悬挂时忙标志与按钮不会永久
// 停在「进行中」；服务端稍后实际完成的结论由轮询回填）。超时按 REQ-20261102-001 规格
// 用 AbortController + setTimeout 实现（BUG-20261202-004 补齐落库）：setTimeout 归页面
// JS 可见计时器，Playwright page.clock 等可测时钟能推进；原生 AbortSignal.timeout 的计时
// 在浏览器内部实现、假时钟推不动，测试口径对不上。请求 settle（成功/失败/超时）后
// clearTimeout，不残留计时器（SC-CONFIRM-34 护栏）。超时错误统一由 action 格式化。
const CONFIRM_REQ_TIMEOUT_MS = 60_000;
function f_confirmRequestError(e) {
  if (e && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
    return `请求超时（${Math.round(CONFIRM_REQ_TIMEOUT_MS / 1000)} 秒无响应）`;
  }
  return e?.message || String(e);
}
const f_reqFetch = (url, opts = {}, project) => {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(new DOMException(`请求超过 ${Math.round(CONFIRM_REQ_TIMEOUT_MS / 1000)} 秒无响应`, 'TimeoutError')),
    CONFIRM_REQ_TIMEOUT_MS,
  );
  return i_fetchApi(url, { ...opts, signal: controller.signal }, project).finally(() => clearTimeout(timer));
};

// 重新核验触发：POST 立即返回任务句柄（服务端异步跑核验与测试，不冻结面板）；
// accepted false 表示未启动（error 说明原因）。观察循环由本模块 watchConfirmTask 管理。
async function f_triggerVerify(components, id) {
  const { state } = components;
  return f_reqFetch(`/api/confirms/${encodeURIComponent(id)}/verify`, { method: 'POST', body: {} }, state.project);
}

// 核验 / 确认任务运行态读取（观察循环轮询通道）：返回 { task }（task 为 null 表示句柄未落账）。
async function f_fetchTaskState(components, id) {
  const r = await i_fetchApi(`/api/confirms/${encodeURIComponent(id)}/task`, {}, components.state.project);
  return r.task || null;
}

// 保持挂起：现场与队列暂停保留（note 可选）。
async function f_keepPending(components, id, note = '') {
  const { state } = components;
  return f_reqFetch(`/api/confirms/${encodeURIComponent(id)}/keep`, { method: 'POST', body: { note } }, state.project);
}

// 分析草稿作答：保存不解除阻塞；返回 { ready, missing? }（齐备提示归 View）。
async function f_answerPending(components, id, answers) {
  const { state } = components;
  return f_reqFetch(`/api/confirms/${encodeURIComponent(id)}/answer`, { method: 'POST', body: { answers } }, state.project);
}

// 确认并继续：开发侧（fingerprint + note + include）为异步任务句柄，分析侧（version）同步确认。
async function f_continuePending(components, id, body) {
  const { state } = components;
  return f_reqFetch(`/api/confirms/${encodeURIComponent(id)}/continue`, { method: 'POST', body }, state.project);
}

// BUG-20261128-006 解除挂起（同步）：返回 { ok, itemId, state:'cancelled', idempotent, batchId }；
// 服务端拒绝（非提交挂起 / 已闭环 / 无记录 → 400，核验或确认任务运行中 → 409）按非 2xx 抛错，
// 错误文案取服务端 error。
async function f_releasePending(components, id, note = '') {
  const { state } = components;
  return f_reqFetch(`/api/confirms/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { note } }, state.project);
}

// 差异读取：返回 { diff }（空差异 = 工作区与 Git 基线一致；语义渲染归 View）。
async function f_loadDiff(components, id, path) {
  const { state } = components;
  const r = await i_fetchApi(`/api/confirms/${encodeURIComponent(id)}/diff?path=${encodeURIComponent(path)}`, {}, state.project);
  return { diff: r.diff || '' };
}

// BUG-20261212-012 归类条点名路径的展示长度上限：超出保留末段、前面以 … 省略
//（完整路径以折叠区原始输出为准）。
const CLASSIFY_PATH_MAX_CHARS = 120;

// 私有：长路径展示截断——保留末段、前面以 … 省略（完整路径以归类条下方的完整原始输出为准，
// BUG-20261212-012）。
function f_shortPathTail(p, max = CLASSIFY_PATH_MAX_CHARS) {
  const s = String(p || '');
  return s.length <= max ? s : `…${s.slice(-max)}`;
}

// 挂起原因归类：把（历史上可能被截断过的）git 机器输出翻译成「人话结论 + 处理指引」。
// 只做建议，不自动重试、不代替人工确认；未知错误如实归「原因未知，附原始输出」，不编造原因。
function f_classifySuspendReason(text, lockProbe, staleLockCleared) {
  const raw = String(text || '');
  if (/^(?:自动提交失败：)?(?:合回前验证失败：|已合回，复验失败：)?关联用例未通过（/u.test(raw)) {
    return {
      kind: 'case-failed',
      cause: '关联用例未通过',
      hint: '查看失败用例和完整输出，修复后重新核验。',
    };
  }
  // BUG-20261224-007：Swift 收口失败聚合分类（编译失败 / 断言失败 / 筛选零匹配等五类计数头，
  // 同一阶段全部失败记录聚合列出）——结论条按类别给出数量，只有零匹配时不因构建进度误报
  // 编译失败；完整标识清单由详情原因区按完整原因逐行展示。causeParts 逐类拆开，供界面按
  // 整词节点命中翻译词条。
  const headLine = raw.split('\n', 1)[0] || '';
  if (/^(?:自动提交失败：)?(?:合回前验证失败：|已合回，复验失败：)?(?:编译失败|断言失败|筛选零匹配|部分未执行|插件能力缺失)\s+\d+\s+条/u.test(headLine)) {
    const parts = [...headLine.matchAll(/(编译失败|断言失败|筛选零匹配|部分未执行|插件能力缺失)\s+(\d+)\s+条/gu)]
      .map(([, label, count]) => `${label} ${count} 条`);
    const zeroOnly = parts.length === 1 && parts[0].startsWith('筛选零匹配');
    return {
      kind: 'swift-closeout',
      cause: parts.join(' · '),
      causeParts: parts,
      hint: zeroOnly
        ? '登记的 Swift 用例筛选没有匹配到执行记录：核对测试目标与方法名登记后重新上报，或交回分析修订用例。'
        : '按各失败类别处理后重新上报；完整标识清单在详情原因区逐行列出。',
    };
  }
  // BUG-20261212-011 误提交的依赖软链接挡住合回：合回前验证对「不是常规文件」的路径
  // 直接抛错（scripts/lib/worktree.mjs），必须先在工作区移除该软链接再重试，反复重试无效。
  if (/不是可安全回带的常规文件：[\s\S]*[\\/]node_modules\s*$/u.test(raw)) {
    return {
      kind: 'non-regular-file',
      cause: '工作分支混入了非常规文件（ATB 依赖软链接 node_modules），挡住合回',
      hint: '直接重试无效：在条目工作区执行 git rm node_modules 移除误提交的软链接并提交，然后回看板点「重新核验」或「确认并继续」重试合回；依赖由工作区上级目录的链接解析',
    };
  }
  if (/permission denied/i.test(raw)) {
    return {
      kind: 'permission',
      cause: 'git 身份无写入权限（权限/身份类，重试无效）',
      hint: '换有权限身份执行：人工在终端补交本单文件后回看板「重新核验」识别人工补交闭环，或修正 .git 权限（ACL）后再操作，不要反复重试',
    };
  }
  if (staleLockCleared || (lockProbe?.lockExists && lockProbe.holderActive === false && !lockProbe.probeError)) {
    return {
      kind: 'stale-lock',
      cause: 'git 残留锁（上次 git 进程异常退出遗留，重试无效）',
      hint: '「确认并继续」会在核实无活动 git 进程后自动清理残留锁并重试补交（处置留痕），也可人工删除 .git/index.lock 后再确认',
    };
  }
  if (/index\.lock/i.test(raw)) {
    return {
      kind: 'index-lock',
      cause: 'git 索引被并发进程占用（瞬时冲突，可重试）',
      hint: '「重新核验」或「确认并继续」即可重试补交',
    };
  }
  // BUG-20261212-012 非常规文件：合回对软链接 / 目录取内容指纹失败（无法按内容核对与带回，
  // 重试无效，需人工处置）。点名具体路径便于定位；软链接/目录本身是确认面板读不到的 Git 原因
  // 数据，归类条只做展示翻译，不改写工作区记录与 CLI 输出的原文。
  const nonRegular = /不是可安全回带的常规文件：(.+)$/m.exec(raw);
  if (nonRegular) {
    return {
      kind: 'non-regular-file',
      cause: `工作区存在无法按内容回带的非常规文件（软链接/目录）：${f_shortPathTail(nonRegular[1].trim())}`,
      hint: '请人工移除该软链接/目录，或改为普通文件并提交后重新核验；直接重试无效。',
    };
  }
  return {
    kind: 'unknown',
    cause: '原因未知（未匹配已知失败归类）',
    hint: '展开完整原始输出结合现场判断，再选择重新核验 / 确认并继续 / 保持挂起',
  };
}

// BUG-20260915-003 待提交范围文案（卡片/面板共用）：计数与文件表/最近核验同源；
// 无法扫描显示「待核对」，不显示误导性 0。纯文案规则，View 留同名薄壳委托。
function f_confirmScopeText(c) {
  if (c.scopeUnknown || c.pendingCount == null) {
    return '待提交：待核对（无法扫描工作区，不显示误导性 0）';
  }
  const base = `待提交：${c.pendingCount} 个路径`;
  if (c.attributedCount == null || c.uncertainCount == null) return base;
  return `${base}（本单可归属 ${c.attributedCount} · 归属待确认 ${c.uncertainCount}）`;
}

// REQ-20261007-001：主页面confirms交互流程，View 注入输入收集与展示回调。
function f_createConfirmInteractionActions(components) {
  const {
    renderConfirmResumeCard = () => {},
    copyDispatchText,
    beginConfirmContinue,
    collectAnalysisAnswers,
    confirmAttrOf = (path) => components.confirmSide.attr?.get(path) || null,
    confirmComponents = () => components,
    confirmPanelMsg,
    confirmReqErr = f_confirmRequestError,
    confirmSide,
    endConfirmContinue,

    loadConfirmDetail,
    poll,
    readConfirmNote,
    refreshConfirms,
    setConfirmButtonsDisabled,
    setConfirmCancelBusy,
    state,
    toast,
    uiConfirm
  } = components;

  async function verifyConfirmItem(id, disabled = false) {
    if (disabled || state.confirms.busyId) return;
    let r;
    try {
      r = await i_confirmsActions.triggerVerify(confirmComponents(), id); // 任务句柄解析在 action
    } catch (e) {
      toast(`核验未启动：${e.message}`, true);
      return;
    }
    if (!r.accepted) {
      toast(`核验未启动：${r.error || '未知原因'}`, true);
      await refreshConfirms(true);
      return;
    }
    await refreshConfirms(true); // 立即渲染运行中进度条
    if (confirmSide.open && confirmSide.id === id) await loadConfirmDetail(true); // 面板同步进入运行态
    // BUG-20260918-004：观察窗口随任务超时口径（不再固定 600 秒时代余量）
    const task = await watchConfirmTask(id, r.task?.timeoutMs ? r.task.timeoutMs + 20_000 : undefined);
    if (!task) return; // 观察超时：进度条与结论由主轮询自然回填，不再叠 toast
    if (task.status === 'failed') {
      toast(`核验失败：${task.error || '未知错误'}`, true);
    } else if (task.status === 'interrupted') {
      toast(`核验已中断：${task.reason || '服务重启'}，请重新核验`, true);
    } else {
      const res = task.result || {};
      if (res.ok) toast(`✓ ${id} 核验通过：提交完整${res.test && !res.test.skipped ? '，测试通过' : ''}`);
      else toast(`核验未通过：${(res.reasons || [])[0] || '见卡片与面板明细'}`, true);
    }
    // 重新核验 = 人工重新核对最新差异：内容/范围变化的拦截解除，确认绑定最新所见
    confirmSide.needsReverify = false;
    await refreshConfirms(true);
    if (confirmSide.open && confirmSide.id === id) await loadConfirmDetail(true);
  }

  async function watchConfirmTask(id, timeoutMs = 60 * 60_000 + 20_000, shouldStop = null) {
    const deadline = Date.now() + timeoutMs;
    let missingSince = 0;
    while (Date.now() < deadline) {
      if (shouldStop && shouldStop()) return null;
      await new Promise((resolve) => setTimeout(resolve, 1000));
      let task = null;
      try {
        task = await i_confirmsActions.fetchTaskState(confirmComponents(), id); // 任务态读取委托 action
      } catch { task = null; }
      if (!task) {
        // 任务句柄尚未落账（刚触发）或服务瞬断：10 秒内容忍轮询，之后放弃观察
        if (!missingSince) missingSince = Date.now();
        else if (Date.now() - missingSince > 10_000) return null;
        continue;
      }
      missingSince = 0;
      if (task.status !== 'running') return task;
    }
    return null;
  }

  async function confirmDraftAction(d) {
    if (confirmSide.busy) return;
    // BUG-20260923-001：面板代 token——同 confirmKeepAction 的迟到隔离口径
    const token = confirmSide.seq;
    const mine = () => confirmSide.open && confirmSide.seq === token && confirmSide.id === d.itemId;
    const answers = collectAnalysisAnswers();
    if (!answers.length) {
      confirmPanelMsg('请至少填写或选择一项再保存草稿', true);
      return;
    }
    confirmSide.busy = true;
    setConfirmButtonsDisabled(true);
    try {
      const r = await i_confirmsActions.answerPending(confirmComponents(), d.itemId, answers); // 草稿作答委托 action
      if (mine()) {
        if (r.ready) confirmPanelMsg('草稿已保存：必答已齐，可「确认并继续」');
        else confirmPanelMsg(`草稿已保存（缺 ${(r.missing || []).join('、')}）：保存草稿不解除阻塞`);
      }
      await refreshConfirms(true);
      if (mine()) await loadConfirmDetail(true);
    } catch (e) {
      if (mine()) confirmPanelMsg(`草稿保存失败：${confirmReqErr(e)}（输入已保留，可重试）`, true);
    } finally {
      if (mine()) {
        confirmSide.busy = false;
        setConfirmButtonsDisabled(false);
      }
    }
  }

  async function confirmContinueAction(d) {
    if (confirmSide.busy) return;
    // BUG-20260923-001：面板代 token——busy 期间面板随时可关；关闭/重开/切换条目（seq 变化）
    // 后旧动作的迟到回包只保留全局刷新（卡片/看板），不写面板局部状态、不复位新面板的忙标志。
    const token = confirmSide.seq;
    const stillMine = () => confirmSide.open && confirmSide.seq === token && confirmSide.id === d.itemId;
    const isDev = d.kind === 'develop';
    let include = null;
    // 必答校验（就地提示，禁用继续）：推荐选项不自动视为已答
    if (!isDev) {
      const answers = collectAnalysisAnswers();
      const answeredIds = new Set(answers.map((a) => a.q));
      const missing = (d.questions || []).filter((q) => q.required && !answeredIds.has(q.id)).map((q) => q.id);
      if (missing.length) {
        confirmPanelMsg(`必答项未完成（缺 ${missing.join('、')}）：完成作答后才能确认并继续`, true);
        return;
      }
      if (!answers.length) {
        confirmPanelMsg('请完成作答后再确认', true);
        return;
      }
      // 先保存答案再确认（确认绑定当前作答）
      confirmSide.busy = true;
      setConfirmButtonsDisabled(true);
      try {
        await i_confirmsActions.answerPending(confirmComponents(), d.itemId, answers);
      } catch (e) {
        if (stillMine()) {
          confirmPanelMsg(`作答保存失败：${confirmReqErr(e)}`, true);
          confirmSide.busy = false;
          setConfirmButtonsDisabled(false);
        }
        return;
      }
    } else {
      // BUG-20260915-003：归属待确认逐项显式选择后才能确认——全局文件不得静默整批归为本单；
      // include 携带「计入本次补交」的路径（排除项保留在工作区）。
      const undet = (d.files || []).filter((f) => (f.group || 'own') === 'undetermined' && f.state !== '已入库');
      const unresolved = undet.filter((f) => !confirmAttrOf(f.path));
      if (unresolved.length) {
        confirmPanelMsg(`确认被拦截：归属待确认项未处理（${unresolved.map((f) => f.path).join('、')}）——每个路径须显式选择「计入本次补交 / 排除」，全局文件不得静默整批归为本单`, true);
        return;
      }
      include = undet.filter((f) => confirmAttrOf(f.path) === 'include').map((f) => f.path);
      confirmSide.busy = true;
      setConfirmButtonsDisabled(true);
    }
    const prev = beginConfirmContinue(isDev);
    // BUG-20261224-006：确认未通过且最新记录带受保护块时保留详情重渲染的按钮文案（见失败分支）
    let keepRendered = false;
    try {
      const body = isDev
        ? {
          fingerprint: d.fingerprint,
          note: String(readConfirmNote() || '').trim(),
          include,
        }
        : { version: d.questionsVersion };
      // BUG-20260915-008：开发侧确认改异步任务——POST 立即返回任务句柄（补交后的测试复验
      // 不再冻结面板），此处轮询至终态后按结果回填；分析侧维持同步确认。
      let r = await i_confirmsActions.continuePending(confirmComponents(), d.itemId, body); // 确认继续委托 action
      if (isDev && r.accepted) {
        await refreshConfirms(true); // 卡片/面板立即显示运行中进度
        // BUG-20260918-004：观察窗口随任务超时口径（不再固定 600 秒时代余量）；
        // BUG-20260923-001：面板关闭/切换即停止观察——服务端任务照常执行，结论由主轮询回填
        const task = await watchConfirmTask(d.itemId, r.task?.timeoutMs ? r.task.timeoutMs + 20_000 : undefined, () => !stillMine());
        if (!stillMine()) return; // 面板已关/已切换：不写已关面板，全局状态交由主轮询
        if (!task) {
          confirmPanelMsg('确认任务仍在运行：进度见任务页卡片，完成后结论自动回填（本面板稍后自动刷新）');
          return;
        }
        if (task.status === 'failed') {
          confirmPanelMsg(`确认失败：${task.error || '未知错误'}（可重试）`, true);
          await refreshConfirms(true);
          await loadConfirmDetail(true);
          return;
        }
        if (task.status === 'interrupted') {
          confirmPanelMsg(`确认已中断：${task.reason || '服务重启'}，请重新确认`, true);
          await refreshConfirms(true);
          await loadConfirmDetail(true);
          return;
        }
        r = task.result || { ok: false, reasons: ['任务完成但未返回结论'] };
      }
      if (r.ok) {
        if (isDev) {
          const n = (r.supplementCommits || []).length;
          confirmPanelMsg(`已确认恢复：${n ? `补交 ${n} 组提交` : '无需补交（已完整入库）'}，核验通过，队列已恢复；条目验收仍走「确认完成」`);
          toast(`✓ ${d.itemId} 已确认恢复：队列继续`);
        } else {
          // BUG-20260920-003：不再宣称「正在继续当前条目分析」——确认只是答案回传 + 进入续跑
          // 队列；Agent 侧续跑要等人工把续跑提示词粘贴发送到调度会话后才发生（见下方自动复制）
          confirmPanelMsg('已确认并加入续跑队列：正在自动复制续跑提示词，请按下方引导到 AI Agent 会话粘贴发送');
          toast(`✓ ${d.itemId} 已确认：答案回传续跑`);
        }
        await refreshConfirms(true);
        await loadConfirmDetail(true);
        await poll();
        // BUG-20260920-003：分析确认且排队成功 → 自动复制一次当前分析批次的完整续跑提示词
        //（来源 = /api/refine/current?batchId=，与批量完善面板「提示词」页签同一事实源，不新建
        // 批次）；确认失败 / 草稿 / 保持挂起不触发；轮询 / 刷新 / 重开面板不自动覆盖剪贴板；
        // BUG-20260923-001：面板已被关闭/切换时不自动复制（重开面板走显式复制入口）
        if (stillMine() && !isDev && d.itemId) void fetchAndCopyResumePrompt(d, r.batchId || d.batchId || null);
      } else {
        // BUG-20260915-003：内容或候选范围变化 → 确认键停用直至「重新核验」重新核对
        if ((r.reasons || []).some((x) => /内容已变|重新核验|内容指纹/.test(String(x)))) {
          confirmSide.needsReverify = true;
        }
        confirmPanelMsg(`确认未通过，保持挂起：\n· ${(r.reasons || ['未知原因']).join('\n· ')}`, true);
        await refreshConfirms(true);
        await loadConfirmDetail(true);
        // BUG-20261224-006：确认未通过且最新记录带受保护块（重试被受保护拦截回写）时，详情重渲染
        // 的主按钮已是「确认合回」——收尾保留重渲染文案，不回填忙前「确认并继续」，否则人工的
        // 确认合回入口被盖掉、记录带块也点不到；其余失败（无块）维持回填忙前文案的既有口径。
        keepRendered = Boolean(state.confirms.detail.get(d.itemId)?.protectedBlock);
      }
    } catch (e) {
      if (stillMine()) confirmPanelMsg(`确认失败：${confirmReqErr(e)}（可重试）`, true);
    } finally {
      if (stillMine()) {
        confirmSide.busy = false;
        setConfirmButtonsDisabled(false);
        endConfirmContinue(prev, confirmSide.needsReverify === true, { keepRendered });
      }
    }
  }

  async function confirmKeepAction(d) {
    if (confirmSide.busy) return;
    // BUG-20260923-001：面板代 token——关闭/重开（seq 变化）后旧动作的迟到收尾不复位新面板状态
    const token = confirmSide.seq;
    const mine = () => confirmSide.open && confirmSide.seq === token && confirmSide.id === d.itemId;
    const note = String(readConfirmNote() || '').trim();
    confirmSide.busy = true;
    setConfirmButtonsDisabled(true);
    try {
      await i_confirmsActions.keepPending(confirmComponents(), d.itemId, note);
      if (mine()) confirmPanelMsg('已保持挂起：现场与队列暂停保留（取消队列须显式终止任务或恢复领取）');
      toast(`已保持挂起 ${d.itemId}`);
      await refreshConfirms(true);
      if (mine()) await loadConfirmDetail(true);
    } catch (e) {
      if (mine()) confirmPanelMsg(`保持挂起失败：${confirmReqErr(e)}`, true);
    } finally {
      if (mine()) {
        confirmSide.busy = false;
        setConfirmButtonsDisabled(false);
      }
    }
  }

  // BUG-20261128-006 解除挂起：不核验、不补交、不跑测试，直接作废这条「待人工确认提交」。
  // 适用场景：这一轮不再补交（例如条目将被退回已计划重新排队）——「重新核验 / 确认并继续」都会
  // 重跑合回前验证，实现没完成时必然失败，此前没有任何入口能关掉这条挂起。
  // 流程：先弹确认对话框（危险操作样式，说明后果与不可撤销）；对话框点「取消」或按 Esc 不发任何
  // 请求。确认后：按钮进入「正在解除…」在途态（其余操作按钮一并禁用，面板可随时关闭）→ POST。
  // 成功：面板提示「已解除挂起」，刷新清单与看板（卡片离开活动清单、队列阻塞横幅随之消失）；
  // 记录已作废，面板内不再有可操作对象，操作按钮保持停用；条目状态不变。
  // 失败：面板提示「解除挂起失败：<原因>（可重试）」，记录保持 waiting，按钮恢复可用，可重试。
  // 迟到隔离沿用面板代 token（同 confirmKeepAction）：面板已关闭 / 切换时只保留全局刷新。
  async function confirmCancelAction(d) {
    if (confirmSide.busy) return;
    const confirmed = await uiConfirm({
      title: '解除挂起',
      message: `将作废 ${d.itemId} 的待人工确认提交记录：队列恢复派发，不会核验、不会补交、不运行测试，条目状态保持不变。此操作不可撤销。`,
      confirmText: '解除挂起',
      cancelText: '取消',
      danger: true,
    });
    if (!confirmed) return;
    const token = confirmSide.seq;
    const mine = () => confirmSide.open && confirmSide.seq === token && confirmSide.id === d.itemId;
    const note = String(readConfirmNote() || '').trim();
    confirmSide.busy = true;
    setConfirmButtonsDisabled(true);
    setConfirmCancelBusy(true);
    let released = false;
    try {
      await i_confirmsActions.releasePending(confirmComponents(), d.itemId, note); // 解除挂起委托 action
      released = true;
      if (mine()) {
        confirmPanelMsg(`已解除挂起：${d.itemId}：记录已作废，队列已恢复派发；条目仍为开发中，可退回已计划或继续处理`);
        toast(`✓ ${d.itemId} 已解除挂起：记录已作废`);
      }
      await refreshConfirms(true);
      await poll();
    } catch (e) {
      if (mine()) confirmPanelMsg(`解除挂起失败：${confirmReqErr(e)}（可重试）`, true);
    } finally {
      if (mine()) {
        confirmSide.busy = false;
        // 失败：按钮恢复可用（可重试）；成功：记录已作废，面板内不再有可操作对象，按钮保持停用
        setConfirmButtonsDisabled(released);
        setConfirmCancelBusy(false, released);
      }
    }
  }

  // REQ-20261220-004 SPEC-04 退回修改（受保护挂起的人工处置）：先弹确认对话框（危险操作样式），
  // 原因取面板「退回原因」输入框——空原因就地提示、不发请求（服务端同样必填校验）。确认后按钮
  // 进入在途态 → POST protected-return；成功：挂起作废（闭环关闭）、条目保持开发中、工作区保留
  //（开发方可修改后重新上报），刷新清单与看板；失败：面板提示可重试，记录保持 waiting。
  // 迟到隔离沿用面板代 token（同 confirmCancelAction）。
  async function confirmReturnAction(d) {
    if (confirmSide.busy) return;
    const reason = String(document.getElementById('confirmReturnReason')?.value || '').trim();
    if (!reason) {
      confirmPanelMsg('退回原因必填：请写明为什么退回（人工看过差异后的处置说明）', true);
      document.getElementById('confirmReturnReason')?.focus();
      return;
    }
    const confirmed = await uiConfirm({
      title: '退回修改',
      message: `将退回 ${d.itemId} 的受保护改动：挂起作废，条目保持开发中，工作区现场保留，开发方可修改后重新上报。退回原因：${reason}`,
      confirmText: '退回修改',
      cancelText: '取消',
      danger: true,
    });
    if (!confirmed) return;
    const token = confirmSide.seq;
    const mine = () => confirmSide.open && confirmSide.seq === token && confirmSide.id === d.itemId;
    confirmSide.busy = true;
    setConfirmButtonsDisabled(true);
    let returned = false;
    try {
      await i_confirmsActions.protectedReturn(confirmComponents(), d.itemId, { reason });
      returned = true;
      if (mine()) {
        confirmPanelMsg(`已退回修改：${d.itemId}：挂起已作废，条目保持开发中，工作区现场保留；开发方可修改后重新上报`);
        toast(`✓ ${d.itemId} 已退回修改`);
      }
      await refreshConfirms(true);
      await poll();
    } catch (e) {
      if (mine()) confirmPanelMsg(`退回失败：${confirmReqErr(e)}（可重试）`, true);
    } finally {
      if (mine()) {
        confirmSide.busy = false;
        setConfirmButtonsDisabled(returned);
      }
    }
  }

  async function fetchAndCopyResumePrompt(d, batchId = null) {
    const confirms = state.confirms, project = state.project;
    const mine = () => state.confirms === confirms && state.project === project;
    if (!d || !d.itemId || confirms.resumeBusy) return;
    confirms.resumeBusy = true;
    confirms.resume ||= new Map();
    confirms.resume.set(d.itemId, { status: 'fetching', prompt: null, error: null });
    renderConfirmResumeCard(d);
    try {
      const r = await i_tasksActions.resumeRefinePrompt({ state }, batchId);
      if (!mine()) return;
      const prompt = String(r?.batch?.prompt || '').trim();
      if (!prompt) {
        confirms.resume.set(d.itemId, { status: 'empty', prompt: null, error: null });
      } else {
        const copied = await copyDispatchText(prompt);
        if (!mine()) return;
      confirms.resume.set(d.itemId, { status: copied ? 'copied' : 'copy-failed', prompt, error: null });
      }
    } catch (e) {
      if (mine()) confirms.resume.set(d.itemId, { status: 'fetch-failed', prompt: null, error: String(e.message || e) });
    } finally {
      confirms.resumeBusy = false;
      if (mine()) renderConfirmResumeCard(d);
    }
  }

  async function recopyResumePrompt(d) {
    const confirms = state.confirms, project = state.project;
    const mine = () => state.confirms === confirms && state.project === project;
    const st = d && d.itemId ? confirms.resume.get(d.itemId) : null;
    if (!st || !st.prompt || confirms.resumeBusy) return;
    confirms.resumeBusy = true;
    renderConfirmResumeCard(d);
    try {
      const copied = await copyDispatchText(st.prompt);
      if (mine()) st.status = copied ? 'copied' : 'copy-failed';
    } finally {
      confirms.resumeBusy = false;
      if (mine()) renderConfirmResumeCard(d);
    }
  }

  // REQ-20261203-004 加载答案：读取问题文件 confirm-answers.md，按问题 ID 把答复回填到面板输入框。
  // 只改界面显示、不写确认记录（仍需人工保存草稿或确认并继续才落盘）；失败如实提示、表单不动、
  // 按钮恢复可点可重试。补充说明在已有答复时不并入输入框（答复优先），无答复时以补充说明兜底。
  async function confirmLoadAnswersAction(d) {
    if (confirmSide.busy) return;
    // 面板代 token：busy 期间面板关闭 / 重开 / 换条目后，旧请求的迟到回包不再写新面板。
    const token = confirmSide.seq;
    const mine = () => confirmSide.open && confirmSide.seq === token && confirmSide.id === d.itemId;
    const btn = document.querySelector('#confirmLoadAnswersBtn');
    confirmSide.busy = true;
    setConfirmButtonsDisabled(true);
    if (btn) btn.disabled = true;
    try {
      const r = await i_confirmsActions.fetchConfirmAnswersFile(confirmComponents(), d.itemId);
      if (!mine()) return;
      const answers = r.answers || {};
      let filled = 0;
      for (const field of document.querySelectorAll('#confirmForm [data-cq]')) {
        const a = answers[field.dataset.cq];
        if (!a) continue;
        const value = a.answer ? a.answer : (a.note || '');
        field.value = value;
        filled += 1;
      }
      if (filled) toast(`已从问题文件加载 ${filled} 项答复，保存草稿或确认并继续后生效`);
      else if (mine()) confirmPanelMsg('问题文件里没有与当前问题对应的答复', true);
      // BUG-20261222-009：回填完成后按读取响应的超长清单即时提示（题号 + 实际字数 + 400 字上限，
      // 服务端按「答复优先、补充说明兜底」的最终值判定，与本面板保存校验同源）——超长内容仍已
      // 回填输入框供人工修改，保存校验保持既有兜底不变。多行经面板消息按行呈现，i18n 逐行命中
      // 动态词条（中英同步见 scripts/web/i18n.js）。
      const overruns = Array.isArray(r.overruns) ? r.overruns : [];
      if (overruns.length && mine()) {
        confirmPanelMsg(overruns.map((o) => `${o.id} ${o.length} 字，超过上限 ${o.limit} 字`).join('\n'), true);
      }
    } catch (e) {
      if (mine()) toast(confirmReqErr(e), true);
    } finally {
      if (mine()) {
        confirmSide.busy = false;
        setConfirmButtonsDisabled(false);
        if (btn) btn.disabled = false;
      }
    }
  }

  return { confirmKeepAction, confirmCancelAction, confirmReturnAction, fetchAndCopyResumePrompt, recopyResumePrompt, watchConfirmTask, verifyConfirmItem, confirmDraftAction, confirmContinueAction, confirmLoadAnswersAction };
}

// 分析答复归一：文本去空白，与所选方案不同的补充意见合并，空答复不保存。
function f_normalizeAnalysisAnswers(inputs) {
  const answers = [];
  for (const row of inputs) {
    const picked = row.picked || '', text = String(row.text || '').trim();
    const merged = picked && text && text !== picked ? `${picked}（补充：${text}）` : text || picked;
    if (merged) answers.push({ q: row.q, text: merged });
  }
  return answers;
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_confirmsActions = { fetchConfirms: f_fetchConfirms, fetchConfirm: f_fetchConfirm, fetchConfirmDiff: f_fetchConfirmDiff, answerConfirm: f_answerConfirm, keepConfirm: f_keepConfirm, fetchConfirmTask: f_fetchConfirmTask, triggerConfirmVerify: f_triggerConfirmVerify, confirmContinue: f_confirmContinue, cancelConfirm: f_cancelConfirm, protectedReturn: f_protectedReturn, fetchConfirmAnswersFile: f_fetchConfirmAnswersFile, refreshConfirmList: f_refreshConfirmList, loadConfirmDetailData: f_loadConfirmDetailData, confirmRequestError: f_confirmRequestError, triggerVerify: f_triggerVerify, fetchTaskState: f_fetchTaskState, keepPending: f_keepPending, answerPending: f_answerPending, continuePending: f_continuePending, releasePending: f_releasePending, loadDiff: f_loadDiff, classifySuspendReason: f_classifySuspendReason, confirmScopeText: f_confirmScopeText, createConfirmInteractionActions: f_createConfirmInteractionActions, normalizeAnalysisAnswers: f_normalizeAnalysisAnswers };
