/**
 * Tiện ích xử lý tiền tệ chính xác theo số nguyên đơn vị nhỏ nhất (Stellar dùng 7 chữ số thập phân).
 * Tuyệt đối không dùng phép tính số thực (float) để tránh sai số làm tròn tài chính.
 */

export const STELLAR_DECIMALS = 7;
export const I128_MAX = (1n << 127n) - 1n;

/** Chuyển chuỗi số nguyên dương sang BigInt và kiểm tra giới hạn i128 của Soroban. */
export function parseSmallestUnit(raw: string): bigint {
  if (!/^[0-9]+$/.test(raw)) {
    throw new Error(`Invalid integer amount string: ${raw}`);
  }
  const value = BigInt(raw);
  if (value <= 0n || value > I128_MAX) {
    throw new Error(`Amount out of positive i128 bounds: ${raw}`);
  }
  return value;
}

/** Chuyển số tiền thập phân hiển thị (ví dụ "100.50") sang đơn vị nhỏ nhất (ví dụ "1005000000"). */
export function decimalToSmallestUnit(
  displayAmount: string,
  decimals: number = STELLAR_DECIMALS
): string {
  const trimmed = displayAmount.trim();
  const match = /^([0-9]+)(?:\.([0-9]+))?$/.exec(trimmed);
  if (!match) {
    throw new Error(`Invalid decimal amount: ${displayAmount}`);
  }
  const whole = match[1] ?? '0';
  const fraction = match[2] ?? '';
  if (fraction.length > decimals) {
    throw new Error(`Too many decimal places (max ${decimals}): ${displayAmount}`);
  }
  const paddedFraction = fraction.padEnd(decimals, '0');
  const combined = BigInt(`${whole}${paddedFraction}`);
  if (combined <= 0n || combined > I128_MAX) {
    throw new Error(`Converted amount out of bounds: ${displayAmount}`);
  }
  return combined.toString();
}

/** Định dạng chuỗi đơn vị nhỏ nhất thành chuỗi hiển thị dễ đọc cho người dùng. */
export function formatSmallestUnit(
  rawAmount: string | bigint,
  decimals: number = STELLAR_DECIMALS
): string {
  const value = typeof rawAmount === 'bigint' ? rawAmount : BigInt(rawAmount);
  if (value < 0n) {
    throw new Error('Negative amounts are not supported');
  }
  const factor = 10n ** BigInt(decimals);
  const whole = value / factor;
  const fraction = (value % factor).toString().padStart(decimals, '0').replace(/0+$/, '');
  return fraction.length > 0 ? `${whole.toString()}.${fraction}` : whole.toString();
}
