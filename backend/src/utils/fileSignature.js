// Verificación del contenido real de los archivos subidos.
// El tipo MIME y la extensión los envía el cliente y pueden falsificarse; aquí se
// comprueba la "firma" (primeros bytes) del archivo.

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff]);
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export const ALLOWED_TYPES = Object.freeze({
  pdf: { mime: 'application/pdf', extensions: ['.pdf'] },
  jpeg: { mime: 'image/jpeg', extensions: ['.jpg', '.jpeg'] },
  png: { mime: 'image/png', extensions: ['.png'] },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', extensions: ['.docx'] },
});

// Devuelve 'pdf' | 'png' | 'jpeg' | 'docx' o null si el contenido no coincide con ninguno.
export function detectFileType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;
  // El PDF admite hasta 1024 bytes de basura antes de la cabecera.
  if (buffer.subarray(0, 1024).includes('%PDF-')) return 'pdf';
  if (buffer.subarray(0, PNG.length).equals(PNG)) return 'png';
  if (buffer.subarray(0, JPEG.length).equals(JPEG)) return 'jpeg';
  // Un .docx es un ZIP que contiene word/document.xml (distingue de .xlsx, .pptx o un .zip cualquiera).
  if (buffer.subarray(0, ZIP.length).equals(ZIP) && buffer.includes('word/document.xml')) return 'docx';
  return null;
}

// ¿El contenido corresponde al tipo MIME y a la extensión declarados?
export function matchesDeclaredType(buffer, mimeType, extension) {
  const detected = detectFileType(buffer);
  if (!detected) return false;
  const expected = ALLOWED_TYPES[detected];
  return expected.mime === String(mimeType) && expected.extensions.includes(String(extension).toLowerCase());
}
