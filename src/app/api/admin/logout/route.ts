import { NextResponse } from "next/server";
import { COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

export async function POST() {
  (await cookies()).delete(COOKIE);
  return NextResponse.json({ ok: true });
}
