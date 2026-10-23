package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * 命令注册表（对齐 scripts/lib/cli-registry.mjs，REQ-20260920-004 命令模块唯一清单口径）。
 * 清单载体为结构化资源 board/cmd/cli-commands.json（含全量命令与 agentOnly 标记），
 * 与 Node 注册表的同步性由 npm 门禁测试双向比对兜底（同 req-20260920-004 C1 思路）；
 * 白名单校验 / 可见清单过滤 / 参数装配纯函数均以本类为 Java 侧唯一事实源。
 */
public final class CliRegistry {

  /** 资源路径（随 jar 构建；缺失属打包错误，构建期保证存在）。 */
  private static final String RESOURCE = "/board/cmd/cli-commands.json";

  /** 参数形态：无 flag 为位置参数（按声明顺序），有 flag 为带值旗标（--flag 值）。 */
  public record ArgSpec(String label, boolean required, String placeholder, String flag) {}

  /** 命令规格（agentOnly 已按「命令级或组级任一标记」归一化）。 */
  public record CommandSpec(String name, String desc, boolean danger, boolean longRunning, boolean serve,
      boolean disabled, boolean agentOnly, boolean needsBoard, String options, String group, String groupLabel,
      List<ArgSpec> args) {}

  /** 分组（visibleGroups 副本恒为非 agentOnly 分组）。 */
  public record Group(String id, String label, boolean agentOnly, List<CommandSpec> commands) {}

  /** 白名单校验结果（ok=false 时 error 说明拒绝原因）。 */
  public record ValidationResult(boolean ok, String error, CommandSpec spec, List<String> tokens) {

    static ValidationResult fail(String error) {
      return new ValidationResult(false, error, null, List.of());
    }
  }

  private final List<Group> groups;

  /** 默认构造：装载 classpath 资源清单。 */
  public CliRegistry() {
    this(defaultRoot());
  }

  /** 自定义清单文件（测试 / 注入）。 */
  public CliRegistry(Path file) {
    this(JsonUtil.readTree(file));
  }

  private CliRegistry(JsonNode root) {
    List<Group> parsed = new ArrayList<>();
    if (root != null && root.path("groups").isArray()) {
      for (JsonNode g : root.path("groups")) {
        Group group = parseGroup(g);
        if (group != null) {
          parsed.add(group);
        }
      }
    }
    this.groups = List.copyOf(parsed);
  }

  private static Group parseGroup(JsonNode g) {
    if (!g.path("id").isTextual() || !g.path("label").isTextual()) {
      return null;
    }
    boolean groupAgentOnly = g.path("agentOnly").asBoolean(false);
    List<CommandSpec> commands = new ArrayList<>();
    for (JsonNode c : g.path("commands")) {
      CommandSpec spec = parseCommand(c, g.path("id").asText(), g.path("label").asText(), groupAgentOnly);
      if (spec != null) {
        commands.add(spec);
      }
    }
    return new Group(g.path("id").asText(), g.path("label").asText(), groupAgentOnly, List.copyOf(commands));
  }

  private static CommandSpec parseCommand(JsonNode c, String groupId, String groupLabel, boolean groupAgentOnly) {
    if (!c.path("name").isTextual()) {
      return null;
    }
    List<ArgSpec> args = new ArrayList<>();
    for (JsonNode a : c.path("args")) {
      if (!a.path("label").isTextual()) {
        continue;
      }
      args.add(new ArgSpec(a.path("label").asText(), a.path("required").asBoolean(false),
          a.path("placeholder").isTextual() ? a.path("placeholder").asText() : null,
          a.path("flag").isTextual() ? a.path("flag").asText() : null));
    }
    boolean agentOnly = c.path("agentOnly").asBoolean(false) | groupAgentOnly;
    return new CommandSpec(c.path("name").asText(), c.path("desc").asText(),
        c.path("danger").asBoolean(false), c.path("long").asBoolean(false), c.path("serve").asBoolean(false),
        c.path("disabled").asBoolean(false), agentOnly, c.path("needsBoard").asBoolean(true),
        c.path("options").isTextual() ? c.path("options").asText() : null,
        groupId, groupLabel, List.copyOf(args));
  }

  private static JsonNode defaultRoot() {
    try (InputStream in = CliRegistry.class.getResourceAsStream(RESOURCE)) {
      return JsonUtil.MAPPER.readTree(Objects.requireNonNull(in));
    } catch (IOException e) {
      return null;
    }
  }

  /** 全量命令（扁平；含 agentOnly，供同步与查找口径）。 */
  public List<CommandSpec> allCommands() {
    List<CommandSpec> out = new ArrayList<>();
    for (Group g : groups) {
      out.addAll(g.commands());
    }
    return out;
  }

  /** 按完整命令名精确查找（不接受前缀 / 别名）。 */
  public CommandSpec findCommand(String name) {
    String n = name == null ? "" : name.trim();
    for (CommandSpec c : allCommands()) {
      if (c.name().equals(n)) {
        return c;
      }
    }
    return null;
  }

  /** 看板可见清单（过滤 agentOnly 分组 / 命令，副本不改本体；整组隐藏的分组不出现）。 */
  public List<Group> visibleGroups() {
    List<Group> out = new ArrayList<>();
    for (Group g : groups) {
      if (g.agentOnly()) {
        continue;
      }
      List<CommandSpec> kept = new ArrayList<>();
      for (CommandSpec c : g.commands()) {
        if (!c.agentOnly()) {
          kept.add(c);
        }
      }
      out.add(new Group(g.id(), g.label(), false, List.copyOf(kept)));
    }
    return out;
  }

