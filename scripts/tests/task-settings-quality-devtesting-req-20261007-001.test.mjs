#!/usr/bin/env node
// REQ-20261007-001 契约测试 —— 项目设置新增两组独立配置（数据层）：
//   1) quality.enforceChangedBranch100：项目分支覆盖率 100% 开关（默认关闭，严格布尔，独立保存）
//   2) developmentTesting：皮下 TDD（subcutaneousTdd.enabled）与 MEIT（meit.*）两个项目级开关
//      （默认关闭、严格布尔校验、互不联动、与 quality 独立；MEIT 关闭允许保留库草稿）
// 覆盖（SET-01～02、OPT-01～05；并回归覆盖 loadTaskSettings / saveTaskSettings 的全部既有分支）：
//   - 默认关闭与旧数据兼容（缺字段归一、不丢既有 refine/models/agents 字段）
//   - 严格布尔与非法值整体拒绝（不产生半截配置）
//   - MEIT 开启必须有库地址与版本；关闭时草稿保留
//   - 三组配置（quality / subcutaneousTdd / meit）保存互不改写
// 用法：node scripts/tests/task-settings-quality-devtesting-req-20261007-001.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as core from '../lib/core.mjs';
import * as taskSettings from '../lib/task-settings.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

const mkDir = () => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-ts-quality-')));
  core.initData(root);
  const dataDir = core.dataDirFrom(root);
  return { root, dataDir, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
};

const settingsFile = (dataDir) => path.join(dataDir, 'runtime', 'tasks', 'settings.json');
const writeRaw = (dataDir, obj) => {
  fs.mkdirSync(path.dirname(settingsFile(dataDir)), { recursive: true });
  fs.writeFileSync(settingsFile(dataDir), JSON.stringify(obj));
};

// ---------- 新增配置：默认关闭与旧数据兼容 ----------

t('SET-01/OPT-01 默认关闭：空项目读取 quality 与 developmentTesting 全为关闭，library 为默认推荐形态', () => {
  const h = mkDir();
  try {
    const s = taskSettings.loadTaskSettings(h.dataDir);
    assert.deepEqual(s.quality, { enforceChangedBranch100: false }, 'quality 默认关闭');
    assert.deepEqual(
      s.developmentTesting,
      {
        subcutaneousTdd: { enabled: false },
        meit: { enabled: false, stack: 'node-js', library: { name: 'litenvi-node', source: 'local', location: '', revision: '' } },
      },
      'developmentTesting 默认关闭，库为 litenvi-node 本地来源推荐形态',
    );
  } finally { h.cleanup(); }
});

t('SET-01 旧数据兼容：存量设置文件无新字段时读取为关闭，且不改动既有字段', () => {
  const h = mkDir();
  try {
    writeRaw(h.dataDir, {
      version: 1,
      agents: { refine: ['codex'], develop: ['zcode', 'codex'] },
      models: { refine: { zcode: { source: 'manual', model: 'glm-5.3', level: 'medium' } } },
      refine: { autoPlanAfterDone: true },
    });
    const s = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(s.quality.enforceChangedBranch100, false, '旧数据无 quality 字段等同关闭');
    assert.equal(s.developmentTesting.subcutaneousTdd.enabled, false, '旧数据皮下 TDD 关闭');
    assert.equal(s.developmentTesting.meit.enabled, false, '旧数据 MEIT 关闭');
    assert.deepEqual(s.agents.refine, ['codex'], '既有 agents 不受影响');
    assert.equal(s.models.refine.zcode.model, 'glm-5.3', '既有 models 不受影响');
    assert.equal(s.refine.autoPlanAfterDone, true, '既有 refine 开关不受影响');
  } finally { h.cleanup(); }
});

t('OPT-01 宽松读归一：损坏/非法存量形态一律回落关闭与默认，不抛错', () => {
  const h = mkDir();
  try {
    writeRaw(h.dataDir, {
      version: 1,
      quality: { enforceChangedBranch100: 'true' },
      developmentTesting: {
        subcutaneousTdd: { enabled: 'yes' },
        meit: { enabled: 1, stack: 'python', library: { name: 5, source: 'npm', location: null, revision: [] } },
      },
    });
    const s = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(s.quality.enforceChangedBranch100, false, '字符串真值不视为开启（严格布尔读取）');
    assert.equal(s.developmentTesting.subcutaneousTdd.enabled, false, '非法 enabled 归一关闭');
    assert.equal(s.developmentTesting.meit.enabled, false, '非法 meit.enabled 归一关闭');
    assert.equal(s.developmentTesting.meit.stack, 'node-js', '非法 stack 回落 node-js');
    assert.deepEqual(
      s.developmentTesting.meit.library,
      { name: 'litenvi-node', source: 'local', location: '', revision: '' },
      '非法 library 字段回落默认推荐形态',
    );
  } finally { h.cleanup(); }
});

