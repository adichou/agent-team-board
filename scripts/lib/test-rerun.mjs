// 全量测试失败用例重跑核心（发版侧 main 全量测试与开发侧合回后全量测试共用入口）。
// 口径基准：定时任务既有重跑（scripts/lib/cron-tasks.mjs 的 f_rerunFailures）——失败清单按
// 所属测试文件分组，逐文件执行 `node --test --test-name-pattern <整组正则> <文件>`（参数以
// 数组传递、不经 shell 拼接；正则为逐用例 ^用例名$ 转义后以 | 连接），最多两轮；某一轮转
// 通过的用例移出失败集不再进入下一轮；重跑输出里取不到某用例的 ok / not ok 结果（启动失败、
// 进程级错误、被终止、空输出）时该用例按仍失败处理并保留首轮错误信息，同时生成「第 N 轮
// 重跑未取得结果」注记附现场诊断（组数 / 启动失败 / 退出码非 0 / 空输出 / 首组输出摘要）。
// 与定时任务的差异只有三点，都由调用方传入或带回：执行目录（发版侧为首轮的 main 隔离
// 工作树、开发侧为项目根）、总预算（budgetLeftMs，重跑只能使用本次全量测试总时限的剩余
// 部分，耗尽即终止在跑重跑、后续组不再发起）、进度落账通道（onProgress 回调先于每组执行
// 调用，由调用方写进各自的留痕面）。
// 子进程经 lite-child_process 门面以独立进程组启动（detached，与定时任务、确认测试执行器
// 同构），超时 / 预算耗尽按组整组终止、不留孤儿进程；定时器显式从 lite-timer 导入
//（REQ-20261212-004 起取代「裸名 + 测试注入」约定，未 t_mock 时原样转发原生）。
// 定时任务侧的重跑保持现有实现不动（本模块不回接 cron-tasks.mjs 的执行路径）。
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';
import { i_parseTapFailures } from './tap-parse.mjs';
// BUG-20261218-011：JS 测试文件的重跑运行器经 JS 栈目录唯一事实源推导（项目 test 脚本为
// node --test 形态且声明 TS 加载器时前置同一加载器），与 npm test 的失败现场口径一致；其余
// 扩展名的重跑组维持既有裸 node --test（不在本单范围）。
import { i_jsTestRunnerOf } from './stack-support/js/lintest-info.mjs';
import { i_languageOfFilePath } from './stack-support/lang-router.mjs';

// 最多两轮重跑（与定时任务 RERUN_MAX_ROUNDS 同值同义）。
const f_RERUN_MAX_ROUNDS = 2;
// 单个文件一次重跑的等待上限（与定时任务 RERUN_TIMEOUT_MS 同值同义：10 分钟，与仓库
// 「整个测试文件一次运行」的既有超时上限对齐）。传入总预算更紧时按剩余预算执行。
const f_RERUN_TIMEOUT_MS = 10 * 60_000;
// 重跑输出截断上限（防长输出撑爆留痕；与定时任务同值）。
const f_OUTPUT_MAX_CHARS = 120_000;

function f_escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 私有：重跑子进程错误文本（Error 取 message，其余原样字符串化）。
function f_spawnErrorText(error) {
  return String(error instanceof Error ? error.message : error || '');
}

// 私有：整组终止重跑子进程。子进程以独立进程组启动后，按负号 pid 向整组投递 SIGKILL——
// node --test 再拉起的下层测试执行进程一并结束、不留孤儿；整组投递失败（ESRCH 等竞态，
// 进程可能已自行退出）回退直接终止；Windows 无独立进程组，直接终止。
function f_killRerunChild(child) {
  try {
    if (process.platform === 'win32') child.kill('SIGKILL');
    else process.kill(-child.pid, 'SIGKILL');
  } catch {
    try {
      child.kill('SIGKILL');
    } catch (e) {
      console.warn('补充终止重跑子进程失败（进程可能已自行退出，不阻断）', e && e.message ? e.message : e);
    }
  }
}

