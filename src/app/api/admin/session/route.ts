import { NextResponse } from "next/server";
import { verifyToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

export async function GET() {
  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);
  return NextResponse.json({ isAdmin });
}
