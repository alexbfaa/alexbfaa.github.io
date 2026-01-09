/**
 * RapidAPI Client for Twitter/X API (twttrapi)
 *
 * This module provides an adapter layer for fetching followers and following
 * data from the RapidAPI Twitter service. It handles pagination, response parsing,
 * and provides a clean interface for the rest of the application.
 */

// Types for the API responses
export interface RapidUser {
  userId: string;
  handle: string;
  name: string;
  bio: string | null;
  avatarUrl: string | null;
  followersCount: number;
  followingCount: number;
  profileUrl: string;
}

export interface PageResult {
  users: RapidUser[];
  nextToken: string | null;
  rawResponse?: unknown;
}

export interface FetchError extends Error {
  statusCode?: number;
  isRateLimit?: boolean;
  retryAfter?: number;
}

// Environment configuration
const getConfig = () => ({
  apiKey: process.env.RAPIDAPI_KEY || "",
  host: process.env.RAPIDAPI_HOST || "twttrapi.p.rapidapi.com",
  baseUrl: process.env.RAPIDAPI_BASE_URL || "https://twttrapi.p.rapidapi.com",
  followersPath: process.env.FOLLOWERS_ENDPOINT_PATH || "user-followers",
  followingPath: process.env.FOLLOWING_ENDPOINT_PATH || "user-followings",
});

/**
 * Parse a user object from the API response.
 * Handles multiple possible response formats from different Twitter API versions.
 */
function parseUser(rawUser: unknown): RapidUser | null {
  if (!rawUser || typeof rawUser !== "object") {
    return null;
  }

  const user = rawUser as Record<string, unknown>;

  // Handle nested user structure (common in Twitter API v2 style responses)
  let userData = user;
  if ("user" in user && typeof user.user === "object" && user.user !== null) {
    userData = user.user as Record<string, unknown>;
  }

  // Handle GraphQL-style response with "legacy" nested data
  let legacyData: Record<string, unknown> | null = null;
  if ("legacy" in userData && typeof userData.legacy === "object" && userData.legacy !== null) {
    legacyData = userData.legacy as Record<string, unknown>;
  }

  // Extract user ID (try multiple possible field names)
  const userId =
    String(userData.rest_id || userData.id_str || userData.id || legacyData?.id_str || legacyData?.id || "");

  // Extract handle/screen_name
  const handle = String(
    userData.screen_name ||
    userData.username ||
    legacyData?.screen_name ||
    legacyData?.username ||
    ""
  );

  // Extract display name
  const name = String(
    userData.name ||
    legacyData?.name ||
    ""
  );

  // Extract bio/description
  const bio =
    (userData.description || legacyData?.description || null) as string | null;

  // Extract avatar URL
  const avatarUrl =
    (userData.profile_image_url_https ||
      userData.profile_image_url ||
      legacyData?.profile_image_url_https ||
      legacyData?.profile_image_url ||
      null) as string | null;

  // Extract follower/following counts
  const publicMetrics = userData.public_metrics as Record<string, unknown> | undefined;
  const followersCount = Number(
    userData.followers_count ||
    legacyData?.followers_count ||
    publicMetrics?.followers_count ||
    0
  );

  const followingCount = Number(
    userData.friends_count ||
    userData.following_count ||
    legacyData?.friends_count ||
    legacyData?.following_count ||
    publicMetrics?.following_count ||
    0
  );

  // Build profile URL
  const profileUrl = handle ? `https://x.com/${handle}` : "";

  // Validate required fields
  if (!userId || !handle) {
    return null;
  }

  return {
    userId,
    handle,
    name: name || handle,
    bio,
    avatarUrl: avatarUrl ? avatarUrl.replace("_normal", "_400x400") : null,
    followersCount,
    followingCount,
    profileUrl,
  };
}

/**
 * Extract users array from API response.
 * Handles multiple possible response structures.
 */
