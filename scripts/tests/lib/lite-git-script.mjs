// lite 内存 Git 脚本（lite 骨架与 web-actions lite 装配共用）：按子命令脚本化回包，让创建
// 留痕 / 分支 / 日志 / 工作树等链路走通，其余命令按失败——真实 git 零执行。已入账提交由
// child_process 调用账本合成（每条提交按主题+序号派生独立 40 位 hash，与观测面同源）。
import crypto from 'node:crypto';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

// 内存 Git 提交号模型：每条已入账 commit 由主题+序号派生唯一 40 位 hash（对齐旧内存 git
// 「多条提交各持其号」语义——服务端按 hash 去重/关联，统一一号会丢提交）；无提交时 HEAD 取
// 固定占位号。观测面（git.log）与服务端回包（rev-parse HEAD）同源取号。
export const GIT_HASH = 'abc1234def567890abc1234def567890abc1234d';

// git argv 归一：剥只读加锁前缀后的命令视图（观测面与 onRun 脚本同口径）
function gitCalls() {
  return liteChildProcess.calls().filter((r) => r.command === 'git');
}
function gitCommand(argv) {
  return argv[0] === '--no-optional-locks' ? argv.slice(1) : argv;
}
const commitHashOf = (subject, index) => crypto.createHash('sha1').update(`${index}#${subject}`).digest('hex');

// 观测面共享：已归一（剥 --no-optional-locks）的 git 调用账本视图 + 提交号派生——envGit 的
// log/isCommitted 与 onRun 脚本同源消费，保证「用例经 git.run 落的提交，服务端 log 扫描同源可见」
export { commitHashOf };
export const gitLedger = () => gitCalls().map((r) => ({ args: gitCommand(r.args) }));

/**
 * 安装 git 命令脚本到 mgr（幂等：重复安装即覆写同一条目）。
 * @param {object} deps 依赖：mgr（lite-cmd-mgr）、liteFs（worktree 落地）、projectRoot（缺省 cwd）
 * @param {() => string} deps.getNow 提交时间戳口径（log/HEAD 合成行；lite 骨架传固定常量、
 *   web-actions 传冻结时钟的实时读数——VM 沙盒的提交时间即 Mock 时钟）
 * @param {string} deps.defaultBranch 缺省分支（未发生 switch 时的当前分支）：lite 骨架 dev、
 *   web-actions main（对齐 VM 沙盒「默认分支 main」语义）
 * @param {string[]} deps.initialBranches 静态既存分支（未做任何 branch/switch 时的账本基线）：
 *   lite 骨架 [main, dev]（真实仓库既有分支口径），web-actions [main]
 * @param {(subject: string, index: number) => string} deps.hashOf 提交号派生（40 位 hex）：
 *   缺省 sha1(序号#主题)（lite 骨架口径）；web-actions 传序列号口径（VM cryptoMock 的
 *   pad(seq)×20 确定性哈希——迁移用例按字面断言前两条提交号）
 * @param {boolean} deps.verifyRequiresBirth 引用出生语义（VM 沙盒口径）：true 时 rev-parse
 *   --verify refs/heads/X 按账本出生集判定（branch <hash> / 提交时所在分支使 X 出生，空仓库
 *   的 main 未出生 → mainBranch 解析为 null）；false 时静态账本即存在（lite 骨架既有口径）
 * @param {() => string[] | null} deps.getStatusLines 逐例 status --porcelain 脚刻钩子：null = 默认回包
 */
