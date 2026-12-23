import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';

import { i_openBoard, i_BOARD_ROOT, i_PROJECT_ROOT, i_readItems, i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';
import { i_switchSettingsPanel } from '../../lib/setting_util.mjs';

/**
 * 场景：空项目通过正式初始化入口建立看板及dev工作流，随后网页创建首条需求。
 * 输入：【Git】空main仓库，使用完整内存Git命令模型；【界面】点初始化，创建“初始化后的首单”，两次刷新。
 * 预期：目录/运行说明/计数器/忽略规则齐全，分支dev；首单尾号001且只有一条创建提交；读取不重复初始化/创建。
 * 单号：REQ-20261031-004；来源init-project.mjs#initUninitializedProject、project-manage.mjs#previewAndInitProjectFlow、git-workflow.mjs#initDevWorkflowLifecycle。
 */
test('SC-PROJECT-15 初始化落盘分支与首单', async function test_SC_PROJECT_15_初始化落盘分支与首单(t) {
  // 输入：【Git】空main仓库，使用完整内存Git命令模型；【界面】点初始化，创建“初始化后的首单”，两次刷新。
  const f = await i_openBoard(t, { git: false, uninitializedBoard: true, async setup(env) {
    assert.equal((await env.git.i_run(['init', '-b', 'main'])).status, 0, '准备空main仓库');
  } });
  await expect(f.page.locator('#initCard'), "SC-PROJECT-15 初始化落盘分支与首单：f.page.locator('#initCard')").toBeVisible();
  assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/data`), false, '初始化前不能存在看板数据');
  await f.page.locator('#btnInit').click();
  await expect(f.page.locator('#initCard'), "SC-PROJECT-15 初始化落盘分支与首单：f.page.locator('#initCard')").toBeHidden();
  for (const name of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/README.md']) {
    assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/${name}`), true, `初始化应生成${name}`);
  }
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/config.json`)).counters, { requirement: 0, bug: 0 }, '新看板计数器应归零');
  assert.match(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/.gitignore`), /agent-team-board\/runtime\//, '运行数据必须被Git忽略');
  assert.equal((await f.environment.git.i_run(['branch', '--show-current'])).stdout.trim(), 'dev', '初始化后应位于dev');

  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill('初始化后的首单');
  await f.page.locator('#fDesc').fill('正式页面创建首条需求');
  await f.page.locator('#fSubmit').click();
  await expect.poll(() => i_readItems(f).length, { message: "SC-PROJECT-15 初始化落盘分支与首单：() => t_readItems(f).length" }).toBe(1);
  const created = i_readItems(f)[0];
  assert.match(created.id, /^REQ-\d{8}-001$/, '初始化后首次创建应从001编号');
  assert.equal(created.status, 'submitted', '首单应为待接受');
  assert.equal(f.environment.git.i_log().length, 1, '仅创建首单产生一条留痕提交');
  for (let read = 0; read < 2; read++) {
    await f.page.reload();
    await expect(f.page.locator('#reqList'), "SC-PROJECT-15 初始化落盘分支与首单：f.page.locator('#reqList')").toContainText('初始化后的首单');
    assert.equal(i_readItems(f).length, 1, '重读不能重复创建首单');
  }
  assert.equal(f.requests('POST', '/api/init').length, 1, '初始化只执行一次');
  assert.equal(f.requests('POST', '/api/new').length, 1, '首单只创建一次');
});

/**
 * 场景：正式设置页从main建立/切换dev，重复进入不重复操作，提交索引与真实Git一致。
 * 输入：【Git】完整内存main仓库，一条主题含REQ-20261001-001的提交；【文件】两个已完成条目；【界面】设置切dev，再打开条目提交信息并重读。
 * 预期：dev/main引用保留同一提交；只切一次；单号1显示真实提交短号、单号2无关联号；重读不追加Git提交。
 * 单号：REQ-20261031-004；来源git-workflow.mjs#initDevWorkflowLifecycle、itemStatusFromGitLog。
 */
