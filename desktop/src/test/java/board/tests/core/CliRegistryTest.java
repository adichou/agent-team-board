package board.tests.core;

import board.core.CliRegistry;
import board.core.JsonUtil;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import static org.testng.Assert.assertEquals;
import static org.testng.Assert.assertFalse;
import static org.testng.Assert.assertNotNull;
import static org.testng.Assert.assertNull;
import static org.testng.Assert.assertTrue;
import org.testng.annotations.BeforeMethod;
import org.testng.annotations.Test;

/** 用例 C1-C5（命令注册表：装载 / 可见清单 / 查找 / 白名单校验 / 参数装配纯函数）。单号：REQ-20261023-003 */
public class CliRegistryTest {

  private Path tmp;

  /** 自定义测试清单：覆盖可见/隐藏、组级/命令级 agentOnly、必填/可选/旗标参数、坏数据分支。 */
  public static final String TEST_JSON = """
      {
        "groups": [
          {"id": "query", "label": "查询", "commands": [
            {"name": "show", "desc": "查看条目", "needsBoard": true,
             "args": [{"label": "ID", "required": true, "placeholder": "REQ-1"}]},
            {"name": "quick", "desc": "快命令", "needsBoard": false,
             "args": [{"required": true}]},
            {"name": "flagc", "desc": "带旗标", "needsBoard": true,
             "args": [{"label": "要点", "required": true, "flag": "--summary", "placeholder": "x"},
                      {"label": "可选旗标", "flag": "--note"},
                      {"label": "备注"}]},
            {"name": "del", "desc": "删除危险", "danger": true, "options": "--force 越过",
             "args": [{"label": "ID", "required": true}]},
            {"name": "ag", "desc": "agent 专用", "agentOnly": true},
            {"desc": "无名字命令"},
            {"name": "term", "desc": "终端", "disabled": true, "needsBoard": false}
          ]},
          {"id": "ghost", "label": "整组隐藏", "agentOnly": true,
           "commands": [{"name": "batch x", "desc": "批"}]},
          {"id": "empty", "label": "空组", "commands": []},
          {"id": 1, "label": "坏组数字id", "commands": []},
          {"id": "nolabel", "commands": []},
          {"commands": [{"name": "x"}]}
        ]
      }
      """;

  @BeforeMethod
  public void setUp() throws Exception {
    tmp = Files.createTempDirectory("atb-clireg-");
  }

  private CliRegistry testRegistry() throws Exception {
    Path file = tmp.resolve("reg.json");
    Files.writeString(file, TEST_JSON);
    return new CliRegistry(file);
  }

  // C1：装载、可见清单过滤、agentOnly 归一化
  @Test
  public void loadsAndFiltersVisibleGroups() throws Exception {
    CliRegistry reg = testRegistry();
    assertEquals(reg.groups().size(), 3); // 坏组（数字 id / 缺 label）被跳过
    List<CliRegistry.Group> visible = reg.visibleGroups();
    assertFalse(visible.stream().anyMatch(g -> g.id().equals("ghost")), "整组 agentOnly 不出现");
    assertTrue(visible.stream().anyMatch(g -> g.id().equals("empty")), "空命令分组保留（分组内过滤不动分组）");
    CliRegistry.Group query = visible.stream().filter(g -> g.id().equals("query")).findFirst().orElseThrow();
    assertTrue(query.commands().stream().anyMatch(c -> c.name().equals("term")), "disabled 仍可见（仅执行禁用）");
    assertFalse(query.commands().stream().anyMatch(c -> c.name().equals("ag")), "组内 agentOnly 隐藏");
    assertFalse(query.commands().stream().anyMatch(c -> c.name().equals("无名字")), "无名字命令跳过");
    assertEquals(reg.allCommands().size(), 7); // show/quick/flagc/del/ag/term + batch x（无名字命令不入清单）
    assertTrue(reg.findCommand("batch x").agentOnly(), "组级 agentOnly 归一化到命令");
    assertFalse(reg.findCommand("show").agentOnly());
    assertTrue(reg.findCommand("quick").args().isEmpty(), "仅含非法参数的命令解析为空参数");
    // 默认资源装载（classpath）
    CliRegistry defaults = new CliRegistry();
    assertFalse(defaults.groups().isEmpty());
    assertFalse(defaults.visibleGroups().stream().anyMatch(g -> g.id().equals("batch")), "默认清单 batch 组隐藏");
    assertNull(defaults.visibleGroups().stream()
        .filter(g -> g.id().equals("item")).findFirst().orElseThrow().commands().stream()
        .filter(c -> c.name().equals("claim")).findFirst().orElse(null), "默认清单 claim 组内隐藏");
    assertNotNull(defaults.findCommand("batch delete"), "全量清单含 agentOnly 命令（隐藏仅在展示层）");
  }

  // C2：装载容错（缺失 / 损坏 / 非数组）
  @Test
  public void tolerantLoading() throws Exception {
    assertEquals(new CliRegistry(tmp.resolve("missing.json")).groups().size(), 0);
    Path broken = tmp.resolve("broken.json");
    Files.writeString(broken, "{oops");
    assertEquals(new CliRegistry(broken).groups().size(), 0);
    Path notArray = tmp.resolve("not-array.json");
    JsonUtil.writeAtomic(notArray, Map.of("version", 1));
    assertEquals(new CliRegistry(notArray).groups().size(), 0);
    assertEquals(new CliRegistry(tmp.resolve("missing.json")).visibleGroups().size(), 0);
    assertNull(new CliRegistry(tmp.resolve("missing.json")).findCommand("show"));
    // 空注册表的白名单校验拒绝（未注册）
    assertTrue(new CliRegistry(tmp.resolve("missing.json")).validateRunRequest("show", List.of()).error()
        .contains("未注册命令"));
  }