export function installGitScript({ mgr, liteFs, projectRoot, getNow = () => '2026-10-08T04:00:00+08:00', defaultBranch = 'dev', initialBranches = ['main', 'dev'], verifyRequiresBirth = false, hashOf = commitHashOf, getStatusLines = () => null }) {
  mgr.command('git').onRun((call) => {
    const argv = gitCommand(call.argv);
    const [cmd] = argv;
    // 已入账提交（跨用例账本已逐例清零）：{ subject, hash } 序列——log/count/HEAD 合成的数据源
    const commitEntries = () => gitCalls()
      .map((r) => gitCommand(r.args))
      .filter((a) => a[0] === 'commit')
      .map((a, i) => {
        const subject = a[a.indexOf('-m') + 1] || '';
        return { subject, hash: hashOf(subject, i) };
      });
    // 分支账本：默认 main+dev（真实仓库既有分支），叠加用例经 git.run 登记的 branch/switch；
    // 当前分支取最后一次 switch，缺省 dev（与多数用例的既有断言口径一致）
    const branchOps = () => gitCalls()
      .map((r) => gitCommand(r.args))
      .filter((a) => a[0] === 'branch' || a[0] === 'switch')
      .map((a) => ({ op: a[0], ref: a[a.length - 1] }));
    const localBranches = () => [...new Set([...initialBranches, ...branchOps().map((o) => o.ref)])];
    const currentBranch = () => { const sw = branchOps().filter((o) => o.op === 'switch'); return sw.length ? sw[sw.length - 1].ref : defaultBranch; };
    // 引用出生集（verifyRequiresBirth 口径）：branch <hash> 显式建分支、或提交发生时所在分支
    // 使该分支出生；switch -c 未出生分支等价改名（首个提交使其出生）——与 VM 沙盒 bornBranches 同构
    const bornBranches = () => {
      const born = new Set(verifyRequiresBirth ? [] : localBranches());
      let current = defaultBranch;
      for (const a of gitCalls().map((r) => r.args)) {
        if (a[0] === 'branch' && a[1] && !String(a[1]).startsWith('-')) {
          if (/^[0-9a-f]{4,40}$/.test(String(a[a.length - 1])) && a.length > 2) born.add(String(a[1]));
        } else if (a[0] === 'switch') {
          const c = a.indexOf('-c');
          current = c !== -1 && a[c + 1] ? a[c + 1] : a[a.length - 1];
        } else if (a[0] === 'commit') {
          born.add(current);
        }
      }
      return born;
    };
    const refExists = (ref) => (verifyRequiresBirth ? bornBranches().has(ref) : localBranches().includes(ref));
    if (cmd === 'rev-parse') {
      // 仓库根：按调用 cwd 归还（git-flow 传项目根、官网校验传官网根——各自即自己的仓库根）
      if (argv.includes('--show-toplevel')) return { stdout: String(call.options?.cwd || projectRoot) };
      if (argv.includes('--is-inside-work-tree')) return { stdout: 'true' };
      if (argv[1] === 'HEAD') { // commitPaths 收尾取号：最后一条已入账提交
        return { stdout: `${commitEntries().at(-1)?.hash ?? GIT_HASH}\n` };
      }
      if (argv.includes('--verify')) {
        const last = String(argv[argv.length - 1]);
        if (/^[0-9a-f]{4,40}(\^\{commit\})?$/.test(last)) return { stdout: `${GIT_HASH}\n` }; // 提交存在性：一律存在
        const ref = last.replace('refs/heads/', ''); // 分支存在性：出生语义判定（verifyRequiresBirth）
        return refExists(ref) ? { stdout: `${GIT_HASH}\n` } : { status: 1 };
      }
      if (/^refs\/heads\//.test(String(argv[1] || ''))) { // 裸分支取号：分支存在即固定号
        const ref = argv[1].replace('refs/heads/', '');
        return refExists(ref) ? { stdout: `${GIT_HASH}\n` } : { status: 1 };
      }
      if (/^[0-9a-f]{4,40}$/.test(String(argv[1] || ''))) return { stdout: `${GIT_HASH}\n` }; // 裸提交号回显
    }
    if (cmd === 'branch') {
      if (argv.includes('--show-current')) return { stdout: `${currentBranch()}\n` };
      if (argv.includes('-r')) return { stdout: '' };
      if (argv.some((a) => String(a).startsWith('--format='))) return { stdout: `${localBranches().join('\n')}\n` };
      return { stdout: '' }; // branch <name>：登记即成功
    }
    if (cmd === 'rev-list') {
      if (argv.includes('--count')) return { stdout: `${commitEntries().length}\n` };
      return { stdout: `${GIT_HASH}\n` };
    }
    if (cmd === 'status' && argv.includes('--porcelain')) {
      // 默认回包保持既有口径；用例经脚刻钩子覆写工作区视图（如开发确认的候选扫描——
      // confirmScopeForRun 以 porcelain 差集归因候选路径，固定回包不含用例种子文件）。
      // 脚刻可为函数（逐次求值）：补交→复验类场景用它让工作区视图随 add/commit 调用演进
      const scribble = getStatusLines();
      const lines = (typeof scribble === 'function' ? scribble() : scribble) ?? ['?? agent-team-board/data/requirements/seed'];
      return { stdout: lines.length ? `${lines.join('\n')}\n` : '' };
    }
    // log 由已入账的 commit 调用合成（对齐旧内存 git 语义：用例经 git.run 落的提交，服务端
    // log 扫描同源可见）——徽标/关联/幂等判定/分支日志分页据此工作；每条提交持独立 hash
    if (cmd === 'log') {
      const entries = commitEntries();
      const fmt = argv.find((a) => typeof a === 'string' && a.startsWith('--format='));
      if (fmt === '--format=%H%x09%h%x09%an%x09%aI%x09%P%x09%s') { // branchLog：--skip/-n 分页
        const n = Number(argv[argv.indexOf('-n') + 1]) || 50;
        const skip = argv.includes('--skip') ? Number(argv[argv.indexOf('--skip') + 1]) || 0 : 0;
        const page = entries.slice(skip, skip + n);
        return { stdout: page.map((e) => `${e.hash}\t${e.hash.slice(0, 7)}\ttester\t${getNow()}\t\t${e.subject}`).join("\n") + (page.length ? "\n" : "") };
      }
      if (fmt === '--format=%H%x09%cI%x09%s') { // itemCommitStatusIndex：徽标/关联宽口径扫描
        return { stdout: entries.map((e) => `${e.hash}\t${getNow()}\t${e.subject}`).join('\n') + (entries.length ? '\n' : '') };
      }
      if (fmt === '--format=%H%x09%s') { // autoAssociationIndex：版本整组自动关联
        return { stdout: entries.map((e) => `${e.hash}\t${e.subject}`).join('\n') + (entries.length ? '\n' : '') };
      }
      return { stdout: entries.map((e) => `${e.subject}\n\0`).join('') }; // %B%x00 全量消息口径
    }
    if (cmd === 'for-each-ref') return { stdout: '' }; // 标签等引用枚举：空集
    if (cmd === 'commit' || cmd === 'add') return { stdout: `${GIT_HASH}\n` };
    // worktree 目录要真实落地：后续命令以工作树为 cwd（lite-child_process 与真实 Node 同口径
    // 校验 cwd 存在性，缺失即 ENOENT、status null → 合并流程误判冲突）；路径按调用 cwd 归一
    if (cmd === 'worktree') {
      const base = String(call.options?.cwd || projectRoot);
      const target = argv[1] === 'add' ? argv[2] : argv[argv.length - 1];
      if (argv[1] === 'add' && target) liteFs.mkdirSync(path.resolve(base, target), { recursive: true });
      if (argv[1] === 'remove' && target) { try { liteFs.rmSync(path.resolve(base, target), { recursive: true, force: true }); } catch { /* 清理 best-effort：与真实 worktree remove 失败可忽略口径一致 */ } }
      return { stdout: '' };
    }
    // 工作树/合并/分支切换等写路径（合并入 main、隔离重放等流程）：登记即成功——合并语义
    // 本身由用例的版本状态断言承载，回包内容不被解析
    if (['merge', 'merge-base', 'switch', 'checkout', 'reset', 'revert', 'cherry-pick', 'tag', 'push', 'pull', 'fetch', 'remote'].includes(cmd)) return { stdout: '' };
    return { status: 1 };
  });
}
