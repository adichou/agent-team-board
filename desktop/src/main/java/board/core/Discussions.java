package board.core;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.regex.Pattern;

/**
 * 需求文档讨论（runtime/discussions/DISC-YYYYMMDD-NNN，对齐 req-disc-store.mjs：
 * 创建/清单/详情/提示词/发布成果读取/归档/应用草稿）。
 */
public final class Discussions {

  private static final Pattern DISC_ID = Pattern.compile("^DISC-\\d{8}-\\d{3}$");

  /** 轮次。 */
  @JsonIgnoreProperties(ignoreUnknown = true)
  public static final class Round {
    public int no;
    public String startedAt;
    public String finishPromptAt;
    public String publishedAt;
    public String archivedAt;
    public Applied applied;
  }

  /** 应用结果（round.applied）。 */
  @JsonIgnoreProperties(ignoreUnknown = true)
  public static final class Applied {
    public String at;
    public String by;
    public String sourceDiscussion;
    public int round;
    public int beforeVersion;
    public int afterVersion;
  }

  /** 讨论元数据（discussion.json）。 */
  @JsonIgnoreProperties(ignoreUnknown = true)
  public static final class DiscussionMeta {
    /** 编号访问器（与 record 风格对齐）。 */
    public String id() {
      return id;
    }
    public int version = 1;
    public String id;
    public String reqId;
    public int readmeVersion = 1;
    public String createdAt;
    public String updatedAt;
    public List<Round> rounds = new ArrayList<>();
    public List<HistoryEvent> history = new ArrayList<>();
  }

  /** 历史事件。 */
  @JsonIgnoreProperties(ignoreUnknown = true)
  public static final class HistoryEvent {
    public String at;
    public String by;
    public String note;
  }

  /** 成果读取（waiting / error / published）。 */
  public record Outcome(int round, String state, String reason, String minutes, JsonNode draft, String publishedAt) {}

  /** 应用草稿结果。 */
  public record AppliedResult(String at, String by, int beforeVersion, int afterVersion, List<String> items,
      boolean alreadyApplied) {}

  private final Clock clock;

  public Discussions(Clock clock) {
    this.clock = clock;
  }

  private String nowIso() {
    return java.time.Instant.now(clock).toString();
  }

  private static Path discussionsDir(Path boardRoot) {
    return boardRoot.resolve("runtime/discussions");
  }

  private static Path discussionDir(Path boardRoot, String id) {
    if (!DISC_ID.matcher(String.valueOf(id)).matches()) {
      throw new AtbException("非法讨论编号：" + id + "（形如 DISC-YYYYMMDD-NNN）");
    }
    return discussionsDir(boardRoot).resolve(id);
  }

  private static void ensureDiscussions(Path boardRoot) {
    try {
      Files.createDirectories(discussionsDir(boardRoot));
      Path settings = discussionsDir(boardRoot).resolve("settings.json");
      if (JsonUtil.readTree(settings) == null) {
        JsonUtil.writeAtomic(settings, java.util.Map.of("version", 1, "date", "", "counters", java.util.Map.of("disc", 0)));
      }
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
  }

  private DiscussionMeta readMeta(Path boardRoot, String id) {
    JsonNode node = JsonUtil.readTree(discussionDir(boardRoot, id).resolve("discussion.json"));
    if (node == null) {
      throw new AtbException("讨论不存在：" + id);
    }
    try {
      return JsonUtil.MAPPER.treeToValue(node, DiscussionMeta.class);
    } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
      throw new AtbException("讨论数据损坏：" + id);
    }
  }

  private void writeMeta(Path boardRoot, DiscussionMeta meta) {
    meta.updatedAt = nowIso();
    JsonUtil.writeAtomic(discussionDir(boardRoot, meta.id).resolve("discussion.json"), meta);
  }

  private void pushHistory(DiscussionMeta meta, String by, String note) {
    HistoryEvent event = new HistoryEvent();
    event.at = nowIso();
    event.by = by;
    event.note = note;
    meta.history.add(event);
  }

  private static Round latestRound(DiscussionMeta meta) {
    return meta.rounds.get(meta.rounds.size() - 1);
  }

  // ---------- 创建 / 查询 ----------

