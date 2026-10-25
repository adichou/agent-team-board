package board.core;

/** 业务异常（对齐 Node 端 AtbError：携带面向用户的中文说明）。 */
public class AtbException extends RuntimeException {
  public AtbException(String message) {
    super(message);
  }
}
