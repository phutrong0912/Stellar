import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { fail } from './sampleRouteSupport.js';

export const documentLimit = 5 * 1024 * 1024;
export const documentTypes = ['application/pdf', 'image/jpeg', 'image/png'];

export function checkDocumentFile(body: unknown, type: string): Buffer {
  if (!Buffer.isBuffer(body) || !body.length || !documentTypes.includes(type)) {
    return fail(415, 'Chọn một tệp PDF, PNG hoặc JPEG.');
  }
  const headers: Record<string, Buffer> = {
    'application/pdf': Buffer.from('%PDF-'),
    'image/jpeg': Buffer.from('ffd8ff', 'hex'),
    'image/png': Buffer.from('89504e470d0a1a0a', 'hex'),
  };
  const header = headers[type];
  if (!header || !body.subarray(0, header.length).equals(header)) fail(415, 'Nội dung tệp không khớp với định dạng đã chọn.');
  return body;
}

export function encryptDocument(body: Buffer, key: Buffer): Buffer<ArrayBuffer> {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(body), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

export function decryptDocument(data: Uint8Array, key: Buffer): Buffer {
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
}
