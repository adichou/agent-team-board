package board.core;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;

/** JSON 工具：容错读（缺失/损坏 → null）与原子写（tmp + rename，对齐 Node writeJsonAtomic）。 */
public final class JsonUtil {

  public static final ObjectMapper MAPPER = new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT);

  private JsonUtil() {}

  /** 读 JSON 树；缺失或损坏返回 null。 */
  public static JsonNode readTree(Path file) {
    String text = readString(file);
    if (text == null) {
      return null;
    }
    try {
      return MAPPER.readTree(text);
    } catch (IOException e) {
      return null;
    }
  }

  /** 读文本；缺失返回 null。 */
  public static String readString(Path file) {
    try {
      return Files.readString(file, StandardCharsets.UTF_8);
    } catch (IOException e) {
      return null;
    }
  }

  /** 原子写 JSON（tmp 后 rename，两字节序 UTF-8，结尾换行与 Node 对齐）。 */
  public static void writeAtomic(Path file, Object obj) {
    try {
      String body;
      if (obj instanceof String s) {
        body = s;
      } else {
        body = MAPPER.writeValueAsString(obj);
      }
      Path tmp = file.resolveSibling(file.getFileName() + "." + ProcessHandle.current().pid() + "." + System.currentTimeMillis() + ".tmp");
      Files.createDirectories(file.getParent());
      Files.writeString(tmp, body.endsWith("\n") ? body : body + "\n", StandardCharsets.UTF_8);
      Files.move(tmp, file, StandardCopyOption.REPLACE_EXISTING);
    } catch (IOException e) {
      throw new UncheckedIOException(e);
    }
  }
}
