// REQ-20261201-010 发布用例共用的「测试远端」。litenvi 的内存 Git 没有传输能力，push /
// ls-remote / remote 一律失败，也没法挂一个真正的本地裸仓库；这里在「git 命令」这个环境边界上
// 放一个极简远端，作用等同于本地裸仓库：记下每个分支当前指向的提交，按配置回包。
// 它只记录「哪个分支被推成了哪个提交」「查询过哪些分支」，发布业务怎么决定推不推、推什么，
// 全部由真实产品代码完成。
// 返回的观测句柄：
//   refs    远端各分支当前指向的提交（分支名 → 提交号），推送成功后更新
//   pushes  每次推送一笔：{ branch, spec, forced, sha, ok }
//   queries 每次 ls-remote 一笔：[{ ref, sha }]
// options.configured=false 时项目没有 origin；diverged 列出的分支「远端有本地没有的提交」
//（推送被拒）；unknown 列出的分支「推送结果不明」（命令以超时收场，每个分支只作用一次）；
// lsRemoteUnavailable 时查询远端也失败。
// options.url 是 origin 远端地址（REQ-20261214-013：发布流程会执行 git remote get-url origin
// 读取远端地址推导网页链接，本夹具按 url 应答该查询；缺省为示例域名地址，设为本地路径可模拟
// 「无法映射网页地址」的降级形态）。
// 分两步：i_createPublishRemote(options) 建观测句柄；i_installPublishRemote(remote) 挂上 git 命令钩子并
// 返回清理函数，调用方用 t.after 登记，用例结束时卸掉钩子。挂钩子必须放在 openBoard 的 setup 里
//（每例开始会复位钩子）。
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

const f_branchOf = (spec) => String(spec).replace(/^refs\/heads\//, '').split(':')[0].trim();
const f_FORCED = ['--force', '-f', '--force-with-lease', '--force-if-includes'];

export function i_createPublishRemote(options = {}) {
  return {
    refs: { ...(options.refs || {}) },
    pushes: [],
    queries: [],
    configured: options.configured !== false,
    diverged: new Set(options.diverged || []),
    unknown: new Set(options.unknown || []),
    lsRemoteUnavailable: !!options.lsRemoteUnavailable,
    url: options.url != null ? String(options.url) : 'https://git.example.test/acme/demo.git',
  };
}

export function i_installPublishRemote(remote) {
  const handler = (call) => {
    const argv = call.argv.filter((arg) => !['--no-optional-locks', '--no-pager', '--porcelain'].includes(arg));
    const [sub] = argv;
    if (sub === 'push') {
      const rest = argv.slice(1);
      const specs = rest.filter((arg) => arg !== 'origin' && !arg.startsWith('-'));
      const forced = rest.some((arg) => f_FORCED.includes(arg) || arg.startsWith('+'));
      for (const spec of specs) {
        const branch = f_branchOf(spec);
        const local = liteChildProcess.spawnSync('git', ['rev-parse', '--verify', `refs/heads/${branch}`], { cwd: call.options?.cwd, encoding: 'utf8' });
        const sha = local.status === 0 ? local.stdout.trim() : null;
        const record = { branch, spec, forced, sha, ok: false };
        remote.pushes.push(record);
        if (!remote.configured) return { status: 128, stdout: '', stderr: "fatal: 'origin' does not appear to be a git repository" };
        if (remote.diverged.has(branch)) return { status: 1, stdout: '', stderr: `To origin\n ! [rejected]        ${branch} -> ${branch} (fetch first)\nerror: failed to push some refs to '${branch}'\nhint: Updates were rejected because the remote contains work that you do not have locally.` };
        if (remote.unknown.has(branch)) { remote.unknown.delete(branch); return { status: null, stdout: '', stderr: '', error: { code: 'ETIMEDOUT', message: 'spawnSync git ETIMEDOUT' }, signal: 'SIGTERM' }; }
        record.ok = true;
        remote.refs[branch] = sha;
      }
      return { status: 0, stdout: '', stderr: '' };
    }
    if (sub === 'ls-remote') {
      const wanted = argv.slice(2).filter((arg) => !arg.startsWith('-'));
      const found = wanted.map((ref) => ({ ref, sha: remote.refs[f_branchOf(ref)] })).filter((x) => x.sha);
      remote.queries.push(found);
      if (remote.lsRemoteUnavailable) return { status: 128, stdout: '', stderr: 'fatal: unable to access origin: Could not resolve host' };
      return { status: 0, stdout: found.map((x) => `${x.sha}\t${x.ref}`).join('\n'), stderr: '' };
    }
    if (sub === 'remote') {
      if (!remote.configured) return { status: 128, stdout: '', stderr: "error: No such remote 'origin'" };
      // REQ-20261214-013：get-url 查询按配置的 origin 地址应答；其余 remote 子命令维持「列出 origin」现状。
      if (argv[1] === 'get-url') return { status: 0, stdout: `${remote.url}\n`, stderr: '' };
      return { status: 0, stdout: 'origin', stderr: '' };
    }
    if (sub === 'fetch') {
      if (!remote.configured) return { status: 128, stdout: '', stderr: "fatal: 'origin' does not appear to be a git repository" };
      return { status: 0, stdout: '', stderr: '' };
    }
    return undefined;
  };
  // REQ-20261220-010：把所挂处理器暴露在 remote.i_handler，供需要组合钩子的用例
  //（如 status 子命令单独失败）在同一处理器内委托其余子命令，t_onRun 是单处理器替换语义。
  remote.i_handler = handler;
  mgr.command('git').t_onRun(handler);
  return () => mgr.command('git').t_onRun(null);
}
