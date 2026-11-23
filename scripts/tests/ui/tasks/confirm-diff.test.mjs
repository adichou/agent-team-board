import assert from 'node:assert/strict';

import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_PROJECT_ROOT,  } from '../../lib/lite-board.mjs';
import { i_openConfirmation, i_CONFIRM_ID } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';

// 差异基线在内存世界内闭环：基线/工作区两份文件写 lite-fs 卷，git diff --no-index 经
// lite-cmd-git 内存实现计算（与真实 git 逐字节对照锚定，见 litenvi tests）——不再依赖
// 真实盘临时目录与原生 git 进程。
const f_LEFT = '/mock/diff-old';
const f_RIGHT = '/mock/diff-new';

/**
 * 场景：真实确认页面消费Git生成的差异，核验行号、注记、字符高亮、折叠、两种视图和换文件。
 * 输入：【文件】Git基线与工作区的两份长文件、单行无换行文件、新文件；【Git】内存Git维护基线和状态，diff格式由临时目录中的原生Git按两份文件计算；【界面】查看差异、展开、滚动、切视图和文件。
 * 预期：行号及标记对应真实原文；长上下文折叠、短段不折叠；字符高亮仅变更字符，代码转义；展开及滚动跨视图保留、跨文件重置；单行hunk、新文件及空差异各自正确。
 * 单号：REQ-20261031-004；来源diff-view-rules.mjs#T1—T7c。
 */
