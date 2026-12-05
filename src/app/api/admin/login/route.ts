import { NextRequest, NextResponse } from "next/server";
import { login, COOKIE, cookieOpts } from "@/lib/auth";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const password = String(body?.password ?? "");
  const res = await login(password);
  if (!res.ok || !res.token) {
    return NextResponse.json({ ok: false, error: res.error }, { status: 401 });
  }
  const jar = await cookies();
  jar.set(COOKIE, res.token, cookieOpts());
  return NextResponse.json({ ok: true });
}
