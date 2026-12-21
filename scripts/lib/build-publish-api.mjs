// REQ-20261215-004：一键发布路由（新口径）。点「发布」= from-build 创建运行 + start 直接执行
// 十三步动作清单，不再有预检 / 二次确认（SPEC-19 / SPEC-20）；重试沿用 start（已成功 / 已跳过
// 的步骤不重做，从失败步继续，SPEC-22）。npm 上传的两步验证与结果查询出口保留（REQ-20261210-005 /
// REQ-20261127-003 口径，作用于 publish 步）。
// REQ-20260916-004：config 接口支持按项目覆盖官网产品 id 映射（productIds）。
// REQ-20260929-004：config 接口支持按项目保存上架目标位置（releaseTargets 映射）并透出
// ascConfigured——设置页「上架目标」分区读写共用本接口。
// REQ-20261210-009：上架目标增加 NPM；GET / POST 响应附带 npmPublishConfigured。
import path from 'node:path';
import { i_ascConfigured, i_listRuns, i_readConfig, i_readRun, i_releaseTargetOf, i_resolveProductId, i_saveConfig, i_saveProductId, i_saveReleaseTarget, i_saveWebAuthTimeout } from './build-publish-store.mjs';
import { i_cancel, i_completeSkippedItems, i_create, i_effectiveReleaseTargetOf, i_npmPublishConfigOf, i_npmReconcile, i_npmReupload, i_openDirectory, i_otpStateOf, i_recover, i_start, i_startNpmWebAuth, i_verifyNpmOtp } from './build-publish.mjs';
// REQ-20260929-002：已发布写守卫迁至 build-store（确认动作直接写版本计划发布态）。
import { i_assertUnpublished, i_readVersion } from './build-store.mjs';
import { i_AtbError } from './core.mjs';
// REQ-20261210-005（SC-4）：网页验证等待中的运行附带内存里的验证网址（otp 字段——网址未解析出
// 时为空对象）；运行结束 / 服务重启后不再附带，任何磁盘文件都不含网址。
const f_attachOtp = (run) => { if (run?.status !== 'running') return run; const otp = i_otpStateOf(run.id); return otp ? { ...run, otp } : run; };
export async function i_buildPublishApi({ method, pathname, body = {}, root, dataDir }) {
  if (pathname === '/api/build-publish/config') {
    const current = i_readConfig();
    // 附带项目 npm 发布配置是否就绪（package.json 的 name + publishConfig.registry）；设置页据此锁定 NPM。
    const npmConfigured = () => !!root && i_npmPublishConfigOf(root).configured === true;
    // BUG-20261219-004：GET 响应的 projectReleaseTarget 改按「有效上架目标」取值——npm 发布
    // 配置有效时直接返回 npm（与前端 displayTargetOf 锁定显示同口径），未保存映射不再分叉为
    // none；未配置 npm 的项目仍按存量映射与缺省 none。POST 响应不在本单范围（前端锁定态本就
    // 不允许改选，保存行为不变）。查询只读，不产生任何 releaseTargets 写入。
    if (method === 'GET') return { config: current, projectProductId: i_resolveProductId(current, path.basename(root || '')), projectReleaseTarget: i_effectiveReleaseTargetOf(root), ascConfigured: i_ascConfigured(), npmPublishConfigured: npmConfigured() };
    if (method === 'POST') {
      let next = current;
      if (body.homepageRepoRoot !== undefined) next = i_saveConfig(body.homepageRepoRoot);
      if (typeof body.productId === 'string') {
        if (!root) throw new i_AtbError('缺少项目上下文，无法设置官网产品 id 映射');
        next = i_saveProductId(path.basename(root), body.productId);
      }
      if (body.releaseTarget !== undefined) {
        if (!root) throw new i_AtbError('缺少项目上下文，无法保存上架目标位置');
        next = i_saveReleaseTarget(path.basename(root), body.releaseTarget);
      }
      // REQ-20261210-005（SC-8）：网页验证等待上限（毫秒），正整数，缺省 600000 由读取侧兜底。
      if (body.npmWebAuthTimeoutMs !== undefined) next = i_saveWebAuthTimeout(body.npmWebAuthTimeoutMs);
      return { config: next, projectProductId: i_resolveProductId(next, path.basename(root || '')), projectReleaseTarget: i_releaseTargetOf(next, path.basename(root || '')), ascConfigured: i_ascConfigured(), npmPublishConfigured: npmConfigured() };
    }
  }
  if (!dataDir) throw new i_AtbError('请先初始化项目看板');
  if (method === 'GET' && pathname === '/api/build-publish/state') {
    // 附带项目 npm 发布配置——前端据此为已配置项目显示上传能力。
    i_recover(dataDir, root); return { runs: i_listRuns(dataDir).map((r) => f_attachOtp(r)), config: i_readConfig(), npm: i_npmPublishConfigOf(root) };
  }
  if (method === 'POST' && body.bldId) i_assertUnpublished(dataDir, body.bldId);
  // 点「发布」第一段：从版本计划创建发布运行（draft 即可发起；version 取计划版本号）。
  if (method === 'POST' && pathname === '/api/build-publish/from-build') {
    const plan = i_readVersion(dataDir, body.bldId);
    return { run: await i_create(dataDir, root, plan, body.version || plan.version) };
  }
  const match = pathname.match(/^\/api\/build-publish\/run\/(BPUB-[a-f0-9-]{36})(?:\/([a-z-]+))?$/);
  if (!match) throw new i_AtbError('未知构建发布接口');
  const [, id, action] = match;
  if (method === 'GET' && !action) {
    i_recover(dataDir, root);
    return { run: f_attachOtp(i_readRun(dataDir, id)), logs: i_readRun(dataDir, id).logs };
  }
  if (method === 'POST') {
    // 已发布写守卫只拦「开新发布 / 续跑清单」类动作（BUG-20261218-019）：查询与补传只读仓库、
    // 写回原运行记录，不重跑 Git 发布、不改版本计划（发布确认落账幂等），放行给「Git 成功而
    // npm 跳过」的历史运行收尾；open 是打开目录，本就无写。complete-skipped（BUG-20261221-005）
    // 的对象就是已发布版本——补做只写条目状态与运行记录 autoDoneRedo，不碰任何发布动作，
    // 同样豁免；豁免只放行本动作，其余动作守卫不变。
    if (!['open', 'query', 'upload', 'complete-skipped'].includes(action)) i_assertUnpublished(dataDir, i_readRun(dataDir, id).bldId);
    // 点「发布」第二段：直接启动十三步动作清单（不再要求预检令牌，SPEC-20）；重试同口径。
    if (action === 'start' || action === 'retry') { const { run } = await i_start(dataDir, root, id); return { run: f_attachOtp(run) }; }
    // 结果待核对出口——只查询目标仓库是否已有该版本，不重新提交。
    if (action === 'query') return { run: await i_npmReconcile(dataDir, root, id) };
    // 补传出口（BUG-20261218-019）——原运行产物按原包名 / 版本 / 仓库补一次上传，写回原运行。
    if (action === 'upload') return { run: await i_npmReupload(dataDir, root, id) };
    // 补做完成出口（BUG-20261221-005）——对发布成功但自动完成有跳过的运行重走条目完成这一步
    //（只写条目状态与运行记录，不执行任何发布动作）。
    if (action === 'complete-skipped') return { run: i_completeSkippedItems(dataDir, root, id) };
    // 两步验证出口——验证器验证码重跑 npm 上传与网页验证；等待期间的取消沿用既有 cancel 动作。
    if (action === 'verify-otp') return { run: await i_verifyNpmOtp(dataDir, root, id, body.otp) };
    if (action === 'web-auth') return { run: await i_startNpmWebAuth(dataDir, root, id) };
    if (action === 'cancel') return { run: i_cancel(dataDir, id) };
    if (action === 'open') return i_openDirectory(dataDir, id, body.target);
  }
  throw new i_AtbError('未知构建发布操作');
}
