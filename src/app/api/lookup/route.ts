import { NextRequest, NextResponse } from "next/server";
import { validateUsername } from "@/lib/rapidapiClient";
import { fetchUsersWithPagination, LimitOption } from "@/lib/pagination";

// Simple in-memory rate limiter
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const RATE_LIMIT_MAX = 10; // 10 requests per minute per IP

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = rateLimitMap.get(ip);

  if (!record || record.resetAt < now) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW });
    return true;
  }

  if (record.count >= RATE_LIMIT_MAX) {
    return false;
  }

  record.count++;
  return true;
}

// Clean up old rate limit entries periodically
setInterval(() => {
  const now = Date.now();
  Array.from(rateLimitMap.entries()).forEach(([ip, record]) => {
    if (record.resetAt < now) {
      rateLimitMap.delete(ip);
    }
  });
}, 60000);

export async function POST(request: NextRequest) {
  // Get client IP for rate limiting
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  if (!checkRateLimit(ip)) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Please try again in a minute." },
      { status: 429 }
    );
  }

  try {
    const body = await request.json();
    const { username, kind, limit, strictChronological } = body;

    // Validate username
    const validation = validateUsername(username || "");
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    // Validate kind
    if (kind !== "followers" && kind !== "following") {
      return NextResponse.json(
        { error: "Invalid kind. Must be 'followers' or 'following'" },
        { status: 400 }
      );
    }

    // Validate limit
    const validLimits = ["50", "100", "250", "all"];
    if (!validLimits.includes(limit)) {
      return NextResponse.json(
        { error: "Invalid limit. Must be 50, 100, 250, or 'all'" },
        { status: 400 }
      );
    }

    const numericLimit: LimitOption =
      limit === "all" ? "all" : (parseInt(limit, 10) as 50 | 100 | 250);

    // Fetch users
    const result = await fetchUsersWithPagination(
      kind,
      validation.normalized!,
      numericLimit,
      strictChronological !== false
    );

    if (result.error) {
      return NextResponse.json(
        {
          error: result.error,
          users: result.users,
          fetchedCount: result.fetchedCount,
          pagesFetched: result.pagesFetched,
          endedBecause: result.endedBecause,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      users: result.users,
      fetchedCount: result.fetchedCount,
      pagesFetched: result.pagesFetched,
      endedBecause: result.endedBecause,
    });
  } catch (error) {
    console.error("Lookup error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
