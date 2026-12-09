const UUID_BYTES = 16;
const VERSION_BYTE = 6;
const VARIANT_BYTE = 8;
const UUID_GROUPS = [8, 4, 4, 4, 12];

const hex = (byte: number) => byte.toString(16).padStart(2, '0');

const randomUuid = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(UUID_BYTES));
  bytes[VERSION_BYTE] = (bytes[VERSION_BYTE] & 0x0f) | 0x40;
  bytes[VARIANT_BYTE] = (bytes[VARIANT_BYTE] & 0x3f) | 0x80;
  const digits = Array.from(bytes, hex).join('');
  let offset = 0;
  return UUID_GROUPS.map((length) => {
    const group = digits.slice(offset, offset + length);
    offset += length;
    return group;
  }).join('-');
};

export const newIdempotencyKey = (): string =>
  typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : randomUuid();
