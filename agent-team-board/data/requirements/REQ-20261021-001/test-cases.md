# 需求页面功能用例 — REQ-20261021-001

新增需求页用例 93 个；沿用官网设置两例，Subcutaneous 聚合预计 95 个业务用例。

所有用例从 Playwright 真实页面进入，服务端业务运行在 litenvi-node 中；初始文件、状态与执行账本仅在 memfs 装配期播种，后续变更经生产接口。

| 编号 | 场景 | 输入 | 预期 | 文件 |
| --- | --- | --- | --- | --- |
| SC-REQ-ASSOC-01 | 待测试报告元信息与无提交标记。 | 带认领者和上报覆盖率的条目。 | 待测试档及详情展示上报信息、覆盖率、认领者，无关联提交时明确未提交。 | `scripts/tests/subcutaneous/requirements-associations.test.mjs` |
| SC-REQ-ASSOC-02 | 关联 Git 提交号展示及复制。 | 已完成条目的 README 在内存 Git 中有带单号提交。 | 展示短 hash，双击复制完整 hash，不误打开详情。 | `scripts/tests/subcutaneous/requirements-associations.test.mjs` |
| SC-REQ-ASSOC-03 | 提交查询失败可就地重试。 | 提交状态 GET 首次 503，已完成条目。 | 显示失败徽标，重试恢复真实无提交状态。 | `scripts/tests/subcutaneous/requirements-associations.test.mjs` |
| SC-REQ-ASSOC-04 | 存量下属 Bug 关联与导航。 | 需求目录包含历史嵌套 Bug，Bug 的 parent 指向该需求。 | 父条目显示 Bug 数量与子列表，点击可查看对应 Bug。 | `scripts/tests/subcutaneous/requirements-associations.test.mjs` |
| SC-REQ-ASSOC-05 | Markdown 文档移除脚本和事件属性。 | 说明文档包含 script 和 onclick 标签。 | 正常段落展示，脚本及事件属性不进入文档 DOM。 | `scripts/tests/subcutaneous/requirements-associations.test.mjs` |
| SC-REQ-ASSOC-06 | 文档截图灯箱与失效占位。 | 说明包含一个合法 SVG 和一个缺失截图。 | 合法截图点击可放大并关闭，缺失截图显示错误占位。 | `scripts/tests/subcutaneous/requirements-associations.test.mjs` |
| SC-REQ-BATCH-01 | 全选全不选和选择不打开详情。 | 三个待接受条目，单选、全选、全不选。 | 数量正确，动作组按选择显隐，不修改状态。 | `scripts/tests/subcutaneous/requirements-batch.test.mjs` |
| SC-REQ-BATCH-02 | 搜索范围内批量接受。 | 三个待接受条目，关键词仅命中两条。 | 全选只选可见匹配条目，只接受这两条，另一条保持待接受。 | `scripts/tests/subcutaneous/requirements-batch.test.mjs` |
| SC-REQ-BATCH-03 | 批量移入计划。 | 同档两条合法候选，选择全部执行。 | 两项都完成目标流转，成功计数正确且勾选清除。 | `scripts/tests/subcutaneous/requirements-batch.test.mjs` |
| SC-REQ-BATCH-04 | 批量驳回待接受。 | 同档两条合法候选，选择全部执行。 | 两项都完成目标流转，成功计数正确且勾选清除。 | `scripts/tests/subcutaneous/requirements-batch.test.mjs` |
| SC-REQ-BATCH-05 | 批量移出计划。 | 同档两条合法候选，选择全部执行。 | 两项都完成目标流转，成功计数正确且勾选清除。 | `scripts/tests/subcutaneous/requirements-batch.test.mjs` |
| SC-REQ-BATCH-06 | 批量部分失败并只重试失败项。 | 两项批量接受，第二项一次 503。 | 第一项成功不回滚，第二项保留勾选和原因，重试不重复写第一项。 | `scripts/tests/subcutaneous/requirements-batch.test.mjs` |
| SC-REQ-BATCH-07 | 档位选择隔离和非选择档隐藏控件。 | 待接受和已接受分别选择，再切开发中。 | 选择桶互不覆盖；开发中隐藏批量选择按钮。 | `scripts/tests/subcutaneous/requirements-batch.test.mjs` |
| SC-REQ-BATCH-08 | 批量接受在途禁止重复操作。 | 第一项请求等待，重复触发接受按钮。 | 按钮与勾选禁用，在途请求只有一次，释放后均接受。 | `scripts/tests/subcutaneous/requirements-batch.test.mjs` |
| SC-REQ-CREATE-01 | 新建面板打开取消与重开。 | 空项目打开新建，填写后取消并重新打开。 | 目标项目明确、焦点进入标题；取消零写入且重开清空表单。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-02 | 空白标题在前端拒绝。 | 标题仅为空格，点击创建并接受。 | 显示标题不能为空，不产生新建请求和条目。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-03 | 创建需求并持久化说明。 | 带空白标题和多行描述，普通创建。 | 归一输入，状态待接受，README 保留描述，产生内存 Git 留痕。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-04 | 创建需求并接受。 | 完整需求标题，点击创建并接受。 | 一次请求直接 accepted，已接受档可找到，无额外状态请求。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-05 | 切换类型创建独立 Bug。 | 类型改为 Bug，填写现象并提交。 | 共用描述字段，生成独立 BUG 编号与 bugs 目录。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-06 | 创建失败保留草稿并可重试。 | 首次 POST new 返回 503，第二次恢复。 | 显示错误、输入保留、按钮恢复，重试仅新增一条。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-07 | 创建在途禁用重复提交。 | 内存请求等待手动释放，重复触发表单提交。 | 按钮显示忙态，两次页面提交只产生一次写入。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-08 | 上传截图移除与预览。 | 上传一张 SVG、打开大图、Esc 关闭并移除。 | 预览可见，关闭仅影响预览；移除计数归零且无提交。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-09 | 截图数量与类型大小校验。 | 依次选择 PDF、超过 8MB 的图片、10 张合法图片。 | 非法输入有错误且不加入，合法图片最多九张。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-10 | 带截图创建并归档附件。 | 上传 SVG 并创建需求。 | 附件文件字节正确，README 有相对引用，描述页可显示真实附件。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-11 | 截图能力预检失败保留草稿。 | 附件探针返回未知接口，随后恢复再提交。 | 指引重启旧服务，不丢截图、不发创建；重试成功。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-CREATE-12 | 标题中的 HTML 按文字展示。 | 创建含标签样式文字的需求。 | 标题原样显示，不执行标签或发出标签内的请求。 | `scripts/tests/subcutaneous/requirements-create.test.mjs` |
| SC-REQ-DETAIL-01 | 详情打开高亮与关闭。 | 点击列表条目，再按关闭按钮和 Esc。 | 基本信息正确，选中行高亮，关闭恢复选择提示。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-02 | 说明设计许可和测试报告页签。 | 含全部文档的条目，逐一点击文档页签。 | 实际文档正文和选中状态正确，许可和报告条件页签可见。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-03 | 缺失文档与固定测试页签空态。 | 条目仅有 README，点击设计和两个测试页签。 | 缺失文档有明确空态，固定测试页签可见，许可和报告不显示。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-04 | 文档读取失败后再次读取。 | README 首次返回 503，再次进入页签。 | 错误提示明确，重试后真实正文可见。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-05 | 详情上下条按钮和键盘导航。 | 同档三条需求，依次前后导航。 | 边界按钮不可操作，顺序和位置正确，不循环越界。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-06 | 复制单号不误打开详情。 | 点击卡片复制按钮，再点击详情复制按钮。 | 剪贴板为完整编号；卡片复制不打开详情。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-07 | 刷新恢复筛选搜索详情与文档。 | 搜索并打开说明页签，然后刷新。 | 恢复项目、筛选、关键词、条目和文档页签。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-08 | 窄屏详情遮罩与返回。 | 小尺寸窗口打开条目并点击遮罩。 | 详情显示且遮罩可见，点击后回到需求列表。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-09 | 文档右键复制讨论引用。 | 选中 README 正文后右键，点击讨论。 | 复制含单号、文件路径、行号和正文的引用；菜单关闭且不改条目。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-10 | 文档相对演示链接打开真实页面。 | 说明包含 ui-demo.html 链接和独立演示文件。 | 改写到当前条目接口，新标签可展示且无 opener。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-11 | 全局快捷键与输入保护。 | 按斜杠、问号、Tab、Esc，在标题输入符号。 | 搜索聚焦、帮助焦点受控，输入符号不误触发全局操作。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-DETAIL-12 | 详情请求失败反馈并可重新打开。 | 条目 GET 一次 503，再次点击行。 | 错误提示，失败不显示伪详情，再次打开成功。 | `scripts/tests/subcutaneous/requirements-detail.test.mjs` |
| SC-REQ-EDIT-01 | 编辑初始值与取消。 | 待接受条目从卡片打开编辑，修改后取消。 | 正确回填标题描述，取消不保存，详情不会被卡片按钮误打开。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-EDIT-02 | 编辑无变化与空标题校验。 | 原值直接保存，再清空标题保存。 | 显示无变化或标题不能为空，均不发送保存请求。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-EDIT-03 | 编辑标题描述并刷新详情。 | 详情中打开编辑，修改标题及多行描述并保存。 | 元数据与 README 同步更新，详情保持打开并刷新，无额外条目。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-EDIT-04 | 编辑读取失败重试。 | 说明文档 GET 一次 503，随后恢复。 | 显示读取失败，表单隐藏，重试回填原值。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-EDIT-05 | README 缺描述节拒绝伪空表单。 | README 只有标题且缺少描述节。 | 明确缺节错误，保存表单不可见，原始文件不被覆盖。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-EDIT-06 | 保存失败保留编辑草稿。 | 保存 content 一次 503，随后重试。 | 失败保留草稿、可重新保存，文件只在成功后改变。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-EDIT-07 | 编辑保存中禁止关闭与重复写入。 | 保存请求挂起，按 Esc 并再次提交表单。 | 面板保持打开，写入请求只有一次，释放后保存成功。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-EDIT-08 | 删除取消与确认删除。 | 详情打开后点击删除，先取消再确认。 | 取消零写入，确认后状态和整个目录移除，生成 Git 留痕，详情关闭。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-EDIT-09 | 删除失败保留原条目。 | DELETE 一次返回 503。 | 错误可见，条目和文件均保留，重试可以删除。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-EDIT-10 | 非待接受条目没有编辑删除入口。 | 已接受、已计划、开发中、已完成条目。 | 列表与详情都不提供编辑删除入口。 | `scripts/tests/subcutaneous/requirements-edit.test.mjs` |
| SC-REQ-HOLD-01 | 人工决策聚合卡与时间线。 | 两项未答的受阻条目。 | 问题与未答数量正确，复工禁用，时间线可展开收起。 | `scripts/tests/subcutaneous/requirements-holds.test.mjs` |
| SC-REQ-HOLD-02 | 部分答复保存草稿与重开。 | 只回答 q1 并填写补充说明。 | 持久化归一答复、剩余一项，复工仍禁用，重开保留草稿。 | `scripts/tests/subcutaneous/requirements-holds.test.mjs` |
| SC-REQ-HOLD-03 | 答齐决策复工回计划。 | 两项全部作答，保存后点击复工。 | 卡片复工可用，条目回 planned、认领清空、决策留痕保留。 | `scripts/tests/subcutaneous/requirements-holds.test.mjs` |
| SC-REQ-HOLD-04 | 空答复拒绝保存。 | 所有答复为空白。 | 面板提示至少答一项，不发保存请求，不改变决策记录。 | `scripts/tests/subcutaneous/requirements-holds.test.mjs` |
| SC-REQ-HOLD-05 | 决策读取失败重试。 | 详情 GET 一次 503。 | 显示错误、隐藏表单，点击重试后恢复问题。 | `scripts/tests/subcutaneous/requirements-holds.test.mjs` |
| SC-REQ-HOLD-06 | 决策保存失败保留输入。 | 答复保存一次 503 后重试。 | 失败保留输入，记录不变，重试后落盘。 | `scripts/tests/subcutaneous/requirements-holds.test.mjs` |
| SC-REQ-HOLD-07 | 未答决策确认完成的取消与强制留痕。 | 受阻条目从详情确认完成，先取消再显式确认。 | 取消零状态写入，显式确认携带 force，条目完成且决策闭环。 | `scripts/tests/subcutaneous/requirements-holds.test.mjs` |
| SC-REQ-HOLD-08 | 决策聚合读取失败及重试。 | 初次 GET holds 返回 503。 | 需求列表仍可用，错误显示于聚合区，点击重试恢复卡片。 | `scripts/tests/subcutaneous/requirements-holds.test.mjs` |
| SC-REQ-LIST-01 | 初始化后的需求列表空态。 | 已初始化且无条目的独立项目。 | 六档数量为零，显示创建引导，详情显示选择提示，无业务写入。 | `scripts/tests/subcutaneous/requirements-list.test.mjs` |
| SC-REQ-LIST-02 | 未初始化项目的引导与初始化。 | 只存在项目目录，无看板数据。 | 显示初始化卡、隐藏列表；点击初始化后生成内存看板并切换空列表。 | `scripts/tests/subcutaneous/requirements-list.test.mjs` |
| SC-REQ-LIST-03 | 六档筛选与计数。 | 待接受、已接受、已计划、开发中、已上报、已完成各一条，另含一条 Bug。 | 每档只显示该档条目，待测试从 in-progress 派生，数量保持正确。 | `scripts/tests/subcutaneous/requirements-list.test.mjs` |
| SC-REQ-LIST-04 | 服务端五种排序与刷新记忆。 | 创建、更新时间顺序不同的三个条目，逐个切换排序。 | 列表顺序与排序请求一致，刷新保留所选排序。 | `scripts/tests/subcutaneous/requirements-list.test.mjs` |
| SC-REQ-LIST-05 | 标题、单号搜索及清除。 | 两个待接受条目，分别按独特标题、单号搜索，再清空。 | 结果匹配，反馈可见，清除后恢复列表且搜索条件不改变状态。 | `scripts/tests/subcutaneous/requirements-list.test.mjs` |
| SC-REQ-LIST-06 | 文档正文搜索与点击命中。 | 标题不包含关键词、说明正文包含独特词的条目。 | 服务端搜索返回文档命中，点击打开对应条目及说明正文。 | `scripts/tests/subcutaneous/requirements-list.test.mjs` |
| SC-REQ-LIST-07 | 无结果搜索与失败重试。 | 不存在的关键词；随后给一次搜索注入 503。 | 空结果有反馈；失败不伪装空结果，点击重试恢复并保留关键词。 | `scripts/tests/subcutaneous/requirements-list.test.mjs` |
| SC-REQ-LIST-08 | 已完成列表默认上限与历史搜索。 | 101 条已完成条目，搜索最早一条的独特标题。 | 默认最多显示 100 条并说明范围，搜索可找到被截断的历史条目。 | `scripts/tests/subcutaneous/requirements-list.test.mjs` |
| SC-REQ-POLICY-01 | 依赖选择搜索保存与重读。 | 两个候选条目，展开批量设置、搜索并勾选依赖。 | 不提供自依赖，保存持久化，重开后勾选恢复。 | `scripts/tests/subcutaneous/requirements-policy.test.mjs` |
| SC-REQ-POLICY-02 | 依赖保存失败保留选择。 | 依赖 POST 一次 503，随后重试。 | 显示局部错误且勾选不丢，成功后实际持久化。 | `scripts/tests/subcutaneous/requirements-policy.test.mjs` |
| SC-REQ-POLICY-03 | 循环依赖被服务端拒绝。 | B 已依赖 A，尝试通过界面设置 A 依赖 B。 | 明确循环错误，不持久化非法依赖。 | `scripts/tests/subcutaneous/requirements-policy.test.mjs` |
| SC-REQ-POLICY-04 | 条目显式模型与恢复继承。 | 展开模型设置，保存显式模型和强度，再恢复继承。 | 输入区域按方式显示，保存到条目策略，重读一致。 | `scripts/tests/subcutaneous/requirements-policy.test.mjs` |
| SC-REQ-POLICY-05 | 模型校验失败与读取失败提示。 | 策略 GET 一次 503；重开恢复后提交空显式模型。 | 读取错误明确，非法模型不覆盖已有策略。 | `scripts/tests/subcutaneous/requirements-policy.test.mjs` |
| SC-REQ-ROBUST-01 | 首次看板读取失败与重载恢复。 | 首次 GET board 返回 503。 | 连接标记离线，重载后恢复真实列表，不自动写数据。 | `scripts/tests/subcutaneous/requirements-resilience.test.mjs` |
| SC-REQ-ROBUST-02 | 关闭编辑面板后迟到读取不回填。 | README 请求等待，先关闭编辑面板再释放。 | 面板保持关闭，旧响应不重新打开面板或改状态。 | `scripts/tests/subcutaneous/requirements-resilience.test.mjs` |
| SC-REQ-ROBUST-03 | 文档迟到响应不覆盖新页签。 | 说明请求等待，期间切到设计页，再释放说明。 | 设计正文和选中页签保持，说明旧响应丢弃。 | `scripts/tests/subcutaneous/requirements-resilience.test.mjs` |
| SC-REQ-ROBUST-04 | 搜索旧响应不覆盖新关键词。 | 旧搜索请求等待，输入新词完成后释放旧请求。 | 新词结果与反馈保持，不显示旧条目。 | `scripts/tests/subcutaneous/requirements-resilience.test.mjs` |
| SC-REQ-ROBUST-05 | 新建条目不抢占当前详情。 | 保持旧条目详情，另行创建新条目。 | 新条目出现在列表，原详情仍保持打开。 | `scripts/tests/subcutaneous/requirements-resilience.test.mjs` |
| SC-REQ-ROBUST-06 | 轮询吸收另一个浏览器页面的变更。 | 第二页接受同一条目，第一页面等待轮询。 | 第一页面列表移除待接受条目，详情更新为已接受。 | `scripts/tests/subcutaneous/requirements-resilience.test.mjs` |
| SC-REQ-ROBUST-07 | 无项目空态与管理入口。 | 从项目管理面板移出当前唯一项目。 | 显示暂无项目卡，隐藏初始化卡，管理按钮打开面板。 | `scripts/tests/subcutaneous/requirements-resilience.test.mjs` |
| SC-REQ-ROBUST-08 | 切换项目隔离列表与新建目标。 | 两个独立内存项目，切换第二项目后创建条目。 | 列表与新建目标同步，创建请求和文件均归第二项目。 | `scripts/tests/subcutaneous/requirements-resilience.test.mjs` |
| SC-REQ-TASK-01 | AI 快捷入口资格和完善徽标跳转。 | 已接受未完善条目及无已计划候选。 | 分析可用、开发禁用；点击徽标进入 AI 分析面板。 | `scripts/tests/subcutaneous/requirements-tasks.test.mjs` |
| SC-REQ-TASK-02 | AI 分析创建与提示词复制不受搜索勾选收窄。 | 两个已接受候选，搜索只显示一个并勾选。 | 创建包含全部候选的分析任务，提示词复制，仍停留需求页。 | `scripts/tests/subcutaneous/requirements-tasks.test.mjs` |
| SC-REQ-TASK-03 | AI 开发创建与提示词复制。 | 已计划未认领条目，内存 Git 有 main 和 dev。 | 创建一轮开发任务并复制提示词，保持需求页，状态仍已计划。 | `scripts/tests/subcutaneous/requirements-tasks.test.mjs` |
| SC-REQ-TASK-04 | AI 分析启动失败可恢复。 | 首次 refine create 返回 503。 | 错误可见、按钮恢复可用，重试生成真实任务。 | `scripts/tests/subcutaneous/requirements-tasks.test.mjs` |
| SC-REQ-TASK-05 | 全部已完善时分析禁用。 | 一个已接受且完善完成的条目。 | 显示已完善徽标且分析入口禁用。 | `scripts/tests/subcutaneous/requirements-tasks.test.mjs` |
| SC-REQ-FLOW-01 | 卡片接受与撤销。 | 待接受条目点击接受后点击撤销。 | accepted 与 submitted 持久化正确，不误打开详情。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-02 | 详情接受。 | submitted 条目从详情触发状态操作。 | 状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-03 | 移入计划及撤销。 | accepted 条目从详情触发状态操作。 | 状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-04 | 驳回接受及撤销。 | accepted 条目从详情触发状态操作。 | 状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-05 | 移出计划及撤销。 | planned 条目从详情触发状态操作。 | 状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-06 | 开发中退回已计划。 | developing 条目从详情触发状态操作。 | 状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-07 | 待测试退回已计划。 | confirming 条目从详情触发状态操作。 | 状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-08 | 待测试确认完成及撤销。 | confirming 条目从详情触发状态操作。 | 状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-09 | 驳回完成及撤销。 | done 条目从详情触发状态操作。 | 状态、历史、可撤销行为符合状态机；退回计划清空认领及上报标记。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-10 | 状态变更失败后重试。 | 移入计划首次 503 后恢复。 | 失败保持 accepted 和原历史，重试成功 planned。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |
| SC-REQ-FLOW-11 | 完善中的条目禁止驳回。 | 已接受条目带 refining 账本。 | 显示完善中徽标，驳回按钮禁用但仍可查看详情。 | `scripts/tests/subcutaneous/requirements-transitions.test.mjs` |

