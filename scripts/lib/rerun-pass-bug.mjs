// REQ-20261215-001 全量测试「首轮失败、重跑转通过」用例的自动提 Bug 共通通路。
// 背景与口径：全量测试的重跑机制（REQ-20261214-007）把「首轮失败、重跑转通过」的用例按整轮
// 通过处理，只留痕不提单，偶发失败因此没人跟；本单要求这类用例和「重跑后仍失败」一样进看板
// 成为待处理的 Bug。每日定时测试与开发合回后全量测试两条入口共用本模块（发布前 main 全量测试
// 人工答复「不登记」，不接入）。
// 本模块是叶子模块：只依赖 lite-fs 与 commit-store（已合入判定），不回引 core / batch /
// cron-tasks——两条通路都能静态接入而不构成依赖循环（与 tap-parse.mjs / test-rerun.mjs 同一
// 下沉口径）。建单（createItem）、状态流转（setStatus）、创建留痕提交（commitItemCreation）、
// 开发中退回后的工作区停放（parkWorktree）来自 core / git-flow / worktree，经
// i_registerRerunPassBugActions 注册注入（core.mjs 装载时注册；全部入口必经 core，运行期恒
// 可用，与 batch 的 i_registerReturnedItemTransition 同款机制）。
// 识别与去重（README SPEC-06）：转通过类自动 Bug 的统一标记行（本模块常量，定时测试与合回
// 两条通路共用）+「- 转通过用例：<用例名>」登记行——去重只认登记行精确等于该用例名，结果
// 摘要等非登记行里出现用例名不算命中。与失败类自动 Bug（cron-tasks 的定时任务标记、发布前
// main 测试标记）互不混用：失败类不承接转通过追加，转通过类也不承接失败追加。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_committedItemIndex } from './commit-store.mjs';

// 转通过类自动 Bug 的统一识别标记行（README 正文首行区域固定一行；去重判据之一。
// 文件内私有：识别只在本模块的查找与正文生成里发生，两条通路经 i_ensureRerunPassBug 共用）
const f_MARKER = '- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）';
// 登记行前缀（去重匹配键：该行冒号后的用例名精确相等才算同一用例的转通过现场）
const f_CASE_KEY = '- 转通过用例：';
// 建单 / 追加失败原因的落账上限（与 cron-tasks f_ensureAutoBug 的错误口径同值）
const f_ERROR_MAX_CHARS = 200;
// 退回流转受阻原因的落账上限（与 cron-tasks f_returnAppendedBugToAccepted 同值）
const f_RETURN_ERROR_MAX_CHARS = 400;

// 注册注入的动作（core.mjs 装载时注册一次）：建单、状态流转、创建留痕提交、工作区停放
let f_actions = null;

export function i_registerRerunPassBugActions(actions) {
  f_actions = actions;
}

function f_assertActions() {
  if (!f_actions) throw new Error('转通过自动提 Bug 的核心动作未注册（core.mjs 未装载）');
}

// 私有：读 JSON 文件，缺失或损坏返回 null（与 cron-tasks f_readJson 同口径）
function f_readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

// 私有：读 Bug 条目 README（缺失或损坏返回空串，承接判定按无标记处理）
function f_readBugReadme(dataDir, bugId) {
  try {
    return fs.readFileSync(path.join(dataDir, 'data', 'bugs', bugId, 'README.md'), 'utf8');
  } catch {
    return '';
  }
}