test('SC-PROJECT-16 Git工作流幂等与真实提交索引', async function test_SC_PROJECT_16_Git工作流幂等与真实提交索引(t) {
  // 输入：【Git】完整内存main仓库，一条主题含REQ-20261001-001的提交；【文件】两个已完成条目；【界面】设置切dev，再打开条目提交信息并重读。
  const a = i_item(1, { status: 'done' }), b = i_item(2, { status: 'done' });
  let hash;
  const f = await i_openBoard(t, i_boardData({ git: false, items: [a, b], async setup(env) {
    assert.equal((await env.git.i_run(['init', '-b', 'main'])).status, 0, '准备main仓库');
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/source.js`, '索引样本\n');
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
    await env.git.i_run(['add', '.']);
    assert.equal((await env.git.i_run(['commit', '-m', `feat: 提交索引 ${a.id}`])).status, 0, '建立真实内存提交');
    hash = (await env.git.i_run(['rev-parse', 'HEAD'])).stdout.trim();
  } }));
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await i_switchSettingsPanel(f.page, 'Git 工作流');
  await expect(f.page.locator('.git-workflow'), "SC-PROJECT-16 Git工作流幂等与真实提交索引：f.page.locator('.git-workflow')").toContainText('main');
  await expect(f.page.locator('#gwInit'), "SC-PROJECT-16 Git工作流幂等与真实提交索引：f.page.locator('#gwInit')").toBeEnabled();
  await f.page.locator('#gwInit').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '切换至 dev', exact: true }).click();
  await expect.poll(() => f.requests('POST', '/api/git/init-dev').at(-1)?.serverResponse, { message: "SC-PROJECT-16 Git工作流幂等与真实提交索引：() => f.requests('POST', '/api/git/init-dev').at(-1)?.serverResponse" }).toBeTruthy();
  const switched = f.requests('POST', '/api/git/init-dev').at(-1).serverResponse;
  assert.equal(switched.status, 200, `正式Git切换应成功：${JSON.stringify(switched.json)}`);
  await expect(f.page.locator('#gwInit'), "SC-PROJECT-16 Git工作流幂等与真实提交索引：f.page.locator('#gwInit')").toBeDisabled();
  assert.equal((await f.environment.git.i_run(['branch', '--show-current'])).stdout.trim(), 'dev', '正式页面应切到dev');
  assert.equal((await f.environment.git.i_run(['rev-parse', 'refs/heads/main'])).stdout.trim(), hash, '切dev不得改写main提交');
  assert.equal((await f.environment.git.i_run(['rev-parse', 'HEAD'])).stdout.trim(), hash, '新dev应继承main基线');
  const commits = f.environment.git.i_log();
  for (let read = 0; read < 2; read++) {
    await f.page.locator('[data-view="status"]').first().click();
    await i_lane(f, 'done'); await i_openItem(f, a.id);
    await f.page.locator('#drawer').getByText('提交状态', { exact: true }).click();
    await expect(f.page.locator('#drawer .commit-hash').first(), "SC-PROJECT-16 Git工作流幂等与真实提交索引：f.page.locator('#drawer .commit-hash').first()").toHaveText(hash.slice(0, 5));
    await expect(f.page.locator('#drawer .commit-hash').first(), "SC-PROJECT-16 Git工作流幂等与真实提交索引：f.page.locator('#drawer .commit-hash').first()").toHaveAttribute('data-copy-hash', hash);
    await i_openItem(f, b.id);
    await f.page.locator('#drawer').getByText('提交状态', { exact: true }).click();
    await expect(f.page.locator('#drawer .commit-hash'), "SC-PROJECT-16 Git工作流幂等与真实提交索引：f.page.locator('#drawer .commit-hash')").toHaveCount(0);
    await f.page.getByRole('button', { name: '设置', exact: true }).click();
    await i_switchSettingsPanel(f.page, 'Git 工作流');
    await expect(f.page.locator('#gwInit'), "SC-PROJECT-16 Git工作流幂等与真实提交索引：f.page.locator('#gwInit')").toBeDisabled();
  }
  assert.deepEqual(f.environment.git.i_log(), commits, '索引和设置重读不得追加提交');
  assert.equal(f.requests('POST', '/api/git/init-dev').length, 1, '就绪后不再提供重复切换');
});

/**
 * 场景：外部Git新增条目提交后，用户主动刷新入口立即读到新提交号；后台主轮询的收敛服从
 * 重建预算（BUG-20261220-019：预算期内后台请求复用既有索引，延迟收敛是已确认取舍）；
 * 签名不变不重建详情。
 * 输入：【文件/Git】done条目，main基线无关联单号；【界面】打开详情展开提交状态（建立索引在先），
 * 外部提交主题带单号，预算期内推进一个轮询拍，再收起并重新展开提交状态，最后推进两个轮询周期。
 * 预期：预算期内后台拍后仍显示旧状态（旧索引复用，不断言单拍必更新）；重新展开提交状态
 * （toggleCommitStatus，不带 poll=1）即时重建——详情显示真实新hash、卡片「未提交」徽标随新提交
 * 消失但卡片不直显提交号（BUG-20261129-010 修订：修订前本例断言列表也显示新hash）；重复轮询
 * 保留同一详情标题节点；无条目POST且读不追加Git提交。
 * 单号：REQ-20261031-004；来源dispatch-flow.mjs#commitStatusConvergence。BUG-20261129-010；
 * BUG-20261222-004（按 BUG-20261220-019 已合入的重建预算语义修订断言）。
 */
test('SC-PROJECT-24 提交索引轮询联动与签名剪枝', async function test_SC_PROJECT_24_提交索引轮询联动与签名剪枝(t) {
  // 输入：【文件/Git】done条目，main基线无关联单号；【界面】打开详情展开提交状态后外部提交带单号。
  const a = i_item(1, { status: 'done' });
  const f = await i_openBoard(t, i_boardData({ git: false, items: [a], pageClock: true, async setup(env) { await env.git.i_run(['init', '-b', 'main']);
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n'); env.fs.writeTextFile(`${i_PROJECT_ROOT}/source.js`, 'v1\n');
    await env.git.i_run(['add', '.']); await env.git.i_run(['commit', '-m', 'chore: 基线']);
  } }));
  await i_lane(f, 'done'); await i_openItem(f, a.id);
  await f.page.locator('#drawer').getByText('提交状态', { exact: true }).click();
  await expect(f.page.locator('#drawer .commit-hash'), "SC-PROJECT-24 提交索引轮询联动与签名剪枝：f.page.locator('#drawer .commit-hash')").toHaveCount(0);
  // 基线：外部提交之前，列表卡片显示「未提交」
  await expect(f.page.locator(`#reqList [data-id="${a.id}"] .commit-badge`), "SC-PROJECT-24 提交索引轮询联动与签名剪枝：外部提交前卡片应显示「未提交」").toHaveText('未提交');
  // REQ-20261208-006：轮询由页面时钟驱动——pageClock 统一入口在加载前安装并暂停（随例恢复），推进经 fastForward
  f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/source.js`, 'v2\n');
  await f.environment.git.i_run(['add', 'source.js']); await f.environment.git.i_run(['commit', '-m', `feat: 外部提交 ${a.id}`]);
  const hash = (await f.environment.git.i_run(['rev-parse', 'HEAD'])).stdout.trim();
  // BUG-20261220-019：打开看板到外部提交不足 15 秒（重建预算期内），推进一个轮询拍的后台
  // 请求（poll=1）复用既有索引——允许仍显示旧状态（延迟收敛），不断言「单拍必更新」
  await f.page.clock.fastForward(2100);
  await expect(f.page.locator('#drawer .commit-hash'), "SC-PROJECT-24 提交索引轮询联动与签名剪枝：预算期内后台拍应复用旧索引（抽屉不出现新提交号）").toHaveCount(0);
  await expect(f.page.locator(`#reqList [data-id="${a.id}"] .commit-badge`), "SC-PROJECT-24 提交索引轮询联动与签名剪枝：预算期内后台拍后卡片应保持「未提交」").toHaveText('未提交');
  // 用户主动刷新（BUG-20261220-019：不受预算约束）：收起再重新展开「提交状态」走
  // toggleCommitStatus（不带 poll=1），失效即时重建——详情提交号与列表徽标随本次请求更新
  const toggle = f.page.locator('#drawer .commit-status-toggle');
  await toggle.click(); // 收起：只重绘不请求
  await toggle.click(); // 重新展开：立即读取提交状态
  await expect(f.page.locator('#drawer .commit-hash').first(), "SC-PROJECT-24 提交索引轮询联动与签名剪枝：重新展开后详情应显示新提交号").toHaveAttribute('data-copy-hash', hash);
  // 预期（BUG-20261129-010 修订）：列表随提交索引联动重绘——卡片上的「未提交」徽标随新提交消失，但卡片不再直显提交号
  const card = f.page.locator(`#reqList [data-id="${a.id}"]`);
  await expect(card.locator('.commit-badge'), "SC-PROJECT-24 提交索引轮询联动与签名剪枝：主动刷新后卡片「未提交」徽标应随新提交消失").toHaveCount(0);
  const shown = await card.locator('.commit-hash, [data-copy-hash]').count();
  assert.equal(shown, 0, `SC-PROJECT-24 联动后列表卡片不应直显提交号（实得 ${shown} 个）`);
  const title = await f.page.locator('#drawer h2').elementHandle(), commits = f.environment.git.i_log();
  for (let read = 0; read < 2; read++) {
    await f.page.clock.fastForward(2100);
    assert.equal(await title.evaluate(el => el.isConnected && el === document.querySelector('#drawer h2')), true, '签名不变不能重建已打开详情');
    await expect(f.page.locator('#drawer .commit-hash').first(), "SC-PROJECT-24 提交索引轮询联动与签名剪枝：f.page.locator('#drawer .commit-hash').first()").toHaveAttribute('data-copy-hash', hash);
  }
  assert.deepEqual(f.environment.git.i_log(), commits, '索引重读不得追加Git提交');
  assert.equal(f.requests('POST', /./).length, 0, '轮询不能修改条目');
});
