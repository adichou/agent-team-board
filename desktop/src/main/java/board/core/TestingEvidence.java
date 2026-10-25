package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

/** 结构化测试证据读取（条目目录 tests/*.json + coverage/summary.json，对齐 testing-evidence.mjs 只读口径）。 */
public final class TestingEvidence {

  /** 证据（status: ok / partial / empty / invalid；problems 问题清单）。 */
  public record Evidence(String status, List<String> problems, JsonNode manifest, JsonNode analysisRed,
      JsonNode developResults, JsonNode fullResults) {}

  /** 用例展示模型（rows 按 manifest.cases；totals 全量计数）。 */
  public record Totals(int total, int passed, int failed, int skipped, int todo, int cancelled, int unrun) {}

  /** 展示模型。 */
  public record Presentation(boolean empty, List<Row> rows, Totals totals, boolean analysisRed,
      boolean developVerified, List<String> problems) {}

  /** 单用例行。 */
  public record Row(String id, String file, String analysisStatus, String developStatus) {}

  /** 覆盖率证据（status: ok / empty / broken / stale / invalid）。 */
  public record CoverageEvidence(String status, List<String> problems, JsonNode summary, boolean htmlAvailable) {}

  private TestingEvidence() {}

  private static Path evidenceDir(Path boardRoot, String itemId) {
    if (!Ids.isValid(itemId)) {
      return null;
    }
    return boardRoot.resolve("data").resolve(Ids.typeOf(itemId).dirName()).resolve(itemId);
  }

  /** 读取条目测试证据（用例 / 红绿 / 全量；缺失与损坏如实标记）。 */
  public static Evidence load(Path boardRoot, String itemId) {
    Path dir = evidenceDir(boardRoot, itemId);
    if (dir == null) {
      return new Evidence("invalid", List.of("条目编号非法"), null, null, null, null);
    }
    List<Path> files = List.of(
        dir.resolve("tests/manifest.json"),
        dir.resolve("tests/analysis-red.json"),
        dir.resolve("tests/develop-results.json"),
        dir.resolve("tests/full-results.json"));
    List<String> problems = new ArrayList<>();
    List<String> missing = new ArrayList<>();
    JsonNode[] values = new JsonNode[4];
    int present = 0;
    for (int i = 0; i < files.size(); i++) {
      Path file = files.get(i);
      if (JsonUtil.readString(file) == null) {
        missing.add("证据文件缺失：tests/" + file.getFileName());
        continue;
      }
      present++;
      JsonNode parsed = JsonUtil.readTree(file);
      if (parsed == null || !parsed.isObject()) {
        problems.add("证据文件损坏：tests/" + file.getFileName());
      } else {
        values[i] = parsed;
      }
    }
    if (present == 0) {
      boolean anyDir = dir.resolve("tests").toFile().exists() || dir.resolve("coverage").toFile().exists();
      if (anyDir) {
        problems.add("证据目录存在但没有可读的测试证据文件");
        return new Evidence("partial", problems, null, null, null, null);
      }
      return new Evidence("empty", problems, null, null, null, null);
    }
    problems.addAll(missing);
    String status = problems.isEmpty() ? "ok" : "partial";
    return new Evidence(status, problems, values[0], values[1], values[2], values[3]);
  }

  /** 用例展示模型（对齐 testCasesPresentation 核心口径）。 */
  public static Presentation presentation(Evidence evidence) {
    if (evidence == null || evidence.manifest() == null) {
      boolean empty = evidence != null && "empty".equals(evidence.status());
      return new Presentation(empty, List.of(), null, false, false, List.of("尚无测试证据"));
    }
    JsonNode cases = evidence.manifest().path("cases");
    JsonNode redResults = evidence.analysisRed() == null ? null : evidence.analysisRed().path("results");
    JsonNode devResults = evidence.developResults() == null ? null : evidence.developResults().path("results");
    List<Row> rows = new ArrayList<>();
    cases.fieldNames().forEachRemaining(id -> rows.add(new Row(id,
        cases.path(id).asText(""),
        resultStatus(redResults, id),
        resultStatus(devResults, id))));
    rows.sort(java.util.Comparator.comparing(Row::id));
    Totals totals = null;
    JsonNode fr = evidence.fullResults() == null ? null : evidence.fullResults().path("totals");
    if (fr != null && fr.isObject()) {
      int total = fr.path("tests").asInt(fr.path("total").asInt(0));
      int pass = fr.path("pass").asInt(fr.path("passed").asInt(0));
      int fail = fr.path("fail").asInt(fr.path("failed").asInt(0));
      int skipped = fr.path("skipped").asInt(0);
      int todo = fr.path("todo").asInt(0);
      int cancelled = fr.path("cancelled").asInt(0);
      totals = new Totals(total, pass, fail, skipped, todo, cancelled,
          Math.max(total - pass - fail - skipped - todo - cancelled, 0));
    }
    boolean analysisRed = evidence.analysisRed() != null && "valid-red".equals(evidence.analysisRed().path("phase").asText());
    boolean developVerified = evidence.developResults() != null
        && developVerifiedTail(evidence.developResults(), devResults);
    return new Presentation(false, rows, totals, analysisRed, developVerified, evidence.problems());
  }

  private static String resultStatus(JsonNode results, String caseId) {
    if (results == null || !results.isArray()) {
      return "未执行";
    }
    for (JsonNode r : results) {
      if (caseId.equals(r.path("caseId").asText(null))) {
        String status = r.path("status").asText("unknown");
        return status.isEmpty() ? "unknown" : status;
      }
    }
    return "未执行";
  }

  /** 开发核验判定：verified 相 + 结果非空 + 全通过。 */
  private static boolean developVerifiedTail(JsonNode develop, JsonNode results) {
    if (!"verified".equals(develop.path("phase").asText())) {
      return false;
    }
    if (!results.isArray() || results.isEmpty()) {
      return false;
    }
    return allPass(results);
  }

  private static boolean allPass(JsonNode results) {
    for (JsonNode r : results) {
      if (!"pass".equals(r.path("status").asText())) {
        return false;
      }
    }
    return true;
  }

  /** 读取覆盖率证据（runId 非空且不符 → stale）。 */
  public static CoverageEvidence loadCoverage(Path boardRoot, String itemId, String runId) {
    Path dir = evidenceDir(boardRoot, itemId);
    if (dir == null) {
      return new CoverageEvidence("invalid", List.of("条目编号非法"), null, false);
    }
    Path summaryFile = dir.resolve("coverage/summary.json");
    JsonNode summary = JsonUtil.readTree(summaryFile);
    if (summary == null) {
      return JsonUtil.readString(summaryFile) == null
          ? new CoverageEvidence("empty", List.of(), null, false)
          : new CoverageEvidence("broken", List.of("coverage/summary.json 损坏"), null, false);
    }
    boolean htmlAvailable = dir.resolve("coverage/html/index.html").toFile().exists();
    if (runId != null && summary.path("runId").asText(null) != null
        && !runId.equals(summary.path("runId").asText())) {
      return new CoverageEvidence("stale", List.of("证据 runId（" + summary.path("runId").asText()
          + "）与请求（" + runId + "）不一致"), summary, htmlAvailable);
    }
    return new CoverageEvidence("ok", List.of(), summary, htmlAvailable);
  }
}
