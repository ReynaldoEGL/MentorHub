export class HttpError extends Error {
  // `code` es un identificador estable que el frontend puede usar para reaccionar
  // (por ejemplo, ofrecer "forzar") sin depender del texto del mensaje.
  constructor(status, message, code = undefined) {
    super(message);
    this.status = status;
    if (code) this.code = code;
  }
}