t('宽松读归一：合法存量值读回（含草稿保留与 trith 值裁剪）', () => {
  const h = mkDir();
  try {
    writeRaw(h.dataDir, {
      version: 1,
      quality: { enforceChangedBranch100: true },
      developmentTesting: {
        subcutaneousTdd: { enabled: true },
        meit: {
          enabled: false,
          stack: 'node-js',
          library: { name: 'litenvi-node', source: 'github', location: 'https://github.com/a/litenvi-node', revision: 'v1.2.3 ' },
        },
      },
    });
    const s = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(s.quality.enforceChangedBranch100, true, '合法 quality 值读回');
    assert.equal(s.developmentTesting.subcutaneousTdd.enabled, true, '合法皮下 TDD 值读回');
    assert.equal(s.developmentTesting.meit.library.source, 'github', '合法来源读回');
    assert.equal(s.developmentTesting.meit.library.revision, 'v1.2.3', '读取时去除首尾空白');
    assert.equal(s.developmentTesting.meit.enabled, false, 'MEIT 保持关闭（草稿保留形态合法）');
    // 缺 meit / 缺 library 的部分形态：已保存子键读回，缺失子键回落默认
    writeRaw(h.dataDir, { version: 1, developmentTesting: { subcutaneousTdd: { enabled: true } } });
    const noMeit = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(noMeit.developmentTesting.subcutaneousTdd.enabled, true, '缺 meit 时皮下 TDD 读回');
    assert.deepEqual(noMeit.developmentTesting.meit.library, { name: 'litenvi-node', source: 'local', location: '', revision: '' }, '缺 meit 时库回落默认');
    writeRaw(h.dataDir, { version: 1, developmentTesting: { meit: { enabled: true } } });
    const noLib = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(noLib.developmentTesting.meit.enabled, true, '缺 library 时 MEIT 开启读回');
    assert.equal(noLib.developmentTesting.meit.library.name, 'litenvi-node', '缺 library 时库回落默认推荐');
  } finally { h.cleanup(); }
});

// ---------- 保存与独立性 ----------

t('SET-02 保存与重读：quality 开关保存 true / false 均可持久化', () => {
  const h = mkDir();
  try {
    let s = taskSettings.saveTaskSettings(h.dataDir, { quality: { enforceChangedBranch100: true } });
    assert.equal(s.quality.enforceChangedBranch100, true, '保存返回开启');
    s = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(s.quality.enforceChangedBranch100, true, '重读为开启');
    s = taskSettings.saveTaskSettings(h.dataDir, { quality: { enforceChangedBranch100: false } });
    assert.equal(s.quality.enforceChangedBranch100, false, '可再保存关闭');
    assert.equal(taskSettings.loadTaskSettings(h.dataDir).quality.enforceChangedBranch100, false, '重读为关闭');
  } finally { h.cleanup(); }
});

t('OPT-03 四组合独立：皮下 TDD / MEIT 各自保存开关，互不改写也不联动 quality', () => {
  const h = mkDir();
  try {
    taskSettings.saveTaskSettings(h.dataDir, { quality: { enforceChangedBranch100: true } });
    // 关/关
    let s = taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { subcutaneousTdd: { enabled: false }, meit: { enabled: false } } });
    assert.equal(s.developmentTesting.subcutaneousTdd.enabled, false, '关/关：皮下 TDD 关');
    assert.equal(s.developmentTesting.meit.enabled, false, '关/关：MEIT 关');
    assert.equal(s.quality.enforceChangedBranch100, true, '关/关：quality 不被联动改写');
    // 开/关
    s = taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { subcutaneousTdd: { enabled: true } } });
    assert.equal(s.developmentTesting.subcutaneousTdd.enabled, true, '开/关：皮下 TDD 开');
    assert.equal(s.developmentTesting.meit.enabled, false, '开/关：MEIT 不被隐式开启');
    // 开/开
    s = taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { meit: { enabled: true, stack: 'node-js', library: { location: '/libs/litenvi-node', revision: 'v1.2.3' } } } });
    assert.equal(s.developmentTesting.meit.enabled, true, '开/开：MEIT 开');
    assert.equal(s.developmentTesting.meit.stack, 'node-js', '合法技术栈显式保存读回');
    assert.equal(s.developmentTesting.subcutaneousTdd.enabled, true, '开/开：皮下 TDD 保持');
    // 关/开
    s = taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { subcutaneousTdd: { enabled: false } } });
    assert.equal(s.developmentTesting.subcutaneousTdd.enabled, false, '关/开：皮下 TDD 关');
    assert.equal(s.developmentTesting.meit.enabled, true, '关/开：MEIT 保持开启');
    assert.equal(taskSettings.loadTaskSettings(h.dataDir).quality.enforceChangedBranch100, true, 'quality 全程不被改写');
  } finally { h.cleanup(); }
});

