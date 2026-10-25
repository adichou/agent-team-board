package board.core;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** 决策留痕文档渲染（runtime/holds/decisions/<ID>.md，对齐 hold-states.mjs renderDecisionsDoc 口径）。 */
final class DecisionsDoc {

  private DecisionsDoc() {}

  static boolean render(Path boardRoot, String itemId, String title) {
    List<HoldStore.HoldRecord> rounds = roundsOf(boardRoot, itemId);
    if (rounds.isEmpty()) {
      return false;
    }
    List<String> parts = new ArrayList<>();
    parts.add("# 人工决策记录 — " + itemId + " " + (title == null ? "" : title));
    parts.add("");
    parts.add("> 由 atb hold 机制维护（REQ-20260911-007）：worker 声明待人工决策 → 人工补决策 → 复工 / 闭环全程留痕"
        + "（BUG-20260918-003 起属应用数据，落 runtime 不进 git）。请勿手改。");
    parts.add("");
    for (int i = 0; i < rounds.size(); i++) {
      if (i == 1) {
        parts.add("## 历史轮次");
        parts.add("");
      }
      parts.add(section(rounds.get(i), i == 0));
      parts.add("");
    }
    try {
      Path file = boardRoot.resolve("runtime/holds/decisions").resolve(itemId + ".md");
      Files.createDirectories(file.getParent());
      Files.writeString(file, String.join("\n", parts).replaceAll("\\n+$", "\n"));
      return true;
    } catch (IOException e) {
      return false; // 文档写失败不阻断账本操作（账本是事实源）
    }
  }

  private static List<HoldStore.HoldRecord> roundsOf(Path boardRoot, String itemId) {
    List<HoldStore.HoldRecord> out = new ArrayList<>();
    com.fasterxml.jackson.databind.JsonNode node = JsonUtil.readTree(boardRoot.resolve("runtime/holds/holds.json"));
    if (node == null) {
      return out;
    }
    append(out, node.path("items").get(itemId));
    com.fasterxml.jackson.databind.JsonNode archived = node.path("archived").get(itemId);
    if (archived != null && archived.isArray()) {
      archived.forEach(arch -> append(out, arch));
    }
    return out;
  }

  private static void append(List<HoldStore.HoldRecord> out, com.fasterxml.jackson.databind.JsonNode node) {
    if (node == null || node.isNull() || !node.isObject()) {
      return;
    }
    try {
      out.add(JsonUtil.MAPPER.treeToValue(node, HoldStore.HoldRecord.class));
    } catch (com.fasterxml.jackson.core.JsonProcessingException ignored) {
      // 单条损坏跳过，不阻断渲染
    }
  }

  private static final Map<String, String> STATE_LABELS = Map.of(
      "holding", "待人工决策",
      "resumed", "已复工",
      "cancelled", "已作废",
      "closed-done", "随完成闭环");

  private static String section(HoldStore.HoldRecord rec, boolean current) {
    List<String> lines = new ArrayList<>();
    String state = rec.state == null ? "" : rec.state;
    String label = STATE_LABELS.getOrDefault(state, state);
    lines.add("## 第 " + (rec.round == null ? "1" : rec.round) + " 轮" + (current ? "（当前）" : "") + " · " + label);
    lines.add("");
    lines.add("- 声明：" + (rec.declaredAt == null ? "?" : rec.declaredAt) + "（" + (rec.declaredBy == null ? "?" : rec.declaredBy) + ")"
        + (rec.runId != null ? " · 运行 " + rec.runId : ""));
    if (rec.reason != null) {
      lines.add("- 原因：" + rec.reason);
    }
    int unanswered = HoldStore.unansweredCount(rec);
    int total = rec.questions.size();
    lines.add("- 问题 " + total + " 项：已答 " + (total - unanswered) + " · 未答 " + unanswered);
    lines.add("");
    lines.add("| # | 问题 | 状态 | 人工答复 | 补充说明 | 作答 |");
    lines.add("| -- | ---- | ---- | -------- | -------- | ---- |");
    for (HoldStore.HoldQuestion q : rec.questions) {
      boolean answered = q.answer != null && !q.answer.trim().isEmpty();
      lines.add("| " + q.id + " | " + cell(q.text) + " | " + (answered ? "已答" : "未答") + " | "
          + cell(q.answer) + " | " + cell(q.note) + " | " + cell(q.answeredBy) + " |");
    }
    lines.add("");
    if (!rec.events.isEmpty()) {
      lines.add("事件留痕：");
      for (HoldStore.HoldEvent e : rec.events) {
        lines.add("- " + (e.at == null ? "" : e.at.substring(0, Math.min(19, e.at.length()))).replace("T", " ")
            + " " + e.kind + (e.by != null && !e.by.isEmpty() ? "（" + e.by + "）" : "")
            + (e.note != null && !e.note.isEmpty() ? "：" + e.note : ""));
      }
      lines.add("");
    }
    return String.join("\n", lines);
  }

  private static String cell(String value) {
    return value == null ? "" : value.replace("|", "\\|");
  }
}
