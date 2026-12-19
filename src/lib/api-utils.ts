import { NextResponse } from "next/server";
import { requireUser, UserProfile } from "./auth";

export async function withAuth(
  handler: (user: UserProfile) => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    const user = await requireUser();
    return await handler(user);
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    console.error("API Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export function uid(): string {
  return crypto.randomUUID();
}