t('OPT-04 局部保存不丢字段：仅保存一组时其余两组与既有 refine/models 原样保留', () => {
  const h = mkDir();
  try {
    taskSettings.saveTaskSettings(h.dataDir, {
      refine: { autoPlanAfterDone: true },
      models: { develop: { codex: { model: 'glm-5.3', level: 'low' } } },
    });
    taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { meit: { enabled: false, library: { location: '/libs/litenvi-node' } } } });
    const s = taskSettings.saveTaskSettings(h.dataDir, { quality: { enforceChangedBranch100: true } });
    assert.equal(s.refine.autoPlanAfterDone, true, 'refine 开关保留');
    assert.equal(s.models.develop.codex.model, 'glm-5.3', 'models 保留');
    assert.equal(s.developmentTesting.meit.library.location, '/libs/litenvi-node', 'MEIT 关闭时的库草稿保留');
    assert.equal(s.developmentTesting.meit.library.revision, '', '未提供的库字段保持原值（空）');
    assert.equal(s.quality.enforceChangedBranch100, true, '本次保存的 quality 生效');
  } finally { h.cleanup(); }
});

// ---------- 严格校验：非法值整体拒绝 ----------

t('OPT-02 严格布尔：quality / subcutaneousTdd / meit 的 enabled 非布尔一律拒绝且不落半截', () => {
  const h = mkDir();
  try {
    taskSettings.saveTaskSettings(h.dataDir, { quality: { enforceChangedBranch100: true } });
    for (const [patch, label] of [
      [{ quality: { enforceChangedBranch100: 'true' } }, 'quality 字符串'],
      [{ quality: null }, 'quality 非对象'],
      [{ quality: { enforceChangedBranch100: undefined } }, 'quality 缺字段'],
      [{ developmentTesting: 'x' }, 'developmentTesting 非对象'],
      [{ developmentTesting: { subcutaneousTdd: { enabled: 'yes' } } }, '皮下 TDD 字符串'],
      [{ developmentTesting: { subcutaneousTdd: null } }, '皮下 TDD 非对象'],
      [{ developmentTesting: { subcutaneousTdd: { enabled: null } } }, '皮下 TDD null'],
      [{ developmentTesting: { meit: { enabled: 1 } } }, 'MEIT 数字'],
      [{ developmentTesting: { meit: null } }, 'MEIT 非对象'],
    ]) {
      assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, patch), /必须是|非法/, `${label} 应整体拒绝`);
    }
    const s = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(s.quality.enforceChangedBranch100, true, '拒绝后原值不变');
    assert.equal(s.developmentTesting.subcutaneousTdd.enabled, false, '拒绝后皮下 TDD 不被部分保存');
    assert.equal(s.developmentTesting.meit.enabled, false, '拒绝后 MEIT 不被部分保存');
  } finally { h.cleanup(); }
});

