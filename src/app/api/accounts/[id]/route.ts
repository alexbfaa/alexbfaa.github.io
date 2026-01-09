import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const account = await prisma.trackedAccount.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            edges: {
              where: { isActive: true },
            },
          },
        },
        pollRuns: {
          orderBy: { startedAt: "desc" },
          take: 10,
        },
      },
    });

    if (!account) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    // Get counts for followers and following
    const [followersCount, followingCount] = await Promise.all([
      prisma.relationshipEdge.count({
        where: { accountId: id, kind: "followers", isActive: true },
      }),
      prisma.relationshipEdge.count({
        where: { accountId: id, kind: "following", isActive: true },
      }),
    ]);

    return NextResponse.json({
      account,
      stats: {
        followers: followersCount,
        following: followingCount,
      },
    });
  } catch (error) {
    console.error("Error fetching account:", error);
    return NextResponse.json(
      { error: "Failed to fetch account" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    await prisma.trackedAccount.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting account:", error);
    return NextResponse.json(
      { error: "Failed to delete account" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { intervalMinutes } = body;

    // Validate interval
    const validIntervals = [5, 10, 30, 60, 360, 1440];
    if (intervalMinutes && !validIntervals.includes(intervalMinutes)) {
      return NextResponse.json(
        { error: "Invalid interval" },
        { status: 400 }
      );
    }

    const account = await prisma.trackedAccount.update({
      where: { id },
      data: { intervalMinutes },
    });

    return NextResponse.json({ account });
  } catch (error) {
    console.error("Error updating account:", error);
    return NextResponse.json(
      { error: "Failed to update account" },
      { status: 500 }
    );
  }
}