## 执行与口径

- 推荐 Node 24。当前 Node 22.12.0 的大批 VM/浏览器用例出现过 SIGSEGV，退出审计不会将崩溃计为通过。本轮最终结果以 Node 24 实跑为准。
- 全部皮下用例：`ATB_BROWSER_CHANNEL=chrome npm exec --yes --package=node@24 -- node scripts/tests/subcutaneous.test.mjs`。
- 单组：`ATB_BROWSER_CHANNEL=chrome npm exec --yes --package=node@24 -- node --experimental-vm-modules --test scripts/tests/subcutaneous/requirements-list.test.mjs`。
- 单例：在上述单组命令的文件参数前加 `--test-name-pattern=SC-REQ-LIST-04`。
- 本机已有 Chrome 使用 ATB_BROWSER_CHANNEL=chrome；使用 Playwright 配套 Chromium 时先 `npx playwright install chromium` 并去掉该变量。
- 预期必须来自产品行为；已发现的排序刷新、详情恢复缺陷保留正确失败断言，禁止跳过或改成符合缺陷现状的预期。
- 需求详情的 cases/coverage 固定页签目前只有缺证据空态；本轮验证现有入口及空态，不把尚未实现的结构化结果渲染标为已覆盖。
- 分组方法关联见每例中文注释及 case-catalog.json；稳定编号用于逐例执行证据核对。

## 生产方法路径对照

| 注释前缀 | 生产文件 |
| --- | --- |
| app | scripts/web/actions/app.mjs |
| board | scripts/web/actions/board.mjs |
| items | scripts/web/actions/items.mjs |
| tasks | scripts/web/actions/tasks.mjs |
| holds | scripts/web/actions/holds.mjs |
| git | scripts/web/actions/git.mjs |
| core | scripts/lib/core.mjs |
| batch | scripts/lib/batch.mjs |
| holdStore | scripts/lib/hold-store.mjs |
| dispatchStore | scripts/lib/dispatch-store.mjs |
| refineStates | scripts/lib/refine-states.mjs |
| doc-view | scripts/web/doc-view.js |
| server | scripts/server.mjs |

跨模块边界：需求页的人工决策为本页功能，作答、草稿、复工、强制完成及错误重试均已覆盖；挂起提交/分析确认表单位于任务模块，不将任务模块全部内部操作计入需求页面完整性。
