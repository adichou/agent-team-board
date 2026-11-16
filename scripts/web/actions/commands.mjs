// 业务初始值由 action 持有，经典脚本在桥就绪后补齐空容器。
function f_createCommandsState() { return {
    project: null,
    phase: 'idle',    // idle | loading | ready | error
    error: null,
    groups: [],
    initialized: false, // 当前项目看板初始化状态（needsBoard 命令初始化引导依据）
    tab: 'recent',    // recent | all —— 每次进入命令模块默认 recent
    query: '',
    sel: null,        // 当前选中命令名（切换命令参数重置）
    vals: {},         // 参数表单值：'<命令名>|<参数label>' → 字符串
    extra: '',        // 附加参数（空白分隔，逐 token 透传）
    running: false,   // 本模块有在途执行（详情执行 / 轮询中）
    result: null,     // 输出区当前展示的执行结果
    history: [],      // { cmd, at, ok, exitCode, signal, stdout, stderr, durationMs }
    recents: [],      // { name, vals, extra, at } —— 按命令去重，成功执行后刷新
    confirmPending: null, // 高危待确认 { spec, preview }
  }; }

// 前端业务 action。

// REQ-20261007-001：commands 业务流程。状态与显示回调显式传入，DOM 和控件事件留在 View。
// 工厂只建立闭包；API、计时器与持久化均在用户操作或刷新时执行。
function f_createCommandsActions(components) {
  if (components.state && Object.keys(components.state).length === 0) Object.assign(components.state, f_createCommandsState());
  const {
    confirmCommand,
    POLL_MS = 1000,
    RECENT_LIMIT = 10,
    nowTime = () => new Date().toLocaleTimeString(),
    recentKey = (project) => `atb.cmd.recents:${project}`,
    render,
    renderDetail,
    renderList,
    renderHistory,
    renderOutput,
    renderRecent,
    setDetailFeedback,
    state
  } = components;

  function loadRecents(project) {
    if (!project) return [];
    try {
      const raw = localStorage.getItem(recentKey(project));
      const data = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(data)) return [];
      return data
        .filter((r) => r && typeof r === 'object' && typeof r.name === 'string'
          && r.vals && typeof r.vals === 'object' && !Array.isArray(r.vals)
          && Object.values(r.vals).every((v) => typeof v === 'string')
          && typeof r.extra === 'string' && typeof r.at === 'string')
        .slice(0, RECENT_LIMIT);
    } catch { return []; } // localStorage 不可用 / JSON 损坏：回退空（会话内口径）
  }

  function saveRecents(project, recents) {
    if (!project) return;
    try { localStorage.setItem(recentKey(project), JSON.stringify(recents)); } catch (error) { console.debug('commands：最近执行记忆失败（存储不可用），不阻塞执行', error); }
  }

  function findCmd(name) {
    for (const g of state.groups) {
      const c = (g.commands || []).find((x) => x.name === name);
      if (c) return { ...c, groupLabel: g.label };
    }
    return null;
  }

  // 最近记录回填属于命令业务；只回填参数，不自动执行。
  function selectRecent(name) {
    if (!findCmd(name)) return false;
    const recent = state.recents.find((row) => row.name === name);
    if (!recent) return false;
    state.sel = name;
    state.vals = { ...recent.vals };
    state.extra = recent.extra;
    renderRecent();
    renderList();
    renderDetail();
    setDetailFeedback('cmd-fb warn', '已回填该命令最近一次执行参数，核对后可直接执行。');
    return true;
  }

  function argValue(spec, a) {
    return String(state.vals[`${spec.name}|${a.label}`] ?? '').trim();
  }

  function buildArgs(spec) {
    const args = [];
    for (const a of spec.args || []) {
      const v = argValue(spec, a);
      if (!v) continue;
      if (a.flag) args.push(a.flag, v);
      else args.push(v);
    }
    for (const tok of String(state.extra || '').split(/\s+/).filter(Boolean)) args.push(tok);
    return args;
  }

  function previewText(spec) {
    const parts = ['atb', spec.name];
    for (const a of spec.args || []) {
      const v = argValue(spec, a);
      parts.push(a.flag ? `${a.flag} ${v || `<${a.label}>`}` : (v || `<${a.label}>`));
    }
    for (const tok of String(state.extra || '').split(/\s+/).filter(Boolean)) parts.push(tok);
    if (state.project) parts.push('--dir', state.project);
    return `$ ${parts.join(' ')}`;
  }

  function missingRequired(spec) {
    return (spec.args || []).filter((a) => a.required && !argValue(spec, a)).map((a) => a.label);
  }

  async function enter(project) {
    state.project = project ?? null;
    state.tab = 'recent'; // 每次进入命令模块默认显示「最近执行」页签
    // 持久化恢复（BUG-20260921-010）：页面刷新 / 切换项目时从 localStorage 恢复该项目
    // 最近执行；同一会话内重复进入不覆盖（内存态含未落盘的降级数据，见 loadRecents 注释）
    if (state.recentsProject !== (state.project || '')) {
      state.recents = loadRecents(state.project);
      state.recentsProject = state.project || '';
    }
    if (state.phase === 'loading') { render(); return; }
    if (state.phase !== 'ready' || state.loadedProject !== project) await loadCatalog(true);
    else refreshBoardState();
    render();
  }

  async function loadCatalog(force = false) {
    if (!force && state.phase === 'ready') return;
    state.phase = 'loading';
    state.error = null;
    render();
    try {
      const r = await fetch('/api/cli/commands');
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      state.groups = data.groups || [];
      state.phase = 'ready';
      state.loadedProject = state.project;
      refreshBoardState();
    } catch (e) {
      state.phase = 'error';
      state.error = e && e.message ? e.message : String(e);
    }
    render();
  }

  async function refreshBoardState() {
    if (!state.project) { state.initialized = false; return; }
    try {
      const r = await fetch(`/api/board?project=${encodeURIComponent(state.project)}`);
      const data = await r.json().catch(() => ({}));
      state.initialized = !!data.initialized;
    } catch { state.initialized = false; }
  }

  // 执行资格与确认请求由 action 决定；View 只显示确认框并回传点击。
  function onRun(spec) {
    const missing = missingRequired(spec);
    if (missing.length) { setDetailFeedback('cmd-fb warn', `必填项缺失：${missing.join('、')}`); return; }
    if (spec.danger) {
      state.confirmPending = { spec };
      confirmCommand(previewText(spec), () => {
        state.confirmPending = null;
        return doRun(spec);
      }, () => {
        state.confirmPending = null;
        setDetailFeedback('cmd-fb warn', '已取消：高危命令未执行，参数保留。');
      });
      return;
    }
    return doRun(spec);
  }

  async function doRun(spec) {
    const args = buildArgs(spec);
    const preview = previewText(spec);
    state.running = true;
    renderDetail();
    setDetailFeedback('cmd-fb', `已下发：${preview}`);
    try {
      const r = await fetch(`/api/cli/run?project=${encodeURIComponent(state.project || '')}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: spec.name, args }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        state.running = false;
        renderDetail();
        setDetailFeedback('cmd-fb err', data.error || `下发失败：HTTP ${r.status}`);
        return;
      }
      await pollResult(spec);
    } catch (e) {
      state.running = false;
      renderDetail();
      setDetailFeedback('cmd-fb err', `下发失败：${e && e.message ? e.message : e}`);
    }
  }

  function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

  async function pollResult(spec) {
    const P = `?project=${encodeURIComponent(state.project || '')}`;
    for (;;) {
      let r = null;
      let networkFail = false;
      try {
        r = await fetch(`/api/cli/run-status${P}`);
      } catch {
        networkFail = true;
      }
      if (networkFail) {
        // 服务不可达：serve 自动重启（承载本次请求的进程被 kill）属预期——提示重启中并等待恢复
        if (spec.serve) {
          setDetailFeedback('cmd-fb warn', '服务重启中，稍后自动恢复（serve 自动重启，界面短暂断连属预期）');
          await sleep(2000);
          continue;
        }
        withUnknown(spec, '服务不可达或已重启，执行结果未知，可重试。');
        return;
      }
      if (r.status === 404) {
        // 记录丢失（服务重启）：serve → 服务已恢复即成功口径；其余命令 → 结果未知
        if (spec.serve) {
          withDone(spec, { exitCode: 0, stdout: '', stderr: '', durationMs: null, recovered: true });
        } else {
          withUnknown(spec, '服务已重启，执行结果未知（记录丢失），可重试或到终端核实。');
        }
        return;
      }
      const job = await r.json().catch(() => ({}));
      if (!job.running) {
        withDone(spec, job);
        return;
      }
      setDetailFeedback('cmd-fb', '执行中…');
      await sleep(POLL_MS);
    }
  }

  function withDone(spec, job) {
    state.running = false;
    const ok = job.exitCode === 0 && !job.spawnError;
    const rec = {
      cmd: (job.argv || []).join(' '),
      at: nowTime(),
      ok,
      exitCode: job.exitCode,
      signal: job.signal || null,
      stdout: job.stdout || '',
      stderr: job.stderr || '',
      spawnError: job.spawnError || null,
      durationMs: job.durationMs,
      recovered: !!job.recovered,
    };
    state.result = rec;
    state.history.unshift(rec);
    if (state.history.length > 20) state.history.length = 20; // 超出 20 自动淘汰最旧
    if (ok) {
      // 最近执行：按命令去重（重复只占 1 条并刷新到最前），仅成功执行计入
      state.recents = state.recents.filter((x) => x.name !== spec.name);
      state.recents.unshift({ name: spec.name, vals: { ...state.vals }, extra: state.extra, at: nowTime() });
      if (state.recents.length > 10) state.recents.length = 10;
      saveRecents(state.project, state.recents); // 持久化（BUG-20260921-010）：刷新后仍可见
    }
    renderDetail();
    renderRecent();
    renderOutput();
    renderHistory();
    if (rec.recovered) setDetailFeedback('cmd-fb warn', '服务已恢复（serve 重启完成；本次输出经重启丢失属预期）。');
    return null;
  }

  function withUnknown(spec, message) {
    state.running = false;
    const rec = {
      cmd: previewText(spec), at: nowTime(), ok: false, exitCode: null, signal: null,
      stdout: '', stderr: '', spawnError: null, durationMs: null, unknown: true,
    };
    state.result = rec;
    state.history.unshift(rec);
    if (state.history.length > 20) state.history.length = 20;
    renderDetail();
    setDetailFeedback('cmd-fb err', message);
    renderOutput();
    renderHistory();
    return null;
  }

  function retryRun() {
    const spec = state.sel ? findCmd(state.sel) : null;
    if (spec && !state.running) doRun(spec); // 失败就地重试：同命令同参数，表单参数不丢
  }

  function setQuery(raw) { state.query = String(raw ?? ''); renderList(); }
  function switchTab(tab) { if (state.tab === tab) return; state.tab = tab; render(); }
  function selectCommand(name) {
    if (state.sel !== name) { state.vals = {}; state.extra = ''; }
    state.sel = name; renderList(); renderRecent(); renderDetail();
  }
  function updateArgument(name, key, raw) { state.vals[`${name}|${key}`] = raw; }
  function updateExtra(raw) { state.extra = String(raw ?? '').trim(); }
  function selectHistory(index) { state.result = state.history[Number(index)] || null; renderOutput(); }
  function flatCommands() { return state.groups.flatMap(g => (g.commands || []).map(c => ({ ...c, groupLabel: g.label }))); }
  function catalogModel() { const q=String(state.query || '').trim().toLowerCase(); return state.groups.map(g=>({...g,commands:(g.commands || []).filter(c=>!q||`${c.name} ${c.desc || ''}`.toLowerCase().includes(q))})).filter(g=>g.commands.length); }
  function recentModel() { return state.recents.filter(r=>findCmd(r.name)); }
  function commandControls(spec) { const missing=missingRequired(spec),needInit=spec.needsBoard!==false&&!state.initialized; return { missing, needInit, disabled:!!(missing.length||state.running||needInit) }; }

  return { setQuery, switchTab, selectCommand, updateArgument, updateExtra, selectHistory, flatCommands, catalogModel, recentModel, commandControls,
    selectRecent,
    onRun,
    loadRecents,
    saveRecents,
    findCmd,
    argValue,
    buildArgs,
    previewText,
    missingRequired,
    enter,
    loadCatalog,
    refreshBoardState,
    doRun,
    sleep,
    pollResult,
    withDone,
    withUnknown,
    retryRun
  };
}

// 迁移聚合导出（REQ-20261031-001）：action 桥以默认导入取本模块公共接口对象。
export default { createCommandsState: f_createCommandsState, createCommandsActions: f_createCommandsActions };
