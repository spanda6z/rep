const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const INDEX = new Map([...ALPHABET].map((c, i) => [c, i]));

export function isSolanaAddress(value: string): boolean {
  if (!value || value.length < 32 || value.length > 44) return false;

  // Decode Base58 into a little-endian byte array.
  let bytes = [0];
  for (const char of value) {
    const digit = INDEX.get(char);
    if (digit === undefined) return false;

    let carry = digit;
    for (let i = 0; i < bytes.length; i++) {
      carry += (bytes[i] ?? 0) * 58;
      bytes[i] = carry & 0xff;
      carry = Math.floor(carry / 256);
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry = Math.floor(carry / 256);
    }
  }

  let leadingZeroes = 0;
  while (leadingZeroes < value.length && value[leadingZeroes] === "1") {
    leadingZeroes++;
  }

  // The initial [0] is only a working placeholder when the decoded
  // numeric value is zero; it is not a significant decoded byte.
  const significantBytes = bytes.length === 1 && bytes[0] === 0 ? 0 : bytes.length;
  return significantBytes + leadingZeroes === 32;
}
