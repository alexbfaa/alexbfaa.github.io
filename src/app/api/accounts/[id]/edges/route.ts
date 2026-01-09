import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const { searchParams } = new URL(request.url);

    const kind = searchParams.get("kind") || "followers";
    const activeOnly = searchParams.get("activeOnly") !== "false";
    const limitParam = searchParams.get("limit") || "50";
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    // Validate kind
    if (kind !== "followers" && kind !== "following") {
      return NextResponse.json(
        { error: "Invalid kind. Must be 'followers' or 'following'" },
        { status: 400 }
      );
    }

    // Parse limit
    let limit: number | undefined;
    if (limitParam !== "all") {
      limit = parseInt(limitParam, 10);
      if (![50, 100, 250].includes(limit)) {
        limit = 50;
      }
    }

    // Build where clause
    const where: {
      accountId: string;
      kind: string;
      isActive?: boolean;
    } = {
      accountId: id,
      kind,
    };

    if (activeOnly) {
      where.isActive = true;
    }

    // Get total count
    const total = await prisma.relationshipEdge.count({ where });

    // Get edges
    const edges = await prisma.relationshipEdge.findMany({
      where,
      orderBy: { firstSeenAt: "desc" },
      take: limit,
      skip: offset,
    });

    return NextResponse.json({
      edges,
      total,
      hasMore: limit ? offset + edges.length < total : false,
    });
  } catch (error) {
    console.error("Error fetching edges:", error);
    return NextResponse.json(
      { error: "Failed to fetch edges" },
      { status: 500 }
    );
  }
}
