import { NextResponse } from "next/server";
import { sanitizeStyle, qrSvg } from "@/lib/qr";
import { isSafeTargetUrl } from "@/lib/urls";

export const runtime = "nodejs";

const MAX_TEXT = 1200;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null) as {
      text?: unknown;
      fgColor?: string;
      bgColor?: string;
      size?: number;
      margin?: number;
      ecc?: string;
    } | null;
    if (!body || typeof body !== "object" || Array.isArray(body) || typeof body.text !== "string") {
      return NextResponse.json({ error: "Provide valid QR preview data" }, { status: 400 });
    }
    const text = body.text.trim();
    if (!text) {
      return NextResponse.json({ error: "Enter a destination URL first" }, { status: 400 });
    }
    if (text.length > MAX_TEXT) {
      return NextResponse.json({ error: "QR preview text is too long" }, { status: 400 });
    }
    if (!isSafeTargetUrl(text) && !/^wifi:/i.test(text) && !/^BEGIN:VCARD/i.test(text)) {
      return NextResponse.json(
        { error: "Use a full URL like https://example.com" },
        { status: 400 },
      );
    }
    const style = sanitizeStyle({
      fgColor: body.fgColor,
      bgColor: body.bgColor,
      size: body.size,
      margin: body.margin,
      ecc: body.ecc as never,
    });
    // Preview always renders at a crisp fixed size regardless of download size.
    const svg = await qrSvg(text, { ...style, size: 512 });
    return NextResponse.json({ svg });
  } catch {
    return NextResponse.json({ error: "Could not generate QR" }, { status: 500 });
  }
}
