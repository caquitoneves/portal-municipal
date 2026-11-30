const fallback = "#154639";

export function readableBrand(value?: string): string {
  if (!value || !/^#[0-9a-f]{6}$/i.test(value)) return fallback;
  const linear = [1, 3, 5].map((index) => {
    const channel = Number.parseInt(value.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722;
  return 1.05 / (luminance + 0.05) >= 4.5 ? value : fallback;
}
