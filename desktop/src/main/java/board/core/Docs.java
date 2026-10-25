package board.core;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/** 条目文档读取与描述节操作（orderedDocs / readDoc / 描述节整节替换 / 标题同步，对齐 core.mjs）。 */
public final class Docs {

  public static final List<String> DOC_ORDER = List.of("README.md", "design.md", "test-cases.md", "test-report.md");
  public static final Set<String> TRACE_DOC_NAMES = Set.of("confirmations.md", "decisions.md");
  private static final Pattern MD_NAME = Pattern.compile("^[\\w.-]+\\.md$");
  private static final Pattern H2 = Pattern.compile("^##\\s");

  private Docs() {}

  /** 类型 → 描述节标题（需求「## 描述」/ Bug「## 现象」）。 */
  public static String headingOf(ItemType type) {
    if (type == ItemType.REQUIREMENT) {
      return "## 描述";
    }
    if (type == ItemType.BUG) {
      return "## 现象";
    }
    throw new AtbException("类型 " + type + " 没有描述节口径");
  }

  /** 条目目录内 .md 文档清单（四件套顺序在前，附加排序；留痕文档不进页签）。 */
  public static List<String> orderedDocs(Path itemDir) {
    Set<String> present;
    try (Stream<Path> stream = Files.list(itemDir)) {
      present = stream.filter(Files::isRegularFile)
          .map(p -> p.getFileName().toString())
          .filter(n -> n.endsWith(".md") && !TRACE_DOC_NAMES.contains(n))
          .collect(java.util.stream.Collectors.toSet());
    } catch (IOException e) {
      return List.of();
    }
    List<String> out = new ArrayList<>();
    for (String name : DOC_ORDER) {
      if (present.contains(name)) {
        out.add(name);
      }
    }
    present.stream().filter(n -> !DOC_ORDER.contains(n)).sorted(Comparator.naturalOrder()).forEach(out::add);
    return out;
  }

  /** 读取条目目录下 .md 文档（白名单 + 防穿越 + 缺失拒绝）。 */
  public static String readDoc(Path itemDir, String name) {
    if (!MD_NAME.matcher(name).matches()) {
      throw new AtbException("只能读取条目目录下的 .md 文档");
    }
    Path dir = itemDir.toAbsolutePath().normalize();
    Path file = dir.resolve(name).normalize();
    if (!Files.exists(file)) {
      throw new AtbException("文档不存在：" + name);
    }
    String text = JsonUtil.readString(file);
    if (text == null) {
      throw new AtbException("文档不存在：" + name);
    }
    return text;
  }

  /** 读描述节原文（去首尾空行）；缺节 / 缺 README 返回 null。 */
  public static String readDescriptionSection(Path itemDir, ItemType type) {
    String heading = headingOf(type);
    String text = JsonUtil.readString(itemDir.resolve("README.md"));
    if (text == null) {
      return null;
    }
    List<String> lines = java.util.Arrays.asList(text.split("\n", -1));
    int start = -1;
    for (int i = 0; i < lines.size(); i++) {
      if (lines.get(i).trim().equals(heading)) {
        start = i;
        break;
      }
    }
    if (start == -1) {
      return null;
    }
    int end = lines.size();
    for (int i = start + 1; i < lines.size(); i++) {
      if (H2.matcher(lines.get(i)).find()) {
        end = i;
        break;
      }
    }
    return String.join("\n", lines.subList(start + 1, end)).replaceAll("^\\n+", "").replaceAll("\\n+$", "");
  }

  /** 整节替换描述节（保留节标题与后续章节；空 → 「（待补充）」；缺节拒绝写入）。 */
  public static void writeDescriptionSection(Path itemDir, ItemType type, String desc) {
    String heading = headingOf(type);
    Path file = itemDir.resolve("README.md");
    String text = JsonUtil.readString(file);
    if (text == null) {
      throw new AtbException("README.md 缺少「" + heading + "」节，无法写回描述（不做模糊写入）");
    }
    String[] arr = text.split("\n", -1);
    List<String> lines = java.util.Arrays.asList(arr);
    int start = -1;
    for (int i = 0; i < lines.size(); i++) {
      if (lines.get(i).trim().equals(heading)) {
        start = i;
        break;
      }
    }
    if (start == -1) {
      throw new AtbException("README.md 缺少「" + heading + "」节，无法写回描述（不做模糊写入）");
    }
    int end = lines.size();
    for (int i = start + 1; i < lines.size(); i++) {
      if (H2.matcher(lines.get(i)).find()) {
        end = i;
        break;
      }
    }
    String body = desc == null ? "" : desc.trim();
    if (body.isEmpty()) {
      body = "（待补充）";
    }
    List<String> next = new ArrayList<>(lines.subList(0, start + 1));
    next.add("");
    next.add(body);
    next.add("");
    next.addAll(lines.subList(end, lines.size()));
    try {
      Files.writeString(file, String.join("\n", next));
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
  }

  /** 文档首行标题同步（`# … ID 旧标题` → 新标题；首行不含 ID 或已被改写则跳过）。 */
  public static void syncDocTitles(Path itemDir, String id, String oldTitle, String newTitle) {
    for (String name : orderedDocs(itemDir)) {
      Path file = itemDir.resolve(name);
      String text = JsonUtil.readString(file);
      if (text == null) {
        continue;
      }
      String[] arr = text.split("\n", -1);
      String head = arr[0];
      int idx = head.indexOf(id);
      if (!head.startsWith("# ") || idx < 0) {
        continue;
      }
      if (!head.substring(idx + id.length()).stripLeading().equals(oldTitle)) {
        continue;
      }
      arr[0] = head.substring(0, idx + id.length()) + " " + newTitle;
      try {
        Files.writeString(file, String.join("\n", arr));
      } catch (IOException e) {
        throw new java.io.UncheckedIOException(e);
      }
    }
  }
}