t('MEIT 首期仅 Node.js：stack 非法整体拒绝；library 来源与字段非法整体拒绝', () => {
  const h = mkDir();
  try {
    taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { meit: { library: { location: '/libs/litenvi-node', revision: 'v1' } } } });
    for (const [patch, label] of [
      [{ developmentTesting: { meit: { stack: 'python' } } }, '非 node-js 技术栈'],
      [{ developmentTesting: { meit: { library: { source: 'npm' } } } }, '非法来源'],
      [{ developmentTesting: { meit: { library: { name: 5 } } } }, 'name 非字符串'],
      [{ developmentTesting: { meit: { library: { location: null } } } }, 'location 非字符串'],
      [{ developmentTesting: { meit: { library: { revision: [] } } } }, 'revision 非字符串'],
      [{ developmentTesting: { meit: { library: null } } }, 'library 非对象'],
      [{ developmentTesting: { meit: { library: { name: 'x'.repeat(121) } } } }, 'name 超长'],
      [{ developmentTesting: { meit: { library: { location: '/x'.repeat(300) } } } }, 'location 超长'],
      [{ developmentTesting: { meit: { library: { revision: 'v'.repeat(201) } } } }, 'revision 超长'],
    ]) {
      assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, patch), /非法|必须是|不能超过/, `${label} 应整体拒绝`);
    }
    assert.equal(
      taskSettings.loadTaskSettings(h.dataDir).developmentTesting.meit.library.location,
      '/libs/litenvi-node',
      '拒绝后库草稿保持原值',
    );
  } finally { h.cleanup(); }
});

t('MEIT-03 开启约束：缺库地址或版本信息拒绝开启；关闭状态允许空草稿', () => {
  const h = mkDir();
  try {
    assert.throws(
      () => taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { meit: { enabled: true } } }),
      /MEIT 开启必须提供/,
      '无库地址与版本时开启应拒绝',
    );
    assert.throws(
      () => taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { meit: { enabled: true, library: { location: '/libs/litenvi-node' } } } }),
      /MEIT 开启必须提供/,
      '缺版本信息时开启应拒绝',
    );
    assert.equal(taskSettings.loadTaskSettings(h.dataDir).developmentTesting.meit.enabled, false, '开启被拒后保持关闭');
    // 关闭状态：允许空 location / revision 的草稿保存
    const s = taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { meit: { enabled: false, library: { location: '', revision: '' } } } });
    assert.equal(s.developmentTesting.meit.enabled, false, '关闭状态空草稿合法');
    // 已有草稿再开启：先落地址草稿，再补版本，最后开启（两次局部保存合并后满足开启约束）
    taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { meit: { library: { location: '/libs/litenvi-node' } } } });
    taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { meit: { library: { revision: 'v1.2.3' } } } });
    const on = taskSettings.saveTaskSettings(h.dataDir, { developmentTesting: { meit: { enabled: true } } });
    assert.equal(on.developmentTesting.meit.enabled, true, '补齐地址与版本后可开启');
    assert.equal(on.developmentTesting.meit.library.location, '/libs/litenvi-node', '开启后地址草稿生效');
  } finally { h.cleanup(); }
});

// ---------- 既有分支回归（loadTaskSettings / saveTaskSettings 全分支覆盖） ----------

t('回归：保存入口非法形态整体拒绝（patch 非对象 / agents / models / refine 各非法分支）', () => {
  const h = mkDir();
  try {
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, null), /patch 必须是对象/, 'null patch 拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, [1]), /patch 必须是对象/, '数组 patch 拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { agents: 'x' }), /agents 必须是对象/, 'agents 非对象拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { agents: { refine: 'x' } }), /agents.refine 必须是数组/, 'agents.refine 非数组拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { agents: { refine: ['bogus'] } }), /含非法 Agent/, '非法 Agent 名拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { agents: { develop: ['zcode', 'bogus2'] } }), /含非法 Agent/, 'develop 非法 Agent 名拒绝');
    const emptyHidden = taskSettings.saveTaskSettings(h.dataDir, { agents: { refine: [] } });
    assert.deepEqual(emptyHidden.agents.refine, [], '全部隐藏合法（REQ-20260908-026）');
    assert.deepEqual(emptyHidden.agents.develop, ['zcode', 'codex'], '未触及的 develop 保持默认');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { models: 'x' }), /models 必须是对象/, 'models 非对象拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { models: { refine: 'x' } }), /models.refine 必须是对象/, 'models.refine 非对象拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { models: { refine: { zcode: 'x' } } }), /必须是对象/, '模型条目非对象拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { models: { refine: { zcode: { source: 'weird' } } } }), /来源非法/, '非法来源拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { models: { refine: { zcode: { model: 'x'.repeat(121) } } } }), /不能超过/, '模型标识超长拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { models: { refine: { zcode: { level: 'ultra' } } } }), /档位非法/, '非法档位拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { refine: 'x' }), /refine 必须是对象/, 'refine 非对象拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { refine: {} }), /autoPlanAfterDone 必须是布尔值/, 'refine 缺字段拒绝');
    assert.throws(() => taskSettings.saveTaskSettings(h.dataDir, { refine: { autoPlanAfterDone: 'yes' } }), /必须是布尔值/, 'refine 非布尔拒绝');
  } finally { h.cleanup(); }
});

