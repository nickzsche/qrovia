import QRCode from "qrcode";

export type QrStyle = {
  fgColor: string;
  bgColor: string;
  size: number; // px
  margin: number; // modules
  ecc: "L" | "M" | "Q" | "H";
};

export const DEFAULT_QR_STYLE: QrStyle = {
  fgColor: "#08070d",
  bgColor: "#ffffff",
  size: 512,
  margin: 2,
  ecc: "M",
};

function clampHex(hex: unknown, fallback: string): string {
  return typeof hex === "string" && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : fallback;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim())) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.floor(n))) : fallback;
}

export function sanitizeStyle(raw: Partial<QrStyle> | undefined): QrStyle {
  const s = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return {
    fgColor: clampHex(s.fgColor ?? "", DEFAULT_QR_STYLE.fgColor),
    bgColor: clampHex(s.bgColor ?? "", DEFAULT_QR_STYLE.bgColor),
    size: clampInt(s.size, DEFAULT_QR_STYLE.size, 128, 2048),
    margin: clampInt(s.margin, DEFAULT_QR_STYLE.margin, 0, 10),
    ecc: (["L", "M", "Q", "H"] as const).includes(s.ecc as never)
      ? (s.ecc as QrStyle["ecc"])
      : DEFAULT_QR_STYLE.ecc,
  };
}

/** QR as SVG markup string. */
export async function qrSvg(text: string, style: QrStyle): Promise<string> {
  return QRCode.toString(text, {
    type: "svg",
    errorCorrectionLevel: style.ecc,
    margin: style.margin,
    width: style.size,
    color: { dark: style.fgColor, light: style.bgColor },
  });
}

/** QR as PNG data URL. */
export async function qrPngDataUrl(text: string, style: QrStyle): Promise<string> {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: style.ecc,
    margin: style.margin,
    width: style.size,
    color: { dark: style.fgColor, light: style.bgColor },
  });
}