// 私有：向既有 Bug README 追加一次出现记录（与 cron-tasks f_appendBugRecord 同一写盘形态：
// 保留原文、结尾规整换行后追加行块）
function f_appendBugRecord(dataDir, bugId, lines) {
  const file = path.join(dataDir, 'data', 'bugs', bugId, 'README.md');
  const cur = f_readBugReadme(dataDir, bugId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${cur.replace(/\n*$/, '\n')}\n${lines.join('\n')}\n`);
}

// 私有：首轮错误信息首行（重跑转通过记录的 firstMessage 是首轮现场，可能多行；Bug 正文按
// 首行登记，README SPEC-03 口径）
function f_firstLine(text) {
  return String(text || '').split('\n')[0].trim();
}

// 私有：找某用例可承接追加的转通过自动 Bug（未完成、未合入 dev，README 含统一标记行且
// 「- 转通过用例：」登记行精确等于该用例名）。BUG-20261414-005 同款收窄口径：已合入 dev
//（合并账本有归属该单、phase=committed 留痕，i_committedItemIndex 统一判定）的单不承接——
// 跳过，调用方找不到可承接单时新建待接受单
function f_findOpenRerunPassBug(dataDir, caseName) {
  let states = [];
  try {
    states = fs.readdirSync(path.join(dataDir, 'runtime', 'status'))
      .map((name) => f_readJson(path.join(dataDir, 'runtime', 'status', name)))
      .filter((s) => s && s.id && String(s.id).startsWith('BUG-'));
  } catch {
    return null;
  }
  const wanted = String(caseName || '').trim();
  if (!wanted) return null;
  const mergedIndex = i_committedItemIndex(dataDir);
  for (const st of states) {
    if (st.status === 'done') continue; // 已完成的单不承接
    if (mergedIndex.has(st.id)) continue; // 已合入 dev 的单不承接（见上，统一判定）
    const readme = f_readBugReadme(dataDir, st.id);
    if (!readme.includes(f_MARKER)) continue;
    const registeredCases = new Set(
      Array.from(readme.matchAll(/^- 转通过用例：(.+)$/gm), (m) => m[1].trim()),
    );
    if (registeredCases.has(wanted)) return st;
  }
  return null;
}

// 私有：追加出现记录成功后，把既有转通过自动 Bug 按既有「退回已接受」流转退回已接受
//（与 cron-tasks f_returnAppendedBugToAccepted 同口径：只有已计划与开发中才尝试；已接受与
// 待接受不尝试，不产生重复「→ 已接受」历史，也不替人把待接受点成已接受）。流转走注册注入
// 的 setStatus（i_setStatus 既有防呆，不绕过、不 force）：开发中未上报 / 活跃待人工决策 /
// 未作答的分析确认记录三类拦截原因如实返回给调用方落账；退回动作本身的意外失败同样如实
// 返回，不改变运行结论（SPEC-04 / SPEC-05）。开发中退回成功后工作区按既有通道停放
//（REQ-20261204-005，i_parkWorktreeForReturnToAccepted 永不抛错；停放失败只留警告，不改变
// 已完成的退回）。
// 返回 { attempted, error }：attempted=false 表示未尝试退回（目标本就是已接受 / 待接受，或
// 状态读不到）；error 为空表示退回成功，非空为受阻 / 失败原因。
function f_returnAppendedBugToAccepted({ dataDir, projectRoot, bugId, runRef }) {
  let from = null;
  try {
    const st = f_readJson(path.join(dataDir, 'runtime', 'status', `${bugId}.json`));
    from = st && typeof st.status === 'string' ? st.status : null;
  } catch {
    from = null;
  }
  if (from !== 'planned' && from !== 'in-progress') return { attempted: false, error: null };
  try {
    f_actions.setStatus(dataDir, bugId, 'accepted', { by: 'cron', note: `追加出现记录，自动退回已接受（${runRef}）` });
  } catch (e) {
    const msg = String(e && e.message ? e.message : e);
    return { attempted: true, error: (msg.includes(bugId) ? msg : `${bugId} ${msg}`).slice(0, f_RETURN_ERROR_MAX_CHARS) };
  }
  if (from === 'in-progress') {
    try {
      f_actions.parkWorktree({ dataDir, projectRoot, itemId: bugId });
    } catch (e) {
      console.warn(`追加退回后的工作区停放失败（不阻断）：`, e && e.message ? e.message : e);
    }
  }
  return { attempted: true, error: null };
}

// 包内协作（定时任务与合回两条全量测试通路共用，README SPEC-01 / SPEC-02 / SPEC-06）：
// 为本轮「首轮失败、重跑转通过」的用例逐条登记转通过自动 Bug——每条用例一条 Bug（README
// SPEC-01「为每个这样的用例自动登记一条 Bug」）；该用例已有未完成且未合入 dev 的转通过自动
// Bug 时不新建，在既有单正文追加一次出现记录（当次运行、转通过轮次、当次首轮错误首行），并
// 把已计划 / 开发中的既有单自动退回已接受（待接受 / 已接受状态不变）。
// 整轮按通过处理的收尾调用：登记动作不改判运行真实结论（SPEC-05），建单 / 追加写盘失败的
// 原因如实返回，由调用方写进运行记录（SPEC-04），人工可据此手工补登。
// 参数：
//   cases  —— 转通过名单元素（{ name, file, firstMessage, round }，与重跑机制留痕同形）；
//   intro  —— 人话开头一句，调用方按各自通路措辞（定时任务 / 合回）；
//   runRef —— 当次运行标识文字（定时任务为运行记录编号与触发时间；合回为全量测试日志文件名）；
//   outputLine —— 「输出位置」整行（定时任务指向运行记录保存的输出；合回指向全量测试日志路径）；
//   commit —— 发起全量测试时项目根的 HEAD 提交号（取不到传空，正文如实写「未知」）。
// 返回 { bugIds, error, returnError }：bugIds 为本轮登记 / 追加的 Bug 单号（按用例顺序）；
// error 为首条建单 / 追加失败原因（≤200 字，全成功为 null）；returnError 为退回流转受阻 /
// 失败原因（≤400 字，未尝试或成功为 null）。
export function i_ensureRerunPassBug({ dataDir, projectRoot, intro, runRef, outputLine, commit, cases }) {
  f_assertActions();
  const bugIds = [];
  const errors = [];
  let returnError = null;
  const list = Array.isArray(cases) ? cases : [];
  for (const c of list) {
    const name = String(c && c.name || '').trim();
    if (!name) continue; // 没有用例名的留痕元素无法成单，跳过（不产生空标题 Bug）
    const round = Number(c && c.round) || 0;
    const firstMsg = f_firstLine(c && c.firstMessage);
    try {
      const existing = f_findOpenRerunPassBug(dataDir, name);
      if (existing) {
        // SPEC-06：不新建，在既有单正文追加一次出现记录；同一轮内同一用例只转通过一次，
        // 一条用例在本轮只追加一条记录
        f_appendBugRecord(dataDir, existing.id, [
          `## 追加出现记录 ${new Date().toISOString()}`,
          '',
          `- 运行：${runRef}`,
          `- 转通过轮次：第 ${round} 轮`,
          `- 首轮错误：${firstMsg}`,
        ]);
        const returned = f_returnAppendedBugToAccepted({ dataDir, projectRoot, bugId: existing.id, runRef });
        if (returned.error && !returnError) returnError = returned.error;
        bugIds.push(existing.id);
        continue;
      }
      const file = String(c && c.file || '').trim() || '（未提供）';
      const title = `全量测试重跑转通过：${name.slice(0, 80)}`;
      const shortTitle = [...title].length > 120 ? [...title].slice(0, 119).join('') + '…' : title;
      const description = [
        f_MARKER, // 去重识别标记：同一用例再次转通过时追加到本 Bug（f_findOpenRerunPassBug 判据）
        intro,
        '',
        `${f_CASE_KEY}${name}`,
        `- 所在测试文件：${file}`,
        `- 转通过轮次：第 ${round} 轮`,
        `- 首轮错误：${firstMsg}`,
        '',
        `- 当次运行：${runRef}`,
        outputLine,
        `- 被测提交：${commit || '未知（项目根 HEAD 读取失败）'}`,
        '',
        '重跑转通过，属偶发失败；现象只陈述、原因待排查（引入来源未定位，排查过程见当次运行记录）。',
      ].join('\n');
      // 新建即为待接受，由人工在看板接受；创建留痕提交与既有自动提 Bug 通路同走一个通道
      const st = f_actions.createItem(dataDir, { type: 'bug', title: shortTitle, description, by: 'cron' });
      f_actions.commitItemCreation({
        projectRoot,
        itemId: st.id,
        itemDir: path.join(dataDir, 'data', 'bugs', st.id),
      });
      bugIds.push(st.id);
    } catch (e) {
      // 提 Bug 失败：原因如实带出（SPEC-04 异常），运行结果本身不改判
      errors.push(String(e && e.message ? e.message : e).slice(0, f_ERROR_MAX_CHARS));
    }
  }
  return {
    bugIds,
    error: errors.length ? errors.join('；').slice(0, f_ERROR_MAX_CHARS) : null,
    returnError,
  };
}