  /** 创建讨论（绑定需求）。 */
  public DiscussionMeta create(Path boardRoot, String reqId) {
    ensureDiscussions(boardRoot);
    String req = String.valueOf(reqId).trim();
    ItemRepo.ResolvedItem resolved = ItemRepo.resolve(boardRoot, req);
    if (resolved.type() != ItemType.REQUIREMENT) {
      throw new AtbException("仅支持关联需求（REQ-… 编号）：" + req);
    }
    String id = nextDiscId(boardRoot);
    Path dir = discussionDir(boardRoot, id);
    try {
      Files.createDirectories(dir.resolve("rounds/1"));
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    String now = nowIso();
    DiscussionMeta meta = new DiscussionMeta();
    meta.id = id;
    meta.reqId = req;
    Round round = new Round();
    round.no = 1;
    round.startedAt = now;
    meta.rounds.add(round);
    meta.createdAt = now;
    pushHistory(meta, "board", "创建讨论并绑定需求");
    writeMeta(boardRoot, meta);
    return meta;
  }

  private String nextDiscId(Path boardRoot) {
    Path lockPath = discussionsDir(boardRoot).resolve(".locks/disc.lock");
    Locks.acquire(lockPath, java.time.Duration.ofSeconds(30), java.util.Map.of("pid", ProcessHandle.current().pid()));
    try {
      Path settingsPath = discussionsDir(boardRoot).resolve("settings.json");
      JsonNode settings = JsonUtil.readTree(settingsPath);
      String today = Ids.localDateStamp(java.time.LocalDate.now(clock));
      String date = settings.path("date").asText("");
      int count = settings.path("counters").path("disc").asInt(0);
      if (!today.equals(date)) {
        date = today;
        count = 0;
      }
      count++;
      JsonUtil.writeAtomic(settingsPath, java.util.Map.of("version", 1, "date", date, "counters", java.util.Map.of("disc", count)));
      return "DISC-" + date + "-" + Ids.pad(count, 3);
    } finally {
      Locks.release(lockPath);
    }
  }

  /** 清单（createdAt 升序，同值按编号）。 */
  public List<DiscussionMeta> list(Path boardRoot) {
    ensureDiscussions(boardRoot);
    List<DiscussionMeta> out = new ArrayList<>();
    List<String> names;
    try (var stream = Files.list(discussionsDir(boardRoot))) {
      names = stream.map(p -> p.getFileName().toString()).filter(n -> DISC_ID.matcher(n).matches()).sorted().toList();
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    for (String name : names) {
      JsonNode meta = JsonUtil.readTree(discussionsDir(boardRoot).resolve(name).resolve("discussion.json"));
      if (meta != null && name.equals(meta.path("id").asText())) {
        try {
          out.add(JsonUtil.MAPPER.treeToValue(meta, DiscussionMeta.class));
        } catch (com.fasterxml.jackson.core.JsonProcessingException ignored) {
          // 单条损坏跳过
        }
      }
    }
    out.sort(Comparator.comparing((DiscussionMeta m) -> m.createdAt == null ? "" : m.createdAt).thenComparing(m -> m.id));
    return out;
  }

  /** 按需求过滤的清单。 */
  public List<DiscussionMeta> listFor(Path boardRoot, String reqId) {
    return list(boardRoot).stream().filter(m -> m.reqId.equals(reqId)).toList();
  }

  /** 详情读取。 */
  public DiscussionMeta get(Path boardRoot, String id) {
    return readMeta(boardRoot, id);
  }

  // ---------- 提示词 ----------

  private String reqTitleOf(Path boardRoot, DiscussionMeta meta) {
    try {
      return ItemRepo.resolveStatus(boardRoot, meta.reqId).read().title;
    } catch (AtbException e) {
      return "需求已删除";
    }
  }

  /** 启动提示词。 */
  public String startPrompt(Path boardRoot, String id) {
    DiscussionMeta meta = readMeta(boardRoot, id);
    Round round = latestRound(meta);
    List<String> docEntries = new ArrayList<>();
    try {
      Path reqDir = ItemRepo.resolve(boardRoot, meta.reqId).dir();
      for (String name : List.of("README.md", "design.md", "test-cases.md")) {
        docEntries.add("- " + reqDir.resolve(name));
      }
    } catch (AtbException e) {
      docEntries.add("- （需求已删除，文档不可读）");
    }
    Path rd = roundDir(boardRoot, id, round.no);
    List<String> lines = new ArrayList<>(List.of(
        "你是本项目的需求文档讨论参与者。请在当前会话与我持续讨论需求 " + meta.reqId + "（" + reqTitleOf(boardRoot, meta)
            + "），讨论编号 " + meta.id + "（第 " + round.no + " 轮）。",
        "项目根：" + BoardPaths.projectRootOf(boardRoot),
        "",
        "文档读取入口（只读，存在即可直接读取）："));
    lines.addAll(docEntries);
    lines.addAll(List.of(
        "",
        "讨论约定：",
        "- 区分「明确共识」「Agent 建议（待确认）」「未决问题」，不要混在一起；",
        "- 讨论期间不修改上述文档、不改项目代码、不改变看板需求状态；结论涉改代码请建议另建需求。",
        "",
        "落盘约定（只在收到收尾提示词后使用，本轮产物目录）：",
        "- 纪要：" + rd.resolve("minutes.md"),
        "- 说明修改草稿：" + rd.resolve("readme-draft.json"),
        "- 发布标记（最后写）：" + rd.resolve("PUBLISH.json"),
        "三件都完整写完才算发布；看板检测到发布标记后才会读取展示，半成品不会被读取。"));
    return String.join("\n", lines) + "\n";
  }

  /** 收尾提示词。 */
  public String finishPrompt(Path boardRoot, String id) {
    DiscussionMeta meta = readMeta(boardRoot, id);
    Round round = latestRound(meta);
    Path rd = roundDir(boardRoot, id, round.no);
    return String.join("\n", List.of(
        "请收尾需求 " + meta.reqId + " 的文档讨论（讨论编号 " + meta.id + "，第 " + round.no + " 轮），在当前会话内按顺序完成：",
        "",
        "1. 完整落盘纪要到 " + rd.resolve("minutes.md") + "，Markdown 六节：明确共识 / Agent 建议（待确认）/ 未决问题 / 原文引用（注明文档与源行）/ 建议修改 / 后续行动。",
        "2. 完整落盘说明修改草稿到 " + rd.resolve("readme-draft.json") + "，JSON 结构：",
        "{",
        "  \"discussionId\": \"" + meta.id + "\", \"reqId\": \"" + meta.reqId + "\", \"round\": " + round.no + ",",
        "  \"baseline\": \"<你起草时该需求 README.md 内容的 SHA-256（64 位十六进制，可用 shasum -a 256 算得）>\",",
        "  \"changes\": [ { \"id\": \"c1\", \"title\": \"小标题\", \"before\": \"README 中要被替换的原文（须在文中唯一）\", \"after\": \"替换后的新文本\", \"basis\": \"明确共识第 X 项\" } ]",
        "}",
        "只有「明确共识」支撑的修改才进入 changes；Agent 建议与未决问题不得纳入；无明确修改时 changes 为空数组。",
        "3. 最后写发布标记 " + rd.resolve("PUBLISH.json") + "：{ \"discussionId\": \"" + meta.id + "\", \"reqId\": \"" + meta.reqId
            + "\", \"round\": " + round.no + ", \"publishedAt\": \"<ISO 时间>\" }。",
        "",
        "看板只认发布标记与成套文件；不要直接修改 README.md、不要覆盖已归档纪要、不要改变需求状态。")) + "\n";
  }

  private static Path roundDir(Path boardRoot, String id, int no) {
    return discussionDir(boardRoot, id).resolve("rounds").resolve(String.valueOf(no));
  }

  /** 生成收尾提示词留痕（finishPromptAt 幂等）。 */
  public DiscussionMeta requestFinish(Path boardRoot, String id, String by) {
    DiscussionMeta meta = readMeta(boardRoot, id);
    Round round = latestRound(meta);
    if (round.finishPromptAt == null) {
      round.finishPromptAt = nowIso();
    }
    pushHistory(meta, by, "第 " + round.no + " 轮生成收尾提示词");
    writeMeta(boardRoot, meta);
    return meta;
  }

  /** 继续讨论（开新轮）。 */
  public DiscussionMeta continueDiscussion(Path boardRoot, String id, String by) {
    DiscussionMeta meta = readMeta(boardRoot, id);
    int no = meta.rounds.size() + 1;
    try {
      Files.createDirectories(roundDir(boardRoot, id, no));
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    Round round = new Round();
    round.no = no;
    round.startedAt = nowIso();
    meta.rounds.add(round);
    pushHistory(meta, by, "继续讨论：开第 " + no + " 轮");
    writeMeta(boardRoot, meta);
    return meta;
  }

  // ---------- 成果读取（发布协议） ----------

  /** 读最新轮成果。 */
  public Outcome readOutcome(Path boardRoot, String id) {
    return readOutcome(boardRoot, id, null);
  }

  /** 读某轮成果（默认最新轮；published 首见回写 publishedAt）。 */
  public Outcome readOutcome(Path boardRoot, String id, Integer roundNo) {
    DiscussionMeta meta = readMeta(boardRoot, id);
    int no = roundNo == null ? latestRound(meta).no : roundNo;
    Round round = null;
    for (Round r : meta.rounds) {
      if (r.no == no) {
        round = r;
        break;
      }
    }
    if (round == null) {
      throw new AtbException("不存在第 " + no + " 轮");
    }
    Path rd = roundDir(boardRoot, id, no);
    JsonNode marker = JsonUtil.readTree(rd.resolve("PUBLISH.json"));
    if (marker == null) {
      return new Outcome(no, "waiting", null, null, null, null);
    }
    if (!id.equals(marker.path("discussionId").asText()) || !meta.reqId.equals(marker.path("reqId").asText())
        || marker.path("round").asInt(-1) != no) {
      return new Outcome(no, "error", "发布标记与当前讨论不匹配（项目/讨论/轮次），已拒绝读取为当前成果", null, null, null);
    }
    String minutes = JsonUtil.readString(rd.resolve("minutes.md"));
    if (minutes == null) {
      return new Outcome(no, "error", "已发布但缺少纪要（" + rd.resolve("minutes.md") + "）", null, null, null);
    }
    JsonNode draft = JsonUtil.readTree(rd.resolve("readme-draft.json"));
    if (draft == null) {
      return new Outcome(no, "error", "已发布但缺少说明修改草稿或草稿 JSON 非法（" + rd.resolve("readme-draft.json") + "）",
          null, null, null);
    }
    String invalid = validateDraft(draft, meta, no);
    if (invalid != null) {
      return new Outcome(no, "error", invalid, null, null, null);
    }
    if (round.publishedAt == null) {
      round.publishedAt = nowIso();
      pushHistory(meta, "board", "第 " + no + " 轮成果已发布并读取");
      writeMeta(boardRoot, meta);
    }
    return new Outcome(no, "published", null, minutes, draft, round.publishedAt);
  }

  private static String validateDraft(JsonNode draft, DiscussionMeta meta, int no) {
    if (!draft.isObject()) {
      return "草稿不是合法 JSON 对象";
    }
    if (!meta.id.equals(draft.path("discussionId").asText()) || !meta.reqId.equals(draft.path("reqId").asText())
        || draft.path("round").asInt(-1) != no) {
      return "草稿绑定不符（discussionId/reqId/round 与当前讨论不匹配），已拒绝读取为当前成果";
    }
    if (!draft.path("changes").isArray()) {
      return "草稿缺少 changes 数组";
    }
    java.util.Set<String> seen = new java.util.HashSet<>();
    for (JsonNode change : draft.path("changes")) {
      if (!change.isObject()) {
        return "changes 含非法条目";
      }
      String changeId = change.path("id").asText("").trim();
      String before = change.path("before").asText("");
      String after = change.path("after").asText("");
      if (changeId.isEmpty() || before.isEmpty() || after.isEmpty()) {
        return "changes 条目缺少 id/before/after 字段（id=" + change.path("id").asText("空") + "）";
      }
      if (!seen.add(changeId)) {
        return "changes 存在重复 id：" + changeId;
      }
    }
    if (draft.path("changes").size() > 0
        && !Pattern.compile("^[0-9a-f]{64}$", Pattern.CASE_INSENSITIVE).matcher(draft.path("baseline").asText("")).matches()) {
      return "草稿缺少合法 baseline（README 的 SHA-256，64 位十六进制）";
    }
    return null;
  }

  // ---------- 归档与应用 ----------

  /** 归档（只记标记，不写 README；须已发布）。 */
  public DiscussionMeta archiveRound(Path boardRoot, String id, String by, Integer roundNo) {
    DiscussionMeta meta = readMeta(boardRoot, id);
    Round target = null;
    if (roundNo == null) {
      target = latestRound(meta);
    } else {
      for (Round r : meta.rounds) {
        if (r.no == roundNo) {
          target = r;
          break;
        }
      }
    }
    if (target == null) {
      throw new AtbException("不存在第 " + roundNo + " 轮");
    }
    if (target.publishedAt == null) {
      throw new AtbException("第 " + target.no + " 轮尚未发布纪要，暂不能归档");
    }
    if (target.archivedAt == null) {
      target.archivedAt = nowIso();
      pushHistory(meta, by, "归档第 " + target.no + " 轮纪要（不改说明）");
      writeMeta(boardRoot, meta);
    }
    return meta;
  }

  /** 应用草稿（写入 README；旧版 readme-versions/vN.md 保留；幂等；无部分成功）。 */
  public AppliedResult applyDraft(Path boardRoot, String id, List<String> selected, String by) {
    DiscussionMeta meta = readMeta(boardRoot, id);
    Round round = latestRound(meta);
    Outcome outcome = readOutcome(boardRoot, id, null);
    if (!"published".equals(outcome.state())) {
      throw new AtbException("第 " + round.no + " 轮尚未发布成套成果（"
          + ("waiting".equals(outcome.state()) ? "等待纪要与草稿" : outcome.reason()) + "），不能应用");
    }
    if (round.applied != null) {
      return new AppliedResult(round.applied.at, round.applied.by, round.applied.beforeVersion,
          round.applied.afterVersion, List.of(), true);
    }
    if (selected == null || selected.isEmpty()) {
      throw new AtbException("未选择修改：请至少勾选一项后再应用");
    }
    ArrayNode changes = (ArrayNode) outcome.draft().path("changes");
    if (changes.size() == 0) {
      throw new AtbException("本次无说明修改（草稿 changes 为空），无需应用");
    }
    List<JsonNode> picks = new ArrayList<>();
    for (String sid : selected) {
      JsonNode found = null;
      for (JsonNode change : changes) {
        if (sid.equals(change.path("id").asText())) {
          found = change;
          break;
        }
      }
      if (found == null) {
        throw new AtbException("草稿中不存在修改项：" + sid + "（请在勾选范围内应用）");
      }
      picks.add(found);
    }
    Path reqDir = ItemRepo.resolve(boardRoot, meta.reqId).dir();
    Path readme = reqDir.resolve("README.md");
    String content = JsonUtil.readString(readme);
    if (content == null) {
      throw new AtbException("需求 " + meta.reqId + " 缺少 README.md，无法应用说明修改");
    }
    String contentHash = sha256(content);
    if (!contentHash.equalsIgnoreCase(outcome.draft().path("baseline").asText(""))) {
      throw new AtbException("说明已变化：README 与草稿基线不一致，请在原会话重新生成草稿后再应用");
    }
    String next = content;
    List<String> itemIds = new ArrayList<>();
    for (JsonNode pick : picks) {
      String before = pick.path("before").asText();
      String after = pick.path("after").asText();
      int first = next.indexOf(before);
      if (first < 0) {
        throw new AtbException("修改项 " + pick.path("id").asText() + " 的原文未在 README 中找到（可能已被应用或说明已变化）");
      }
      if (next.indexOf(before, first + 1) >= 0) {
        throw new AtbException("修改项 " + pick.path("id").asText() + " 的原文在 README 中出现多次，无法定位唯一替换位置");
      }
      next = next.substring(0, first) + after + next.substring(first + before.length());
      itemIds.add(pick.path("id").asText());
    }
    int beforeVersion = meta.readmeVersion;
    try {
      Path verDir = discussionDir(boardRoot, id).resolve("readme-versions");
      Files.createDirectories(verDir);
      Files.writeString(verDir.resolve("v" + beforeVersion + ".md"), content);
      Files.writeString(readme, next);
    } catch (IOException e) {
      throw new java.io.UncheckedIOException(e);
    }
    Applied applied = new Applied();
    applied.at = nowIso();
    applied.by = by;
    applied.sourceDiscussion = id;
    applied.round = round.no;
    applied.beforeVersion = beforeVersion;
    applied.afterVersion = beforeVersion + 1;
    round.applied = applied;
    meta.readmeVersion = beforeVersion + 1;
    pushHistory(meta, by, "应用 " + picks.size() + " 项说明修改（v" + beforeVersion + " → v" + applied.afterVersion + "，已保留旧版）");
    writeMeta(boardRoot, meta);
    return new AppliedResult(applied.at, applied.by, beforeVersion, applied.afterVersion, itemIds, false);
  }

  private static String sha256(String content) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content.getBytes(StandardCharsets.UTF_8)));
    } catch (java.security.NoSuchAlgorithmException e) {
      throw new AtbException("SHA-256 不可用：" + e.getMessage());
    }
  }

  /** 全量视图（最新讨论 + 成果 + 两类提示词）。 */
  public record DiscussionFull(DiscussionMeta meta, Outcome outcome, String startPrompt, String finishPrompt) {}

  /** 最新讨论全量视图；无讨论返回 null。 */
  public DiscussionFull discussionFull(Path boardRoot, String reqId) {
    List<DiscussionMeta> list = listFor(boardRoot, reqId);
    if (list.isEmpty()) {
      return null;
    }
    DiscussionMeta meta = list.get(list.size() - 1);
    Outcome outcome;
    try {
      outcome = readOutcome(boardRoot, meta.id, null);
    } catch (AtbException e) {
      outcome = new Outcome(latestRound(meta).no, "error", "成果读取失败（讨论目录可能被移动或删除）", null, null, null);
    }
    return new DiscussionFull(meta, outcome, startPrompt(boardRoot, meta.id), finishPrompt(boardRoot, meta.id));
  }
}
