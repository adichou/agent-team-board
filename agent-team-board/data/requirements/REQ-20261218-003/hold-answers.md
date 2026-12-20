# REQ-20261218-003 待人工决策答复

## q1

答复：口径定为选项 B：栈目录契约文件的模块导出一律用 i_ 前缀，不往 package.json 声明 exports、不改 lint 规则、不加任何豁免。本单三个 stack-support/{js,ts,swift}/package-info.mjs 的七个契约方法全部改为 i_ 前缀导出（如 i_getName、i_getVersion、i_setVersion、i_getLitenviDependency、i_getLintDependency、i_getLintConfigFile，依赖声明读取方法同理），39 条 no-wrong-access-level 错误随之消除。这是整个技术栈接入系列的统一口径，不只是本单；理由是不把包内部的栈契约文件对外公开成入口面。
补充说明：连带改动与复工条件见 q3。此前 REQ-20261218-002、004 的答复按「裸名加 exports」写入，以本次决策为准覆盖。

## q2

答复：选项 A 不采用。本单不往 package.json 加 exports；主分支现有的 exports 段（REQ-20261218-002 的三个骨架文件与 REQ-20261218-005 的三个 lintest-info）随统一改名条目一并移除，本单不动它。
补充说明：分析轮对路线 A 的否决维持，理由更正为：不把包内部的栈契约文件对外公开成入口面。

## q3

答复：采用选项 B；选项 C（等 atb-eslint-plugin 上游开口）不作为前置条件，是否另行登记由人工决定。连带处理分三点。① 另立一条「栈目录契约统一改 i_ 前缀」的条目，由人工登记，范围是：已合入的 REQ-20261218-002（加载器必选方法表与骨架导出）、已合入的 REQ-20261218-005（lintest-info）、待合回的 REQ-20261218-004（code-parser），以及移除 package.json 现有的 exports 段。统一原则：只有模块导出名加 i_ 前缀，加载器返回的栈对象上的方法名保留裸名（getName 等）；调用方与用例经加载器返回的栈对象使用栈能力，不直接导入契约文件取用 i_ 导出。② 本单复工后先交回分析（run receipt --result returned，原因写明依据本次人工决策改用 i_ 前缀），由分析同步修订 README、design、test-cases 里的方法名与调用方式，再转入开发。③ 开发复工条件：统一改名条目合回主分支后再实施，届时已合入的加载器才会按 i_ 前缀的必选方法表校验、本单关联用例才能跑绿；在此之前不要为迁就旧加载器改回裸名。
补充说明：现在直接让开发实施会再次受阻——主分支加载器仍按裸名校验必选方法。建议先登记并推进统一改名条目。
