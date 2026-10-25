package board.core;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

/** 条目截图附件规则（≤9 张 / 图片白名单 / 单张 ≤8MB / 防穿越 / 同名加序号，对齐 core.mjs）。 */
public final class AttachmentRules {

  public static final int MAX_COUNT = 9;
  public static final long MAX_BYTES = 8L * 1024 * 1024;

  public static final Map<String, String> IMAGE_MIME = Map.ofEntries(
      Map.entry(".png", "image/png"),
      Map.entry(".jpg", "image/jpeg"),
      Map.entry(".jpeg", "image/jpeg"),
      Map.entry(".gif", "image/gif"),
      Map.entry(".webp", "image/webp"),
      Map.entry(".svg", "image/svg+xml"),
      Map.entry(".ico", "image/x-icon"),
      Map.entry(".bmp", "image/bmp"),
      Map.entry(".avif", "image/avif"));

  private AttachmentRules() {}

  /** 表单附件（name + Base64 数据或原始字节）。 */
  public record NewAttachment(String name, String dataBase64, byte[] data) {}

  /** 校验后的附件（安全名 + 字节）。 */
  public record Attachment(String name, byte[] data) {}

  /** 后缀 → MIME；未知返回 null。 */
  public static String mimeOf(String name) {
    return IMAGE_MIME.get(extOf(String.valueOf(name == null ? "" : name)));
  }

  private static String extOf(String name) {
    int dot = name.lastIndexOf('.');
    return dot < 0 ? "" : name.substring(dot).toLowerCase(java.util.Locale.ROOT);
  }

  /** 安全文件名：非空、无路径形态、无控制/非法字符、白名单图片后缀。 */
  public static String requireSafeName(String name) {
    String base = name == null ? "" : name.trim();
    String fileNameOnly;
    try {
      fileNameOnly = Path.of(base).getFileName().toString();
    } catch (java.nio.file.InvalidPathException e) {
      throw new AtbException("非法附件文件名：" + name);
    }
    // POSIX 下 "/" 已被 fileNameOnly 相等性拒绝；"\" 是合法字符需显式拒绝
    if (base.isEmpty() || base.startsWith(".") || !base.equals(fileNameOnly) || base.contains("\\")) {
      throw new AtbException("非法附件文件名：" + name);
    }
    for (char ch : base.toCharArray()) {
      if (ch < 0x20 || ch == ':' || ch == '*' || ch == '?' || ch == '"' || ch == '<' || ch == '>' || ch == '|') {
        throw new AtbException("非法附件文件名：" + name);
      }
    }
    if (!IMAGE_MIME.containsKey(extOf(base))) {
      throw new AtbException("附件仅支持图片（" + String.join(" ", IMAGE_MIME.keySet()) + "）：" + name);
    }
    return base;
  }

  /** 全量校验表单附件数组（张数 / 名 / 数据 / 大小），任一非法整单抛错。null 返回空表。 */
  public static List<Attachment> parse(List<NewAttachment> list) {
    if (list == null) {
      return List.of();
    }
    if (list.size() > MAX_COUNT) {
      throw new AtbException("截图最多 " + MAX_COUNT + " 张（收到 " + list.size() + " 张）");
    }
    List<Attachment> out = new ArrayList<>();
    for (NewAttachment att : list) {
      if (att == null) {
        throw new AtbException("附件格式非法（需要 { name, dataBase64 }）");
      }
      String name = requireSafeName(att.name());
      byte[] data;
      if (att.dataBase64() != null) {
        data = Base64.getDecoder().decode(att.dataBase64());
      } else if (att.data() != null) {
        data = att.data();
      } else {
        throw new AtbException("附件 " + att.name() + " 缺少数据（dataBase64）");
      }
      if (data.length > MAX_BYTES) {
        throw new AtbException(String.format("附件 %.1fMB 超过 8MB 上限", data.length / 1024.0 / 1024.0));
      }
      out.add(new Attachment(name, data));
    }
    return out;
  }

  /** attachments/ 目录内同名自动加序号（-2、-3…）不覆盖既有文件。 */
  public static Path uniqueTarget(Path attDir, String base) {
    Path target = attDir.resolve(base);
    if (!Files.exists(target)) {
      return target;
    }
    String ext = extOf(base);
    String stem = base.substring(0, base.length() - ext.length());
    int i = 2;
    while (Files.exists(attDir.resolve(stem + "-" + i + ext))) {
      i++;
    }
    return attDir.resolve(stem + "-" + i + ext);
  }

  /** README 引用行（URL 编码文件名）。 */
  public static String referenceLine(String fileName) {
    return "![" + "截图](attachments/" + URLEncoder.encode(fileName, StandardCharsets.UTF_8).replace("+", "%20") + ")";
  }

  /** 描述正文 + 引用行组合（与 core.mjs descBody 同口径）。 */
  public static String composeDescription(String description, List<String> savedFiles) {
    if (savedFiles.isEmpty()) {
      return description;
    }
    List<String> lines = new ArrayList<>();
    for (String file : savedFiles) {
      lines.add(referenceLine(file));
    }
    String refs = String.join("\n", lines);
    String desc = description == null ? "" : description.trim();
    return desc.isEmpty() ? refs : desc + "\n\n" + refs;
  }

  /** 预览读取：白名单（safeName 已拒穿越形态）+ 缺失 + 超 8MB 拒绝。 */
  public static byte[] readForPreview(Path itemDir, String name) {
    String base = requireSafeName(name);
    Path file = itemDir.resolve("attachments").resolve(base).normalize();
    if (!Files.exists(file)) {
      throw new AtbException("附件不存在：" + name);
    }
    try {
      if (Files.size(file) > MAX_BYTES) {
        throw new AtbException("图片超过 8MB 上限，不在线展示");
      }
      return Files.readAllBytes(file);
    } catch (IOException e) {
      throw new AtbException("附件读取失败：" + name);
    }
  }
}