t('回归：模型来源回退与合法保存（无 source 带 model → manual；显式 source 生效）', () => {
  const h = mkDir();
  try {
    let s = taskSettings.saveTaskSettings(h.dataDir, { models: { refine: { zcode: { model: 'glm-5.3' } } } });
    assert.equal(s.models.refine.zcode.source, 'manual', '无 source 写入非空 model 视为手动');
    s = taskSettings.saveTaskSettings(h.dataDir, { models: { develop: { codex: { source: 'manual', model: '', level: 'low' } } } });
    assert.equal(s.models.develop.codex.source, 'manual', '显式 manual 生效');
    assert.equal(s.models.refine.zcode.model, 'glm-5.3', '其他路模型不受影响');
    s = taskSettings.saveTaskSettings(h.dataDir, { models: { refine: { zcode: { model: null } } } });
    assert.equal(s.models.refine.zcode.model, '', 'null model 归一空串');
    // 缺省 patch 调用（默认 {}）：合法保存，分区全保値
    s = taskSettings.saveTaskSettings(h.dataDir);
    assert.equal(s.refine.autoPlanAfterDone, false, '缺省 patch 保存后 refine 保値');
    assert.equal(s.models.refine.zcode.model, '', '缺省 patch 保存后模型保値');
  } finally { h.cleanup(); }
});

t('回归：loadTaskSettings 各归一分支（损坏文件 / agents 非数组 / models 缺省形态 / source 回退）', () => {
  const h = mkDir();
  try {
    writeRaw(h.dataDir, '{ not json');
    let s = taskSettings.loadTaskSettings(h.dataDir);
    assert.deepEqual(s.agents.develop, ['zcode', 'codex'], '损坏 JSON 回落默认');
    writeRaw(h.dataDir, { version: 1, agents: { refine: 'x', develop: ['codex'] } });
    s = taskSettings.loadTaskSettings(h.dataDir);
    assert.deepEqual(s.agents.refine, ['zcode', 'codex'], 'agents.refine 非数组回落默认');
    assert.deepEqual(s.agents.develop, ['codex'], 'agents.develop 合法值保留');
    writeRaw(h.dataDir, 'null');
    s = taskSettings.loadTaskSettings(h.dataDir);
    assert.deepEqual(s.agents.refine, ['zcode', 'codex'], '非对象存量回落默认');
    writeRaw(h.dataDir, { version: 1, agents: null, models: { refine: 'x', develop: { zcode: 'x', codex: { source: 'manual' } } } });
    s = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(s.models.develop.codex.source, 'manual', '合法 source 读回');
    assert.equal(s.models.develop.codex.model, '', '缺 model 归一空串');
    assert.equal(s.models.develop.codex.level, 'medium', '缺 level 回落 develop 缺省档');
    writeRaw(h.dataDir, {
      version: 1,
      models: {
        refine: { zcode: { model: 'glm-5.3', level: 'high' }, codex: { level: 'high' } },
        develop: { zcode: { model: 5, level: 'high' }, codex: { model: 5 } },
      },
    });
    s = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(s.models.refine.zcode.source, 'manual', '存量无 source + 非 model 手工痕迹 → manual');
    assert.equal(s.models.refine.codex.source, 'follow', '存量无 source + 缺省形态 → follow');
    assert.equal(s.models.develop.zcode.source, 'manual', 'model 非字符串但档位偏离缺省仍是手工痕迹');
    assert.equal(s.models.develop.zcode.level, 'high', '合法档位读回');
    assert.equal(s.models.develop.codex.source, 'follow', 'model 非字符串且档位为缺省 → follow');
    assert.equal(s.models.develop.codex.level, 'medium', 'level 非法回落 develop 缺省档');
    writeRaw(h.dataDir, { version: 1, refine: { autoPlanAfterDone: 'yes' } });
    s = taskSettings.loadTaskSettings(h.dataDir);
    assert.equal(s.refine.autoPlanAfterDone, false, 'refine 宽松读仅严格 true 视为开启');
  } finally { h.cleanup(); }
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n    ${String(e.message).split('\n')[0]}`);
  }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