test('SC-CONFIRM-DIFF-01 Git差异完整页面矩阵', async function test_SC_CONFIRM_DIFF_01_Git差异完整页面矩阵(t) {
  // 输入：【文件】Git基线与工作区的两份长文件、单行无换行文件、新文件；【Git】内存Git维护基线和状态，diff格式由 lite-cmd-git --no-index 按两份内存文件计算；【界面】查看差异、展开、滚动、切视图和文件。
  const old = ['const a = 1;', 'const b = 2;', ...Array.from({ length: 20 }, (_, i) => `CTX${String(i + 1).padStart(2, '0')}`), 'old2', ...Array.from({ length: 6 }, (_, i) => `short${i + 1}`), 'tail'].join('\n');
  const fresh = old.replace('const b = 2;', 'const b = 3;\nconst c = 3;').replace('old2', 'new2').replace('tail', 'tail\n<b>bold</b>');
  const baseline = { 'src/a.js': old, 'src/b.js': old, 'src/single.js': 'old', 'src/same.js': 'same\n' };
  let calculation;
  const f = await i_openConfirmation(t, 'develop', { git: false, seed(seed) {
    i_seedDevelopConfirm(seed);
    for (const [name, text] of Object.entries(baseline)) seed.writeFileSync(`${i_PROJECT_ROOT}/${name}`, text);
  }, async setup(env) {
    t.after(() => mgr.command('git').t_onRun(null));
    await env.git.i_run(['init', '-b', 'main']);
    await env.git.i_run(['add', '.']); await env.git.i_run(['commit', '-m', 'chore: 差异基线']);
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/src/a.js`, fresh);
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/src/b.js`, fresh);
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/src/single.js`, 'new');
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/src/new.js`, 'line1\n<b>bold</b>\nline3\n');
    mgr.command('git').t_onRun((call) => {
      const argv = call.argv.filter(arg => arg !== '--no-optional-locks');
      if (argv[0] !== 'diff' || argv[1] !== 'HEAD' || argv[2] !== '--' || !baseline[argv[3]]) return;
      const name = argv[3];
      liteFs.writeFileSync(f_LEFT, baseline[name], 'utf8');
      liteFs.writeFileSync(f_RIGHT, liteFs.readFileSync(`${i_PROJECT_ROOT}/${name}`, 'utf8'), 'utf8');
      const result = liteChildProcess.spawnSync('git', ['diff', '--no-index', '--no-ext-diff', '-U30', '--', f_LEFT, f_RIGHT], { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
      calculation = { status: result.status, error: result.error?.message, stderr: result.stderr };
      return { status: 0, stdout: result.stdout.replaceAll(f_LEFT, name).replaceAll(f_RIGHT, name), stderr: result.stderr };
    });
  } });
    await f.page.locator('[data-confirm-diff="src/a.js"]').click();
    const box = f.page.locator('#confirmDiffBox');
    await expect.poll(() => !!f.requests('GET', `/api/confirms/${i_CONFIRM_ID}/diff`).at(-1)?.response, { message: "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：() => !!f.requests('GET', `/api/confirms/${t_CONFIRM_ID}/diff`).at(-1)?.response" }).toBe(true);
    assert.equal(f.requests('GET', `/api/confirms/${i_CONFIRM_ID}/diff`).at(-1)?.response?.status, 200, JSON.stringify({ calculation, reply: f.requests('GET', `/api/confirms/${i_CONFIRM_ID}/diff`).at(-1)?.serverResponse }), 'Git差异完整页面矩阵');
    await expect(box.locator('.dv-title'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('.dv-title')").toContainText('src/a.js（工作区 vs Git 基线）');
    await expect(box.locator('.dv-unfold'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('.dv-unfold')").toHaveText('⋯ 展开 14 行未变更上下文 ⋯');
    await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").not.toContainText('CTX07');
    await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").toContainText('CTX03'); await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").toContainText('CTX18'); await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").toContainText('short3');
    assert.ok(calculation.status === 0 || calculation.status === 1, 'Git应成功计算文件差异');
    const before = f.requests('GET', `/api/confirms/${i_CONFIRM_ID}/diff`).at(-1).serverResponse.json.diff;
    assert.ok(before.includes('\\ No newline at end of file'), '输入应包含真实Git无末尾换行注记');
    await expect(box.locator('.dv-note'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('.dv-note')").toContainText(['No newline at end of file', 'No newline at end of file']);
    const removed = box.locator('.dv-u-row.dv-del').filter({ hasText: 'const b = 2;' });
    await expect(removed.locator('.dv-no'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：removed.locator('.dv-no')").toHaveText(['2', '']);
    await expect(removed.locator('.dv-sign'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：removed.locator('.dv-sign')").toHaveText('-'); await expect(removed.locator('.dv-ch'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：removed.locator('.dv-ch')").toHaveText('2');
    const added = box.locator('.dv-u-row.dv-add').filter({ hasText: 'const b = 3;' });
    await expect(added.locator('.dv-no'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：added.locator('.dv-no')").toHaveText(['', '2']); await expect(added.locator('.dv-sign'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：added.locator('.dv-sign')").toHaveText('+');
    await expect(added.locator('.dv-ch'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：added.locator('.dv-ch')").toHaveText('3');
    await expect(box.locator('.dv-ctx').filter({ hasText: 'const a = 1;' }).locator('.dv-ch'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('.dv-ctx').filter({ hasText: 'const a = 1;' }).locator('.dv-ch')").toHaveCount(0);
    await expect(box.locator('code').filter({ hasText: '<b>bold</b>' }), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('code').filter({ hasText: '<b>bold</b>' })").toHaveText('<b>bold</b>');
    await expect(box.locator('code b'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('code b')").toHaveCount(0);
    await box.locator('.dv-unfold').click(); await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").toContainText('CTX07');
    await box.locator('.dv-body').hover(); await f.page.mouse.wheel(0, 120);
    await expect.poll(() => box.locator('.dv-body').evaluate(el => el.scrollTop), { message: "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：() => box.locator('.dv-body').evaluate(el => el.scrollTop)" }).toBeGreaterThan(0);
    const scroll = await box.locator('.dv-body').evaluate(el => el.scrollTop);
    assert.ok(scroll > 0, '应实际滚动差异区域');
    await box.locator('[data-dv-view="split"]').click();
    assert.equal(await box.locator('.dv-body').evaluate(el => el.scrollTop), scroll, '切视图应保持滚动位置');
    await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").toContainText('CTX07');
    const pair = box.locator('.dv-s-row.dv-mod').filter({ hasText: 'const b = 2;' });
    await expect(pair.locator('.dv-old'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：pair.locator('.dv-old')").toHaveText('const b = 2;'); await expect(pair.locator('.dv-new'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：pair.locator('.dv-new')").toHaveText('const b = 3;');
    await expect(pair.locator('.dv-no'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：pair.locator('.dv-no')").toHaveText(['2', '2']);
    const lone = box.locator('.dv-s-row.dv-add').filter({ hasText: 'const c = 3;' });
    await expect(lone.locator('.dv-cell-empty'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：lone.locator('.dv-cell-empty')").toHaveCount(1); await expect(lone.locator('.dv-ch'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：lone.locator('.dv-ch')").toHaveCount(0);
    await f.page.locator('[data-confirm-diff="src/b.js"]').click();
    await expect(box.locator('[data-dv-view="split"]'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('[data-dv-view=\"split\"]')").toHaveAttribute('aria-pressed', 'true');
    await expect(box.locator('.dv-unfold'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('.dv-unfold')").toHaveCount(1); await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").not.toContainText('CTX07');
    await f.page.locator('[data-confirm-diff="src/single.js"]').click();
    await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").toContainText('@@ -1 +1 @@');
    await expect(box.locator('.dv-no'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('.dv-no')").toContainText(['1', '1']);
    await f.page.locator('[data-confirm-diff="src/new.js"]').click();
    await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").toContainText('（新文件，未纳入版本控制）');
    await box.locator('[data-dv-view="unified"]').click();
    await expect(box.locator('.dv-u-row.dv-add'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('.dv-u-row.dv-add')").toHaveCount(3);
    await expect(box.locator('.dv-u-row.dv-add .dv-no'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('.dv-u-row.dv-add .dv-no')").toHaveText(['', '1', '', '2', '', '3']);
    liteFs.writeFileSync(`${i_PROJECT_ROOT}/src/b.js`, old);
    await f.page.locator('[data-confirm-diff="src/b.js"]').click();
    await expect(box, "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box").toContainText('与 HEAD 一致：无差异');
    await expect(box.locator('.dv-unfold'), "SC-CONFIRM-DIFF-01 Git差异完整页面矩阵：box.locator('.dv-unfold')").toHaveCount(0);
  assert.equal(f.requests('POST', /\/api\/confirms\//).length, 0, '查看与切换差异不能确认或补交');
});
