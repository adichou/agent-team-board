package board.core;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * 条目文档正文搜索（REQ-20260906-015 docs 部分的桌面移植，口径对齐 server.mjs searchDocs）：
 * 跳过每篇首行 H1（单号与标题的冗余元信息）、大小写不敏感包含、每篇文档只取首个匹配行、
 * 摘要 trim 超 160 字符截断加「…」、上限 50 条命中超限置 truncated；条目目录损坏 / 文档
 * 不可读逐项跳过不抛（搜索不被单条坏数据阻断）。
 */
public final class DocSearch {

  /** 每篇命中上限（对齐浏览器 SEARCH_MAX_HITS）。 */
  public static final int MAX_HITS = 50;
  /** 命中摘要截断长度（对齐浏览器 SEARCH_DOC_SNIPPET）。 */
  public static final int SNIPPET = 160;

  /** 单条命中：条目编号 / 文档名 / 1 基行号 / 摘要。 */
  public record DocHit(String id, String name, int line, String text) {}

  /** 搜索结果：命中清单 + 是否超限截断。 */
  public record SearchResult(List<DocHit> hits, boolean truncated) {}

  private DocSearch() {}

  /** 全量条目文档搜索：ids 为看板条目编号清单（跳过无法解析的条目）。 */
  public static SearchResult search(Path boardRoot, List<String> ids, String q) {
    String needle = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
    List<DocHit> hits = new ArrayList<>();
    if (needle.isEmpty() || ids == null || boardRoot == null) {
      return new SearchResult(hits, false);
    }
    boolean truncated = false;
    for (String id : ids) {
      if (truncated) {
        break;
      }
      Path dir;
      try {
        dir = ItemRepo.resolve(boardRoot, id).dir();
      } catch (RuntimeException e) {
        continue; // 条目目录损坏 / 已删除：跳过
      }
      for (String name : Docs.orderedDocs(dir)) {
        if (truncated) {
          break;
        }
        String content;
        try {
          content = JsonUtil.readString(dir.resolve(name));
        } catch (RuntimeException e) {
          continue; // 不可读文档：跳过
        }
        if (content == null) {
          continue;
        }
        String[] lines = content.split("\n", -1);
        for (int i = 0; i < lines.length; i++) {
          if (lines[i].startsWith("# ")) {
            continue; // H1 = 标题冗余，不算内容命中
          }
          if (!lines[i].toLowerCase(Locale.ROOT).contains(needle)) {
            continue;
          }
          if (hits.size() >= MAX_HITS) {
            truncated = true;
            break;
          }
          hits.add(new DocHit(id, name, i + 1, snippet(lines[i])));
          break; // 每篇文档只取首个匹配行
        }
      }
    }
    return new SearchResult(hits, truncated);
  }

  /** 摘要：trim；超长截断加省略号。 */
  private static String snippet(String line) {
    String trimmed = line.trim();
    if (trimmed.length() > SNIPPET) {
      return trimmed.substring(0, SNIPPET) + "…";
    }
    return trimmed;
  }
}
