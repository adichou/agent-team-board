import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_clipboard, i_PROJECT_ROOT, i_REGISTRY_FILE, i_SCRATCH_ROOT } from '../../lib/lite-board.mjs';
import { i_CONFIRM_ID, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedAnalysisConfirm } from '../../lib/confirm-data.mjs';

/**
 * 场景：分析续跑提示词读取在途时切换项目，旧响应不能影响新项目。
 * 输入：【文件】两个项目均有同单号已确认分析项，各自批次提示词不同；【界面】项目 A 发起复制并挂起响应，切至项目 B 后打开同一确认项并复制。
 * 预期：项目 B 可独立获取和复制自己的提示词；释放项目 A 的旧响应后，剪贴板与项目 B 的提示词和按钮状态不变，两个读取分别绑定各自项目。
 * 单号：REQ-20261031-004、BUG-20261102-008；来源 confirms-completion.mjs#latePromptCannotCopyOrMutateNewProject。
 */
test('SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目', async function test_SC_CONFIRM_31_切项目后旧续跑响应不覆盖新项目(t) {
  // 输入：【文件】两个项目均有同单号已确认分析项，各自批次提示词不同；【界面】项目 A 发起复制并挂起响应，切至项目 B 后打开同一确认项并复制。
  const second = path.join(i_SCRATCH_ROOT, 'confirm-second');
  const f = await i_openConfirmation(t, 'analyze', { seed(fs) {
    i_seedAnalysisConfirm(fs);
    i_seedAnalysisConfirm({
      mkdirSync(dir) { fs.mkdirSync(dir.replace(i_PROJECT_ROOT, second)); },
      writeFileSync(file, content) { fs.writeFileSync(file.replace(i_PROJECT_ROOT, second), content.replaceAll(i_PROJECT_ROOT, second)); },
    });
    for (const root of [i_PROJECT_ROOT, second]) {
      const board = `${root}/agent-team-board`;
      const ledgerPath = `${board}/runtime/confirms/confirms.json`;
      const ledger = JSON.parse(fs.readTextFile(ledgerPath));
      ledger.items[i_CONFIRM_ID].state = 'confirmed';
      fs.writeFileSync(ledgerPath, JSON.stringify(ledger));
      const batchPath = `${board}/runtime/refine/batches/RFB-20261008-001/batch.json`;
      const batch = JSON.parse(fs.readTextFile(batchPath));
      batch.prompt = root === i_PROJECT_ROOT ? '项目 A 续跑提示词' : '项目 B 续跑提示词';
      fs.writeFileSync(batchPath, JSON.stringify(batch));
    }
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, second] }));
  } });
  await f.page.clock.install();
  await f.page.clock.pauseAt(new Date());
  await f.page.evaluate(() => navigator.clipboard.writeText('剪贴板基线'));
  const initialReads = f.requests('GET', '/api/refine/current').filter(r => new URLSearchParams(r.query).get('project') === i_PROJECT_ROOT).length;
  const gate = Promise.withResolvers();
  const secondGate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/refine/current', query: { project: i_PROJECT_ROOT }, phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('#confirmResumeCopy').click();
    await expect(f.page.locator('#confirmResumeCard'), "SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目：f.page.locator('#confirmResumeCard')").toContainText('正在获取');
    await expect.poll(() => f.requests('GET', '/api/refine/current').filter(r => new URLSearchParams(r.query).get('project') === i_PROJECT_ROOT).length, { message: "SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目：() => f.requests('GET', '/api/refine/current').filter(r => new URLSearchParams(r.query).get('project') === t_P" }).toBe(initialReads + 1);

    await f.page.locator('#projectSel').selectOption(second);
    await f.page.getByRole('button', { name: '任务', exact: true }).click();
    await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
    await expect(f.page.locator('#confirmResumeCopy'), "SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目：f.page.locator('#confirmResumeCopy')").toBeVisible();
    const secondReads = f.requests('GET', '/api/refine/current').filter(r => new URLSearchParams(r.query).get('project') === second).length;
    await f.environment.http.injectFault({ method: 'GET', path: '/api/refine/current', query: { project: second }, phase: 'response', wait: secondGate.promise, once: true });
    await f.page.locator('#confirmResumeCopy').click();
    await expect(f.page.locator('#confirmResumeCard'), "SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目：f.page.locator('#confirmResumeCard')").toContainText('正在获取');

    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/refine/current').filter(r => new URLSearchParams(r.query).get('project') === i_PROJECT_ROOT && r.response).length, { message: "SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目：() => f.requests('GET', '/api/refine/current').filter(r => new URLSearchParams(r.query).get('project') === t_P" }).toBe(initialReads + 1);
    await expect(f.page.locator('#confirmResumeCard'), "SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目：f.page.locator('#confirmResumeCard')").toContainText('正在获取');
    assert.equal(await i_clipboard(f), '剪贴板基线', '旧响应不能在新项目复制结束前覆盖剪贴板');
    secondGate.resolve();
    await expect.poll(() => i_clipboard(f), { message: "SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目：() => t_clipboard(f)" }).toBe('项目 B 续跑提示词');
    assert.equal(await i_clipboard(f), '项目 B 续跑提示词', '旧响应不能覆盖新项目的剪贴板');
    await expect(f.page.locator('#confirmResumeCard'), "SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目：f.page.locator('#confirmResumeCard')").toContainText('项目 B 续跑提示词');
    await expect(f.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ }), "SC-CONFIRM-31 切项目后旧续跑响应不覆盖新项目：f.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ })").toBeEnabled();
    assert.equal(f.requests('GET', '/api/refine/current').filter(r => new URLSearchParams(r.query).get('project') === second).length, secondReads + 1, '复制应恰好读取一次新项目续跑提示词');
    assert.equal(f.requests('POST', /./).length, 0, '读取和切换不得触发确认或创建');
  } finally { gate.resolve(); secondGate.resolve(); }
});