  /**
   * 白名单校验（下发唯一放行口径，对齐 cli-registry.validateRunRequest）：
   * 精确命中注册表、agentOnly / disabled 拒绝、args 逐项字符串、不得携带 --dir、
   * 必填位置参数计数、必填带值旗标存在性（--flag 值 或 --flag=值）。
   */
  public ValidationResult validateRunRequest(String command, List<String> args) {
    String n = command == null ? "" : command.trim();
    if (n.isEmpty()) {
      return ValidationResult.fail("command 必须是非空命令名字符串");
    }
    CommandSpec spec = findCommand(n);
    if (spec == null) {
      return ValidationResult.fail("未注册命令：" + n + "（白名单仅接受命令清单内命令）");
    }
    if (spec.agentOnly()) {
      return ValidationResult.fail("命令 " + spec.name()
          + " 属 AI Agent 会话工作流命令（RUN-ID / 批次 ID / 会话标识只存在于 Agent 会话），不提供界面下发");
    }
    if (spec.disabled()) {
      return ValidationResult.fail("命令 " + spec.name() + " 不提供界面下发（本机终端操作），请在终端执行");
    }
    if (args == null) {
      return ValidationResult.fail("args 必须是字符串数组（参数逐个传递给子进程，不经 shell 拼接）");
    }
    for (String a : args) {
      if (a == null) {
        return ValidationResult.fail("args 中每一项都必须是字符串");
      }
      if (a.equals("--dir") || a.startsWith("--dir=")) {
        return ValidationResult.fail("不允许在参数中携带 --dir：项目根由服务端统一注入");
      }
    }
    List<ArgSpec> requiredPos = new ArrayList<>();
    for (ArgSpec a : spec.args()) {
      if (a.flag() == null) {
        if (a.required()) {
          requiredPos.add(a);
        }
      }
    }
    if (args.size() < requiredPos.size()) {
      List<String> labels = new ArrayList<>();
      for (ArgSpec a : requiredPos) {
        labels.add(a.label());
      }
      return ValidationResult.fail("缺少必填位置参数：" + String.join("、", labels));
    }
    for (ArgSpec a : spec.args()) {
      if (a.flag() == null) {
        continue;
      }
      if (!a.required()) {
        continue;
      }
      int index = args.indexOf(a.flag());
      boolean eqForm = false;
      for (String x : args) {
        if (x.startsWith(a.flag() + "=")) {
          eqForm = true;
          break;
        }
      }
      boolean missing = (index == -1 & !eqForm) | (index != -1 & !eqForm & index == args.size() - 1);
      if (missing) {
        return ValidationResult.fail("缺少必填选项 " + a.flag() + "（" + a.label() + "）");
      }
    }
    List<String> tokens = new ArrayList<>();
    for (String token : spec.name().split(" ")) {
      tokens.add(token);
    }
    return new ValidationResult(true, null, spec, List.copyOf(tokens));
  }

  /** 表单参数值（缺失 / null 归一为空串并去首尾空白；键为参数 label）。 */
  public static String argValue(Map<String, String> vals, ArgSpec a) {
    return Objects.requireNonNullElse(vals.get(a.label()), "").trim();
  }

  /** 实际下发参数：位置参数与带值旗标按表单值装配 + 附加参数逐 token 透传（不经 shell 拼接）。 */
  public static List<String> buildArgs(CommandSpec spec, Map<String, String> vals, String extra) {
    List<String> out = new ArrayList<>();
    for (ArgSpec a : spec.args()) {
      String v = argValue(vals, a);
      if (v.isEmpty()) {
        continue;
      }
      if (a.flag() != null) {
        out.add(a.flag());
      }
      out.add(v);
    }
    for (String token : String.valueOf(extra).split("\\s+")) {
      if (!token.isEmpty()) {
        out.add(token);
      }
    }
    return out;
  }

  /** 命令预览（与实际下发同构：占位必填、附加 token、注入的 --dir）。 */
  public static String previewText(CommandSpec spec, Map<String, String> vals, String extra, String projectDir) {
    List<String> parts = new ArrayList<>();
    parts.add("atb");
    parts.add(spec.name());
    for (ArgSpec a : spec.args()) {
      String v = argValue(vals, a);
      if (a.flag() != null) {
        parts.add(a.flag() + " " + (v.isEmpty() ? "<" + a.label() + ">" : v));
      } else {
        parts.add(v.isEmpty() ? "<" + a.label() + ">" : v);
      }
    }
    for (String token : String.valueOf(extra).split("\\s+")) {
      if (!token.isEmpty()) {
        parts.add(token);
      }
    }
    if (projectDir != null && !projectDir.isEmpty()) {
      parts.add("--dir");
      parts.add(projectDir);
    }
    return "$ " + String.join(" ", parts);
  }

  /** 缺失的必填参数 label 清单（表单就近提示与执行禁用同一口径）。 */
  public static List<String> missingRequired(CommandSpec spec, Map<String, String> vals) {
    List<String> out = new ArrayList<>();
    for (ArgSpec a : spec.args()) {
      if (a.required() && argValue(vals, a).isEmpty()) {
        out.add(a.label());
      }
    }
    return out;
  }

  /** 分组清单（只读）。 */
  public List<Group> groups() {
    return groups;
  }
}