  // C3：精确查找
  @Test
  public void findCommandExactness() throws Exception {
    CliRegistry reg = testRegistry();
    assertEquals(reg.findCommand("show").group(), "query");
    assertEquals(reg.findCommand("batch x").groupLabel(), "整组隐藏");
    assertNull(reg.findCommand("sho"), "前缀不匹配");
    assertNull(reg.findCommand("SHOW"), "大小写敏感");
    assertNull(reg.findCommand(null));
    assertEquals(reg.findCommand("  show  ").name(), "show", "命令名 trim 后精确匹配");
  }

  // C4：白名单校验全分支
  @Test
  public void validateRunRequestBranches() throws Exception {
    CliRegistry reg = testRegistry();
    assertTrue(reg.validateRunRequest(null, List.of()).error().contains("必须是非空命令名"));
    assertTrue(reg.validateRunRequest("   ", List.of()).error().contains("必须是非空命令名"));
    assertTrue(reg.validateRunRequest("nope", List.of()).error().contains("未注册命令"));
    assertTrue(reg.validateRunRequest("ag", List.of()).error().contains("AI Agent 会话工作流命令"));
    assertTrue(reg.validateRunRequest("term", List.of()).error().contains("不提供界面下发"));
    assertTrue(reg.validateRunRequest("show", null).error().contains("args 必须是字符串数组"));
    List<String> withNull = new java.util.ArrayList<>();
    withNull.add("REQ-1");
    withNull.add(null);
    assertTrue(reg.validateRunRequest("show", withNull).error().contains("每一项都必须是字符串"));
    assertTrue(reg.validateRunRequest("show", List.of("REQ-1", "--dir", "/x")).error().contains("不允许在参数中携带 --dir"));
    assertTrue(reg.validateRunRequest("show", List.of("REQ-1", "--dir=/x")).error().contains("不允许在参数中携带 --dir"));
    assertTrue(reg.validateRunRequest("show", List.of()).error().contains("缺少必填位置参数"));
    assertTrue(reg.validateRunRequest("flagc", List.of()).error().contains("缺少必填选项 --summary"));
    assertTrue(reg.validateRunRequest("flagc", List.of("--summary")).error().contains("缺少必填选项"),
        "旗标居末尾无值视为缺失");
    CliRegistry.ValidationResult okPos = reg.validateRunRequest("show", List.of("REQ-1"));
    assertTrue(okPos.ok());
    assertEquals(okPos.tokens(), List.of("show"));
    CliRegistry.ValidationResult okFlag = reg.validateRunRequest("flagc", List.of("--summary", "要点文本"));
    assertTrue(okFlag.ok());
    assertEquals(okFlag.tokens(), List.of("flagc"));
    CliRegistry.ValidationResult okEq = reg.validateRunRequest("flagc", List.of("--summary=要点"));
    assertTrue(okEq.ok(), "--flag=值 形式放行");
    CliRegistry.ValidationResult okNoArgs = reg.validateRunRequest("quick", List.of());
    assertTrue(okNoArgs.ok(), "无参数命令零参数放行");
    CliRegistry.ValidationResult okSpace = reg.validateRunRequest("batch x", List.of());
    assertFalse(okSpace.ok(), "agentOnly 即便带名也拒绝");
    assertEquals(reg.validateRunRequest("batch x", List.of()).tokens(), List.of());
  }

  // C5：参数装配纯函数
  @Test
  public void argAssemblyPureFunctions() throws Exception {
    CliRegistry reg = testRegistry();
    CliRegistry.CommandSpec flagc = reg.findCommand("flagc");
    Map<String, String> vals = new LinkedHashMap<>();
    vals.put("要点", "修复完成");
    assertEquals(CliRegistry.buildArgs(flagc, vals, "  --json   demo "),
        List.of("--summary", "修复完成", "--json", "demo"), "空值跳过 + 旗标成对 + 附加 token 化");
    assertEquals(CliRegistry.missingRequired(flagc, vals), List.of());
    Map<String, String> empty = Map.of();
    assertEquals(CliRegistry.missingRequired(flagc, empty), List.of("要点"), "仅必填计入（可选旗标/备注不计）");
    assertEquals(CliRegistry.previewText(flagc, vals, "--json", "/p"),
        "$ atb flagc --summary 修复完成 --note <可选旗标> <备注> --json --dir /p",
        "预览含空值占位与注入 --dir");
    assertEquals(CliRegistry.previewText(flagc, empty, "", null), "$ atb flagc --summary <要点> --note <可选旗标> <备注>",
        "无项目不加 --dir");
    assertEquals(CliRegistry.previewText(flagc, empty, "", ""), "$ atb flagc --summary <要点> --note <可选旗标> <备注>",
        "空项目路径不加 --dir");
    CliRegistry.CommandSpec show = reg.findCommand("show");
    assertEquals(CliRegistry.buildArgs(show, Map.of("ID", "REQ-9"), ""), List.of("REQ-9"));
    assertEquals(CliRegistry.previewText(show, Map.of("ID", "REQ-9"), "", "/p"), "$ atb show REQ-9 --dir /p");
  }
}
