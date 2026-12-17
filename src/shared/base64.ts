/** How many bytes to convert at once, as too many arguments overflow the stack. */
const CHUNK_SIZE = 0x8000;

/**
 * Encodes binary data as base64.
 *
 * @param {Uint8Array} bytes The data to encode.
 *
 * @returns {string} The encoded data.
 */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunks: Array<string> = [];

  for (let offset = 0; offset < bytes.length; offset += CHUNK_SIZE)
    chunks.push(
      String.fromCharCode(...bytes.subarray(offset, offset + CHUNK_SIZE)),
    );

  return btoa(chunks.join(''));
}

/**
 * Decodes base64 into binary data.
 *
 * @param {string} base64 The data to decode.
 *
 * @returns {Uint8Array<ArrayBuffer>} The decoded data.
 */
export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}
