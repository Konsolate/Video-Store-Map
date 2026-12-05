import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

// Body: { locked: boolean }
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);
  if (!isAdmin) return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const next = body?.locked === true;

  const updated = await db.store.update({
    where: { id },
    data: {
      locked: next,
      lockedBy: next ? "admin" : "",
      lockedAt: next ? new Date() : null,
    },
  });
  return NextResponse.json({ ok: true, locked: updated.locked });
}
