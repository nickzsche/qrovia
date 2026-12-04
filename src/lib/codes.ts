import crypto from "node:crypto";

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"; // no ambiguous chars (l, o, 0, 1)

export function newCode(len = 7): string {
  if (!Number.isInteger(len) || len < 4 || len > 32) {
    throw new RangeError("QR code length must be an integer between 4 and 32");
  }
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

export function isValidCode(code: string): boolean {
  return code.length >= 4 && code.length <= 32 &&
    Array.from(code).every((character) => ALPHABET.includes(character));
}
