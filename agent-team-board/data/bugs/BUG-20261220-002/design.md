# 设计说明

## 引入来源

本单最初登记的现象（全量测试约 50 例红灯）来自 BUG-20261217-017：该单给 `atb refine done` 加了技术栈一致性检查，并按「清单声明 typescript 依赖」把本仓识别成 TypeScript 项目，于是本仓所有经它核验 `.mjs` 用例的既有测试一起红灯。引入提交 b31300c60（实现）与 2c50bc215（测试）。

2026-12-20 按人工答复重新界定范围后，本单处理的是这个根因修复后新暴露的连带问题：REQ-20261218-014 让本仓清单显式声明了 `"atb": { "language": "js" }`，而从本仓清单复制出假项目清单的测试夹具把这句声明一起抄走，TS / 混合栈夹具被识别成纯 JS。

## 根因

三个夹具（stack-aware-prompts、lang-router、lint-hint-stack）都用类似下面的写法造假项目清单：

```js
const manifest = { ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } };
```

复制来的内容里现在多了 `atb` 段。ATB 的语言识别以显式声明优先（014 的设计：声明了 `atb.language` 就不再按依赖自动识别），所以夹具再怎么加 typescript 依赖、再附 Package.swift，假项目都被判成纯 JS。

## 修法（只动测试夹具，不动业务源码）

复制清单后删掉 `atb` 段，让夹具项目的语言只由夹具参数决定：

```js
const manifest = { ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } };
delete manifest.atb;   // 不继承宿主仓的显式语言声明
```

- 落点共 3 个文件、3 处装配函数：
  - `scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs` 的 `f_seedWorld`
  - `scripts/tests/bin/loop/lang-router-req-20261218-002.test.mjs` 的 `f_seedWorld`（只在 `!noManifest` 分支里写清单，`delete` 放在生成 manifest 之后即可）
  - `scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs` 的 `f_manifest`
- 用例的业务断言一字不改。
- 主仓 dev 工作区里已有一份未提交的同样修正（处置子代理所做，2026-12-20 核对时仍在工作区），可作为开发参考；本单只落地自己范围内的 3 个文件。`refine-stack-mismatch-bug-2026121717.test.mjs` 的同类修正归 BUG-20261220-001。

## 为什么不在业务侧修

显式声明优先于依赖自动识别是 014 有意设计的行为（用户的声明应当说了算），业务侧没有缺陷；问题只在夹具把「别人的声明」抄进了自己的假项目。

## 上一轮分析的留存结论

上一轮（范围重新界定前）的结论仍成立的部分：本单与 001 同根因；本仓清单声明 js 的守护用例已并入 REQ-20261218-014 的 SC-20，本单不再登记。上一轮写的 `scripts/tests/config/package.test.mjs` 里的 SC-01 与 014 的 SC-20 是同一用例，本单工作区已不再保留那份改动。
