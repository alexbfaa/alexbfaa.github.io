import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { fetchUsersWithPagination } from "@/lib/pagination";
import { addMinutes } from "date-fns";
import { RapidUser, FetchError } from "@/lib/rapidapiClient";

// Maximum concurrent account polls
const MAX_CONCURRENT_POLLS = 3;
// Rate limit backoff time in minutes
const RATE_LIMIT_BACKOFF = 15;
// Maximum users to fetch per poll (to conserve API calls)
const POLL_FETCH_LIMIT = 1000;

export async function GET(request: NextRequest) {
  // Verify cron secret for security (optional in dev)
  const authHeader = request.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();

    // Find accounts that are due for polling
    const dueAccounts = await prisma.trackedAccount.findMany({
      where: {
        nextDueAt: { lte: now },
      },
      orderBy: { nextDueAt: "asc" },
      take: MAX_CONCURRENT_POLLS,
    });

    if (dueAccounts.length === 0) {
      return NextResponse.json({
        message: "No accounts due for polling",
        polled: 0,
      });
    }

    const results = await Promise.allSettled(
      dueAccounts.map((account: { id: string; username: string; intervalMinutes: number }) =>
        pollAccount(account.id, account.username, account.intervalMinutes)
      )
    );

    const summary = results.map((result: PromiseSettledResult<void>, index: number) => ({
      username: dueAccounts[index].username,
      success: result.status === "fulfilled",
      error: result.status === "rejected" ? (result as PromiseRejectedResult).reason?.message : undefined,
    }));

    return NextResponse.json({
      message: `Polled ${dueAccounts.length} account(s)`,
      polled: dueAccounts.length,
      results: summary,
    });
  } catch (error) {
    console.error("Cron poll error:", error);
    return NextResponse.json(
      { error: "Cron poll failed" },
      { status: 500 }
    );
  }
}

// Also support POST for manual triggering
export async function POST(request: NextRequest) {
  return GET(request);
}

async function pollAccount(
  accountId: string,
  username: string,
  intervalMinutes: number
) {
  const now = new Date();

  // Create poll run record
  const pollRun = await prisma.pollRun.create({
    data: {
      accountId,
      startedAt: now,
    },
  });

  let error: string | null = null;
  let followersResult: Awaited<ReturnType<typeof fetchUsersWithPagination>> | null = null;
  let followingResult: Awaited<ReturnType<typeof fetchUsersWithPagination>> | null = null;

  try {
    // Fetch followers
    followersResult = await fetchUsersWithPagination(
      "followers",
      username,
      POLL_FETCH_LIMIT as 50 | 100 | 250,
      false
    );

    // Fetch following
    followingResult = await fetchUsersWithPagination(
      "following",
      username,
      POLL_FETCH_LIMIT as 50 | 100 | 250,
      false
    );

    // Process and diff edges
    await processEdges(accountId, "followers", followersResult.users, now);
    await processEdges(accountId, "following", followingResult.users, now);

    // Update account
    await prisma.trackedAccount.update({
      where: { id: accountId },
      data: {
        lastCheckedAt: now,
        nextDueAt: addMinutes(now, intervalMinutes),
        lastError: null,
        followersCursor: followersResult.lastToken,
        followingCursor: followingResult.lastToken,
      },
    });
  } catch (err) {
    console.error(`Poll error for ${username}:`, err);

    const fetchError = err as FetchError;
    error = err instanceof Error ? err.message : "Unknown error";

    // Handle rate limiting
    if (fetchError.isRateLimit) {
      error = `Rate limited. Retrying in ${RATE_LIMIT_BACKOFF} minutes.`;
      await prisma.trackedAccount.update({
        where: { id: accountId },
        data: {
          lastError: error,
          nextDueAt: addMinutes(now, RATE_LIMIT_BACKOFF),
        },
      });
    } else {
      // For other errors, still schedule next check but record error
      await prisma.trackedAccount.update({
        where: { id: accountId },
        data: {
          lastCheckedAt: now,
          lastError: error,
          nextDueAt: addMinutes(now, intervalMinutes),
        },
      });
    }
  }

  // Update poll run
  await prisma.pollRun.update({
    where: { id: pollRun.id },
    data: {
      finishedAt: new Date(),
      followersFetched: followersResult?.fetchedCount || 0,
      followingFetched: followingResult?.fetchedCount || 0,
      pagesFollowers: followersResult?.pagesFetched || 0,
      pagesFollowing: followingResult?.pagesFetched || 0,
      error,
    },
  });

  if (error) {
    throw new Error(error);
  }
}

async function processEdges(
  accountId: string,
  kind: "followers" | "following",
  currentUsers: RapidUser[],
  now: Date
) {
  // Get current user IDs
  const currentUserIds = new Set(currentUsers.map((u) => u.userId));

  // Get all active edges for this account/kind
  const existingEdges = await prisma.relationshipEdge.findMany({
    where: {
      accountId,
      kind,
      isActive: true,
    },
    select: {
      id: true,
      otherId: true,
    },
  });

  const existingIds = new Set(existingEdges.map((e: { id: string; otherId: string }) => e.otherId));

  // Find edges to deactivate (no longer present)
  const toDeactivate = existingEdges
    .filter((e: { id: string; otherId: string }) => !currentUserIds.has(e.otherId))
    .map((e: { id: string; otherId: string }) => e.id);

  // Deactivate removed edges
  if (toDeactivate.length > 0) {
    await prisma.relationshipEdge.updateMany({
      where: { id: { in: toDeactivate } },
      data: {
        isActive: false,
        lastSeenAt: now,
      },
    });
  }

  // Upsert current users
  for (const user of currentUsers) {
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

  console.log(
    `[${kind}] Processed ${currentUsers.length} users, deactivated ${toDeactivate.length}`
  );
}