// 私有：把一轮重跑各组 spawn 的现场收敛成一行诊断（组数 / 启动失败 / 退出码非 0 / 空输出 /
// 首组输出首段），拼进「未取得结果」注记——与定时任务 f_rerunDiagnose 同口径。
function f_rerunDiagnose(spawns) {
  const spawnFailed = spawns.filter((s) => s.error).length;
  const nonZero = spawns.filter((s) => !s.error && s.code !== 0).length;
  const emptyOut = spawns.filter((s) => !s.error && !s.outputLength).length;
  let text = `重跑 ${spawns.length} 组，启动失败 ${spawnFailed}，退出码非 0 ${nonZero}，空输出 ${emptyOut}`;
  const first = spawns.find((s) => !s.error && s.outputLength > 0);
  if (first) {
    text += `；首组输出「${first.outputHead.replace(/\s+/g, ' ').trim().slice(0, 90) || '（空白）'}」`;
  }
  return text;
}

// 私有：执行一个文件组的重跑（<运行器> --test-name-pattern <正则> <文件>，在 projectRoot
// 里执行；runner 为 BUG-20261218-011 按文件语言推导的运行器——JS 文件取 JS 栈推导结果，
// 项目口径声明加载器时前置同一加载器，其余文件维持裸 node --test）。timeoutMs 毫秒未结束时
// 整组终止并返回 null（按未取得结果处理）；启动失败 / 进程级
// 错误返回 error 非空且 code 为 null；正常结束返回退出码与输出。
async function f_runRerunGroup({ projectRoot, pattern, file, timeoutMs, runner }) {
  const argv = [...runner.args, '--test-name-pattern', pattern, file];
  let child;
  try {
    child = liteChildProcess.spawn(runner.command, argv, {
      cwd: projectRoot,
      detached: process.platform !== 'win32',
    });
  } catch (error) {
    return { code: null, output: '', error: f_spawnErrorText(error) };
  }
  let out = '';
  child.stdout?.on('data', (c) => { out += c; });
  child.stderr?.on('data', (c) => { out += c; });
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const done = (v) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(v);
    };
    child.on('error', (err) => done({ code: null, output: String(out), error: f_spawnErrorText(err) }));
    child.on('close', (code) => done({ code, output: String(out).slice(0, f_OUTPUT_MAX_CHARS) }));
    timer = setTimeout(() => {
      f_killRerunChild(child); // 到点：挂住的重跑整组终止，结果按 null（未取得结果）处理
      done(null);
    }, Math.max(1, timeoutMs));
    if (timer && typeof timer.unref === 'function') timer.unref();
  });
}

