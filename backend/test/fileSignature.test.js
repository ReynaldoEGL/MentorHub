import test from 'node:test';
import assert from 'node:assert/strict';
import { detectFileType, matchesDeclaredType } from '../src/utils/fileSignature.js';

const pdf = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(16)]);
const docx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(20), Buffer.from('word/document.xml')]);
const xlsx = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(20), Buffer.from('xl/workbook.xml')]);

test('detecta PDF, PNG, JPEG y DOCX por su contenido', () => {
  assert.equal(detectFileType(pdf), 'pdf');
  assert.equal(detectFileType(png), 'png');
  assert.equal(detectFileType(jpg), 'jpeg');
  assert.equal(detectFileType(docx), 'docx');
});

test('rechaza texto, ejecutables, otros ZIP y buffers vacíos', () => {
  assert.equal(detectFileType(Buffer.from('hola, esto no es un pdf')), null);
  assert.equal(detectFileType(Buffer.from('MZ\x90\x00 programa')), null);
  assert.equal(detectFileType(xlsx), null);
  assert.equal(detectFileType(Buffer.alloc(0)), null);
  assert.equal(detectFileType('texto'), null);
});

test('el contenido debe coincidir con el MIME y la extensión declarados', () => {
  assert.equal(matchesDeclaredType(pdf, 'application/pdf', '.pdf'), true);
  assert.equal(matchesDeclaredType(jpg, 'image/jpeg', '.JPG'), true);
  assert.equal(matchesDeclaredType(jpg, 'image/jpeg', '.jpeg'), true);
  assert.equal(matchesDeclaredType(png, 'image/png', '.png'), true);
  // PNG real disfrazado de PDF, y PDF con extensión de imagen:
  assert.equal(matchesDeclaredType(png, 'application/pdf', '.pdf'), false);
  assert.equal(matchesDeclaredType(pdf, 'application/pdf', '.png'), false);
  assert.equal(matchesDeclaredType(pdf, 'image/png', '.pdf'), false);
});