function extractUsersFromResponse(data: unknown): unknown[] {
  if (!data || typeof data !== "object") {
    return [];
  }

  const obj = data as Record<string, unknown>;

  // Direct array of users
  if (Array.isArray(data)) {
    return data;
  }

  // Common field names for user arrays
  const possibleFields = [
    "users",
    "data",
    "results",
    "entries",
    "list",
    "items",
    "followers",
    "following",
  ];

  for (const field of possibleFields) {
    if (field in obj && Array.isArray(obj[field])) {
      return obj[field] as unknown[];
    }
  }

  // Nested in data object
  if ("data" in obj && typeof obj.data === "object" && obj.data !== null) {
    return extractUsersFromResponse(obj.data);
  }

  // GraphQL-style response structure
  if ("data" in obj) {
    const nestedData = obj.data as Record<string, unknown>;
    if ("user" in nestedData && typeof nestedData.user === "object") {
      const userObj = nestedData.user as Record<string, unknown>;
      if ("result" in userObj && typeof userObj.result === "object") {
        const result = userObj.result as Record<string, unknown>;
        if ("timeline" in result && typeof result.timeline === "object") {
          const timeline = result.timeline as Record<string, unknown>;
          if ("timeline" in timeline && typeof timeline.timeline === "object") {
            const innerTimeline = timeline.timeline as Record<string, unknown>;
            if ("instructions" in innerTimeline && Array.isArray(innerTimeline.instructions)) {
              for (const instruction of innerTimeline.instructions as unknown[]) {
                if (typeof instruction === "object" && instruction !== null) {
                  const inst = instruction as Record<string, unknown>;
                  if ("entries" in inst && Array.isArray(inst.entries)) {
                    return (inst.entries as unknown[]).filter((entry) => {
                      if (typeof entry !== "object" || entry === null) return false;
                      const e = entry as Record<string, unknown>;
                      return e.entryId && String(e.entryId).startsWith("user-");
                    }).map((entry) => {
                      const e = entry as Record<string, unknown>;
                      if (e.content && typeof e.content === "object") {
                        const content = e.content as Record<string, unknown>;
                        if (content.itemContent && typeof content.itemContent === "object") {
                          const itemContent = content.itemContent as Record<string, unknown>;
                          const userResults = itemContent.user_results as Record<string, unknown> | undefined;
                          return userResults?.result || itemContent;
                        }
                      }
                      return entry;
                    });
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  return [];
}

/**
 * Extract continuation token from API response.
 * Handles multiple possible token field names and locations.
 */
function extractContinuationToken(data: unknown): string | null {
  if (!data || typeof data !== "object") {
    return null;
  }

  const obj = data as Record<string, unknown>;

  // Common token field names
  const tokenFields = [
    "cursor",
    "next_cursor",
    "cursor_bottom",
    "bottom_cursor",
    "continuation_token",
    "next",
    "next_token",
  ];

  for (const field of tokenFields) {
    if (field in obj && typeof obj[field] === "string" && obj[field]) {
      return obj[field] as string;
    }
  }

  // Check nested objects
  for (const key of ["data", "meta", "pagination"]) {
    if (key in obj && typeof obj[key] === "object" && obj[key] !== null) {
      const nested = extractContinuationToken(obj[key]);
      if (nested) return nested;
    }
  }

  // GraphQL-style cursor extraction from entries
  if ("data" in obj) {
    const dataObj = obj.data;
    if (typeof dataObj === "object" && dataObj !== null) {
      // Deep search for cursor entries
      const cursor = findCursorInGraphQLResponse(dataObj);
      if (cursor) return cursor;
    }
  }

  return null;
}

/**
 * Deep search for cursor in GraphQL-style responses
 */
function findCursorInGraphQLResponse(obj: unknown): string | null {
  if (!obj || typeof obj !== "object") return null;

  if (Array.isArray(obj)) {
    for (const item of obj) {
      if (typeof item === "object" && item !== null) {
        const record = item as Record<string, unknown>;
        if (record.entryId && String(record.entryId).includes("cursor-bottom")) {
          if (record.content && typeof record.content === "object") {
            const content = record.content as Record<string, unknown>;
            if (content.value && typeof content.value === "string") {
              return content.value;
            }
            if (content.itemContent && typeof content.itemContent === "object") {
              const itemContent = content.itemContent as Record<string, unknown>;
              if (itemContent.value && typeof itemContent.value === "string") {
                return itemContent.value;
              }
            }
          }
        }
        const nested = findCursorInGraphQLResponse(item);
        if (nested) return nested;
      }
    }
    return null;
  }

  const record = obj as Record<string, unknown>;
  for (const value of Object.values(record)) {
    if (typeof value === "object" && value !== null) {
      const nested = findCursorInGraphQLResponse(value);
      if (nested) return nested;
    }
  }

  return null;
}

/**
 * Fetch a single page of followers or following
 */
async function fetchPage(
  endpoint: string,
  username: string,
  continuationToken?: string
): Promise<PageResult> {
  const config = getConfig();

  if (!config.apiKey) {
    throw Object.assign(new Error("RAPIDAPI_KEY is not configured"), {
      statusCode: 500,
    }) as FetchError;
  }

  const url = new URL(`${config.baseUrl}/${endpoint}`);
  url.searchParams.set("username", username);
  if (continuationToken) {
    url.searchParams.set("cursor", continuationToken);
  }

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      "x-rapidapi-key": config.apiKey,
      "x-rapidapi-host": config.host,
    },
    // Add timeout using AbortController
    signal: AbortSignal.timeout(30000),
  });

  // Handle rate limiting
  if (response.status === 429) {
    const retryAfter = parseInt(response.headers.get("Retry-After") || "60", 10);
    const error = Object.assign(new Error("Rate limit exceeded"), {
      statusCode: 429,
      isRateLimit: true,
      retryAfter,
    }) as FetchError;
    throw error;
  }

  if (!response.ok) {
    const text = await response.text();
    const error = Object.assign(
      new Error(`API request failed: ${response.status} - ${text.substring(0, 200)}`),
      { statusCode: response.status }
    ) as FetchError;
    throw error;
  }

  const data = await response.json();

  // Parse the response
  const rawUsers = extractUsersFromResponse(data);
  const users: RapidUser[] = [];

  for (const rawUser of rawUsers) {
    const parsed = parseUser(rawUser);
    if (parsed) {
      users.push(parsed);
    }
  }

  const nextToken = extractContinuationToken(data);

  return {
    users,
    nextToken,
    rawResponse: data,
  };
}

/**
 * Fetch followers page
 */
export async function fetchFollowersPage(params: {
  username: string;
  continuationToken?: string;
}): Promise<PageResult> {
  const config = getConfig();
  return fetchPage(config.followersPath, params.username, params.continuationToken);
}

/**
 * Fetch following page
 */
export async function fetchFollowingPage(params: {
  username: string;
  continuationToken?: string;
}): Promise<PageResult> {
  const config = getConfig();
  return fetchPage(config.followingPath, params.username, params.continuationToken);
}

/**
 * Validate a Twitter/X username
 */
export function validateUsername(username: string): { valid: boolean; error?: string; normalized?: string } {
  // Trim and remove @ if present
  const normalized = username.trim().replace(/^@/, "");

  if (!normalized) {
    return { valid: false, error: "Username is required" };
  }

  // Twitter usernames: 1-15 chars, alphanumeric + underscore
  if (!/^[a-zA-Z0-9_]{1,15}$/.test(normalized)) {
    return {
      valid: false,
      error: "Invalid username. Use 1-15 characters: letters, numbers, or underscore",
    };
  }

  return { valid: true, normalized };
}

/**
 * Resolve a username to user info (optional helper)
 * Some APIs require user ID instead of username - this can be used if needed
 */
export async function resolveUser(
  username: string
): Promise<{ userId?: string; canonicalUsername?: string; error?: string }> {
  // For twttrapi, endpoints typically accept username directly
  // This function is a placeholder for APIs that require user ID lookup
  const validation = validateUsername(username);
  if (!validation.valid) {
    return { error: validation.error };
  }

  return { canonicalUsername: validation.normalized };
}