// 包内协作：对首轮失败清单执行最多两轮失败用例重跑。failures 就地更新——转通过者被移出
//（元素不再留在数组里），仍失败者更新为最新错误信息与 rerunRounds 轮次（未取得结果的保留
// 首轮错误信息）；onProgress 在每组重跑发起前调用（先落账再执行，进度对核对面可见），参数
// 为 { round, fileIndex, fileCount }。
// budgetLeftMs 为本次全量测试总时限的剩余毫秒（含全部重跑）：null / Infinity 按不限预算处理
//（仍受单文件 10 分钟上限）；≤0 表示首轮已把预算用完，不再发起任何重跑并置 budgetExhausted。
// 返回 { rounds, passedOnRerun, notes, budgetExhausted, elapsedMs }：passedOnRerun 元素为
// { name, file, firstMessage, round }；notes 为「未取得结果」注记；elapsedMs 为重跑总耗时
//（调用方把它计进本次全量测试的总耗时）。取不到文件位置的失败用例无法按文件重跑：保持首轮
// 失败原样（不发起、不计未取得结果），清单里全是这类用例时直接按零轮返回。
export async function i_rerunTestFailures({ projectRoot, failures, budgetLeftMs = null, onProgress = () => {} }) {
  const startedMs = Date.now();
  const passedOnRerun = [];
  const notes = [];
  let rounds = 0;
  let budgetExhausted = false;
  const hasBudget = budgetLeftMs !== null && Number.isFinite(Number(budgetLeftMs));
  if (hasBudget && Number(budgetLeftMs) <= 0) {
    return { rounds: 0, passedOnRerun, notes, budgetExhausted: true, elapsedMs: 0 };
  }
  const deadlineMs = hasBudget ? Date.now() + Number(budgetLeftMs) : null;
  if (!failures.some((f) => f && f.file)) {
    return { rounds: 0, passedOnRerun, notes, budgetExhausted, elapsedMs: 0 }; // 没有可按文件重跑的用例
  }
  // BUG-20261218-011：JS 测试文件的重跑运行器按项目清单 test 脚本一次推导（重跑对齐 npm test
  // 所用口径——清单声明加载器时前置同一加载器；显式任务设置声明面向登记用例运行入口，重跑侧
  // 无该通道）。非 JS 文件的重跑组维持既有裸 node --test。
  const jsRunner = i_jsTestRunnerOf(projectRoot);
  for (const f of failures) f.firstMessage = f.message; // 首轮现场（转通过留痕用）
  while (rounds < f_RERUN_MAX_ROUNDS && failures.length && !budgetExhausted) {
    rounds += 1;
    const byFile = new Map();
    const noFile = [];
    for (const f of failures) {
      if (f.file) {
        if (!byFile.has(f.file)) byFile.set(f.file, []);
        byFile.get(f.file).push(f);
      } else {
        noFile.push(f); // 取不到文件位置：保持首轮失败，随仍失败清单一起留下
      }
    }
    const stillFailed = [...noFile];
    const passed = [];
    let missingResults = false;
    let fileIndex = 0;
    const roundSpawns = []; // 本轮各组重跑现场（未取得结果时收敛进注记）
    for (const [file, group] of byFile) {
      fileIndex += 1;
      onProgress({ round: rounds, fileIndex, fileCount: byFile.size });
      const remaining = deadlineMs === null ? null : deadlineMs - Date.now();
      if (remaining !== null && remaining <= 0) {
        // 剩余总预算耗尽：本组不再发起，相关用例按未取得结果处理；后续组与后续轮一并停止
        budgetExhausted = true;
        for (const f of group) { f.rerunRounds = rounds; stillFailed.push(f); }
        roundSpawns.push({ file, code: null, error: '剩余总预算耗尽，未再发起重跑', outputLength: 0, outputHead: '' });
        missingResults = true;
        continue;
      }
      const timeoutMs = remaining === null ? f_RERUN_TIMEOUT_MS : Math.min(f_RERUN_TIMEOUT_MS, remaining);
      const pattern = group.map((f) => `^${f_escapeRegex(f.name)}$`).join('|');
      const runner = i_languageOfFilePath(file) === 'js' ? jsRunner : { command: 'node', args: ['--test'] };
      const res = await f_runRerunGroup({ projectRoot, pattern, file, timeoutMs, runner });
      if (res === null) {
        // 到点被整组终止：剩余预算紧于单文件上限时即预算耗尽（后续组与后续轮一并停止）
        if (remaining !== null && remaining <= f_RERUN_TIMEOUT_MS) budgetExhausted = true;
        for (const f of group) { f.rerunRounds = rounds; stillFailed.push(f); }
        roundSpawns.push({ file, code: null, error: '重跑超时被终止', outputLength: 0, outputHead: '' });
        missingResults = true;
        continue;
      }
      roundSpawns.push({ file, code: res.code, error: res.error || '', outputLength: res.output.length, outputHead: res.output });
      const reportedFailures = i_parseTapFailures(res.output);
      const reportedPasses = new Set(Array.from(
        (res.output || '').matchAll(/^ok\s+\d+\s+-\s+(.+)$/gm),
        (match) => match[1].trim(),
      ));
      for (const f of group) {
        const reportedFailure = reportedFailures.find((result) => result.name === f.name);
        if (!reportedFailure && reportedPasses.has(f.name)) {
          passed.push(f); // 本轮转通过：移出失败集，不再进入下一轮
          continue;
        }
        if (!reportedFailure) missingResults = true;
        if (reportedFailure?.message) f.message = reportedFailure.message; // 仍失败更新为最新错误；未取得结果保留首轮错误
        f.rerunRounds = rounds;
        stillFailed.push(f);
      }
    }
    if (missingResults) notes.push(`第 ${rounds} 轮重跑未取得结果：相关用例按仍失败处理（诊断：${f_rerunDiagnose(roundSpawns)}）`);
    for (const f of passed) {
      passedOnRerun.push({ name: f.name, file: f.file, firstMessage: f.firstMessage || f.message, round: rounds });
    }
    failures.length = 0;
    failures.push(...stillFailed);
  }
  return { rounds, passedOnRerun, notes, budgetExhausted, elapsedMs: Date.now() - startedMs };
}
