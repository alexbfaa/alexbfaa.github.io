/**
 * Pagination Helper
 *
 * Fetches users with pagination, handling the skip-first-20 quirk
 * and providing deduplication.
 */

import {
  fetchFollowersPage,
  fetchFollowingPage,
  RapidUser,
  FetchError,
} from "./rapidapiClient";

export type LimitOption = 50 | 100 | 250 | "all";
export type EndReason = "limit" | "no_more_pages" | "error";

export interface PaginationResult {
  users: RapidUser[];
  fetchedCount: number;
  pagesFetched: number;
  endedBecause: EndReason;
  lastToken?: string | null;
  error?: string;
}

const SKIP_FIRST_N = 20;
const MAX_PAGES = 100; // Safety limit to prevent infinite loops
const MAX_ALL_USERS = 10000; // Cap for "all" option

/**
 * Fetch users with pagination
 *
 * @param kind - 'followers' or 'following'
 * @param username - Twitter username (without @)
 * @param limit - Number of users to fetch (50, 100, 250, or 'all')
 * @param strictChronological - If true, skip first 20 results on first page
 * @param startToken - Optional continuation token to resume from
 */
export async function fetchUsersWithPagination(
  kind: "followers" | "following",
  username: string,
  limit: LimitOption,
  strictChronological: boolean = true,
  startToken?: string
): Promise<PaginationResult> {
  const fetchPage = kind === "followers" ? fetchFollowersPage : fetchFollowingPage;

  const targetLimit = limit === "all" ? MAX_ALL_USERS : limit;
  const allUsers: RapidUser[] = [];
  const seenIds = new Set<string>();
  let pagesFetched = 0;
  let currentToken: string | undefined = startToken;
  let endedBecause: EndReason = "limit";
  let isFirstPage = !startToken;
  let errorMessage: string | undefined;

  try {
    while (allUsers.length < targetLimit && pagesFetched < MAX_PAGES) {
      const result = await fetchPage({
        username,
        continuationToken: currentToken,
      });

      pagesFetched++;

      let usersToAdd = result.users;

      // Apply skip-first-20 logic on first page only when strictChronological is enabled
      if (isFirstPage && strictChronological && usersToAdd.length > SKIP_FIRST_N) {
        usersToAdd = usersToAdd.slice(SKIP_FIRST_N);
      }
      isFirstPage = false;

      // Deduplicate by userId
      for (const user of usersToAdd) {
        const id = user.userId || user.handle;
        if (!seenIds.has(id)) {
          seenIds.add(id);
          allUsers.push(user);

          // Stop if we've reached the limit
          if (allUsers.length >= targetLimit) {
            break;
          }
        }
      }

      // Check if there are more pages
      if (!result.nextToken) {
        endedBecause = "no_more_pages";
        break;
      }

      currentToken = result.nextToken;

      // If limit is reached, we're done
      if (allUsers.length >= targetLimit) {
        endedBecause = "limit";
        break;
      }
    }
  } catch (error) {
    endedBecause = "error";
    if (error instanceof Error) {
      const fetchError = error as FetchError;
      if (fetchError.isRateLimit) {
        errorMessage = `Rate limited. Retry after ${fetchError.retryAfter || 60} seconds.`;
      } else {
        errorMessage = error.message;
      }
    } else {
      errorMessage = "Unknown error occurred";
    }
  }

  return {
    users: allUsers.slice(0, targetLimit),
    fetchedCount: allUsers.length,
    pagesFetched,
    endedBecause,
    lastToken: currentToken,
    error: errorMessage,
  };
}

/**
 * Apply skip-first-20 logic to raw results
 * Useful for testing and direct manipulation
 */
export function applyStrictChronological(
  users: RapidUser[],
  isFirstPage: boolean
): RapidUser[] {
  if (isFirstPage && users.length > SKIP_FIRST_N) {
    return users.slice(SKIP_FIRST_N);
  }
  return users;
}

/**
 * Deduplicate users by ID or handle
 */
export function deduplicateUsers(users: RapidUser[]): RapidUser[] {
  const seen = new Set<string>();
  const result: RapidUser[] = [];

  for (const user of users) {
    const id = user.userId || user.handle;
    if (!seen.has(id)) {
      seen.add(id);
      result.push(user);
    }
  }

  return result;
}
