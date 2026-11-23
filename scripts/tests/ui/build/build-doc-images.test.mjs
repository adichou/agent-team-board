import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

import { i_openDocuments } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout.trim();
}

/**
 * 场景：发布文档包含本地图片引用，用户在页面审核并提交文档。
 * 输入：【文件】Markdown 和 HTML 引用图片、缺失及忽略的图片、未引用图片和已暂存的无关文件；【Git】dev 分支；【界面】审核并提交。
 * 预期：已引用且存在的图片随文档提交；缺失或忽略图片不阻断，未引用文件和预先暂存的无关文件不进入提交。
 * 单号：BUG-20260928-003、REQ-20261031-004。
 */
test('页面提交发布文档时只包含引用的本地图片', async function test_页面提交发布文档时只包含引用的本地图片(t) {
  // 输入：【文件】Markdown 和 HTML 引用图片、缺失及忽略的图片、未引用图片和已暂存的无关文件；【Git】dev 分支；【界面】审核并提交。
  const f = await i_openDocuments(t, { git: false, version: { langs: ['cn'], items: [{ itemId: 'REQ-20261001-001', commits: [] }] }, seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# README\n\n![图](image/a.png)\n<img src="image/b.png">\n![缺失](image/missing.png)\n![忽略](image/ignored.png)\n![远程](https://example.com/x.png)\n![绝对](/mock/out.png)\n![逃逸](../out.png)\n![源码](scripts/secret.png)\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/image/a.png`, '图片甲');
    fs.writeFileSync(`${i_PROJECT_ROOT}/image/b.png`, '图片乙');
    fs.writeFileSync(`${i_PROJECT_ROOT}/image/unused.png`, '未引用');
    fs.writeFileSync(`${i_PROJECT_ROOT}/image/ignored.png`, '被忽略');
    fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/secret.png`, '源码目录');
    fs.writeFileSync('/mock/out.png', '项目外');
    fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'image/ignored.png\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/base.txt`, '基线');
    fs.writeFileSync(`${i_PROJECT_ROOT}/unrelated.txt`, '无关改动');
  }, setup() {
    f_git(['init', '-b', 'main']);
    f_git(['add', '--', 'base.txt', '.gitignore']);
    f_git(['commit', '-m', '基线']);
    f_git(['switch', '-c', 'dev']);
    f_git(['add', '--', 'unrelated.txt']);
  } });
  await f.page.locator('[data-pf-review]').click();
  for (const file of ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md']) {
    await f.page.locator(`[data-review-tab="${file.replace('.md', '')}"]`).click();
    await f.page.locator(`[data-review-approve="${file}"]`).click();
    await expect(f.page.locator(`[data-review-approve="${file}"]`), "页面提交发布文档时只包含引用的本地图片：f.page.locator(`[data-review-approve=\"${file}\"]`)").toContainText('已审核');
  }
  await f.page.locator('[data-review-close], #bldReviewClose').first().click();
  await expect(f.page.locator('[data-pf-commit]'), "页面提交发布文档时只包含引用的本地图片：f.page.locator('[data-pf-commit]')").not.toHaveAttribute('aria-disabled', 'true');
  await f.page.locator('[data-pf-commit]').click();
  await expect(f.page.locator('#toast'), "页面提交发布文档时只包含引用的本地图片：f.page.locator('#toast')").toContainText('文档已提交');
  await expect(f.page.locator('[data-pf-commit]'), "页面提交发布文档时只包含引用的本地图片：f.page.locator('[data-pf-commit]')").toContainText('已提交');
  const paths = f_git(['ls-tree', '-r', '--name-only', 'HEAD']).split('\n');
  assert.ok(paths.includes('README.md') && paths.includes('image/a.png') && paths.includes('image/b.png'), '文档和两种引用方式的图片应进入提交');
  assert.ok(!paths.includes('image/unused.png') && !paths.includes('image/ignored.png') && !paths.includes('scripts/secret.png') && !paths.includes('unrelated.txt'), '未引用、忽略及源码目录的图片与其他暂存文件不能夹带');
  assert.match(f_git(['status', '--porcelain']), /A\s+unrelated\.txt/, '原有暂存文件应保留在索引中');
});

/**
 * 场景：文档正文不变，引用图片分别有新增和无变化。
 * 输入：【文件】已提交的发布文档及图片；【Git】dev 分支，图片分别未提交或已提交；【界面】审核并提交。
 * 预期：图片新增时产生提交；全部无变化时提示未制造空提交。
 * 单号：BUG-20260928-003、REQ-20261031-004。
 */
test('页面提交区分仅图片变化与全部无变化', async function test_页面提交区分仅图片变化与全部无变化(t) {
  // 输入：【文件】已提交的发布文档及图片；【Git】dev 分支，图片分别未提交或已提交；【界面】审核并提交。
  for (const imageCommitted of [false, true]) {
    const f = await i_openDocuments(t, { git: false, version: { langs: ['cn'], items: [{ itemId: 'REQ-20261001-001', commits: [] }] }, seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# README\n\n![图](image/a.png)\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/image/a.png`, '图片');
    }, setup() {
      f_git(['init', '-b', 'main']);
      f_git(['add', '--', 'README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md', ...(imageCommitted ? ['image/a.png'] : [])]);
      f_git(['commit', '-m', '文档基线']);
      f_git(['switch', '-c', 'dev']);
    } });
    const before = f_git(['rev-parse', 'HEAD']);
    await f.page.locator('[data-pf-review]').click();
    for (const file of ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md']) {
      await f.page.locator(`[data-review-tab="${file.replace('.md', '')}"]`).click();
      await f.page.locator(`[data-review-approve="${file}"]`).click();
      await expect(f.page.locator(`[data-review-approve="${file}"]`), "页面提交区分仅图片变化与全部无变化：f.page.locator(`[data-review-approve=\"${file}\"]`)").toContainText('已审核');
    }
    await f.page.locator('[data-review-close], #bldReviewClose').first().click();
    await expect(f.page.locator('[data-pf-commit]'), "页面提交区分仅图片变化与全部无变化：f.page.locator('[data-pf-commit]')").not.toHaveAttribute('aria-disabled', 'true');
    await f.page.locator('[data-pf-commit]').click();
    await expect(f.page.locator('#toast'), "页面提交区分仅图片变化与全部无变化：f.page.locator('#toast')").toContainText(imageCommitted ? '文档无变化，未空提交' : '文档已提交');
    assert.equal(f_git(['rev-parse', 'HEAD']) === before, imageCommitted, '仅图片新增应产生提交；全部无变化不能制造空提交');
    assert.ok(f_git(['ls-tree', '-r', '--name-only', 'HEAD']).split('\n').includes('image/a.png'), '提交快照应包含被引用的图片');
  }
});
