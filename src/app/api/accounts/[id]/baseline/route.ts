import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { fetchUsersWithPagination } from "@/lib/pagination";
import { addMinutes } from "date-fns";
import { RapidUser } from "@/lib/rapidapiClient";

const BASELINE_LIMIT = 5000;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const account = await prisma.trackedAccount.findUnique({
      where: { id },
    });

    if (!account) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    // Create a poll run record
    const pollRun = await prisma.pollRun.create({
      data: {
        accountId: id,
        startedAt: new Date(),
      },
    });

    const now = new Date();
    let followersResult: Awaited<ReturnType<typeof fetchUsersWithPagination>>;
    let followingResult: Awaited<ReturnType<typeof fetchUsersWithPagination>>;
    let error: string | null = null;

    try {
      // Fetch followers
      followersResult = await fetchUsersWithPagination(
        "followers",
        account.username,
        BASELINE_LIMIT as 50 | 100 | 250, // Type assertion for now
        false // Don't apply strict chronological for baseline
      );

      // Fetch following
      followingResult = await fetchUsersWithPagination(
        "following",
        account.username,
        BASELINE_LIMIT as 50 | 100 | 250,
        false
      );

      // Upsert edges
      await upsertEdges(id, "followers", followersResult.users, now);
      await upsertEdges(id, "following", followingResult.users, now);
    } catch (err) {
      error = err instanceof Error ? err.message : "Unknown error";
      console.error("Baseline fetch error:", err);

      // Update account with error
      await prisma.trackedAccount.update({
        where: { id },
        data: { lastError: error },
      });

      // Update poll run with error
      await prisma.pollRun.update({
        where: { id: pollRun.id },
        data: {
          finishedAt: new Date(),
          error,
        },
      });

      return NextResponse.json({ error }, { status: 500 });
    }

    // Update account
    await prisma.trackedAccount.update({
      where: { id },
      data: {
        lastCheckedAt: now,
        nextDueAt: addMinutes(now, account.intervalMinutes),
        lastError: null,
        followersCursor: followersResult.lastToken,
        followingCursor: followingResult.lastToken,
      },
    });

    // Update poll run
    await prisma.pollRun.update({
      where: { id: pollRun.id },
      data: {
        finishedAt: new Date(),
        followersFetched: followersResult.fetchedCount,
        followingFetched: followingResult.fetchedCount,
        pagesFollowers: followersResult.pagesFetched,
        pagesFollowing: followingResult.pagesFetched,
      },
    });

    return NextResponse.json({
      success: true,
      followers: followersResult.fetchedCount,
      following: followingResult.fetchedCount,
    });
  } catch (error) {
    console.error("Baseline error:", error);
    return NextResponse.json(
      { error: "Failed to run baseline fetch" },
      { status: 500 }
    );
  }
}

async function upsertEdges(
  accountId: string,
  kind: "followers" | "following",
  users: RapidUser[],
  now: Date
) {
  for (const user of users) {
    await prisma.relationshipEdge.upsert({
      where: {
        accountId_kind_otherId: {
          accountId,
          kind,
          otherId: user.userId,
        },
      },
      create: {
        accountId,
        kind,
        otherId: user.userId,
        otherHandle: user.handle,
        otherName: user.name,
        otherBio: user.bio,
        otherAvatarUrl: user.avatarUrl,
        otherFollowersCount: user.followersCount,
        otherFollowingCount: user.followingCount,
        profileUrl: user.profileUrl,
        firstSeenAt: now,
        lastSeenAt: now,
        isActive: true,
      },
      update: {
        otherHandle: user.handle,
        otherName: user.name,
        otherBio: user.bio,
        otherAvatarUrl: user.avatarUrl,
        otherFollowersCount: user.followersCount,
        otherFollowingCount: user.followingCount,
        profileUrl: user.profileUrl,
        lastSeenAt: now,
        isActive: true,
      },
    });
  }
}
