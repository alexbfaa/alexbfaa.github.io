/**
 * Probe script for RapidAPI Twitter API
 *
 * Usage: pnpm probe -- <username>
 *
 * This script fetches the first page of followers and following for a given username,
 * logs the response structure, and then fetches the next page using the continuation token.
 */

import "dotenv/config";

const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY!;
const RAPIDAPI_HOST = process.env.RAPIDAPI_HOST || "twttrapi.p.rapidapi.com";
const RAPIDAPI_BASE_URL = process.env.RAPIDAPI_BASE_URL || "https://twttrapi.p.rapidapi.com";
const FOLLOWERS_ENDPOINT_PATH = process.env.FOLLOWERS_ENDPOINT_PATH || "user-followers";
const FOLLOWING_ENDPOINT_PATH = process.env.FOLLOWING_ENDPOINT_PATH || "user-followings";

interface ProbeResult {
  endpoint: string;
  usersCount: number;
  continuationTokenPath: string | null;
  continuationToken: string | null;
  sampleUserKeys: string[];
  sampleUser: unknown;
  rawTopLevelKeys: string[];
}

function findContinuationToken(obj: unknown, path: string = ""): { path: string; value: string } | null {
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== "object") return null;

  const record = obj as Record<string, unknown>;

  // Common token field names
  const tokenFields = ["cursor", "next_cursor", "cursor_bottom", "bottom_cursor", "continuation_token", "next"];

  for (const field of tokenFields) {
    if (field in record && typeof record[field] === "string" && record[field]) {
      return { path: path ? `${path}.${field}` : field, value: record[field] as string };
    }
  }

  // Recursively search nested objects
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "object" && value !== null) {
      const result = findContinuationToken(value, path ? `${path}.${key}` : key);
      if (result) return result;
    }
  }

  return null;
}

function findUsersArray(obj: unknown): { path: string; users: unknown[] } | null {
  if (obj === null || obj === undefined) return null;
  if (typeof obj !== "object") return null;

  // Check if this is an array of user-like objects
  if (Array.isArray(obj)) {
    if (obj.length > 0 && typeof obj[0] === "object" && obj[0] !== null) {
      const firstItem = obj[0] as Record<string, unknown>;
      // Look for user-like properties
      if ("screen_name" in firstItem || "username" in firstItem || "id_str" in firstItem || "rest_id" in firstItem) {
        return { path: "", users: obj };
      }
      // Check nested user property
      if ("user" in firstItem && typeof firstItem.user === "object") {
        return { path: "[].user", users: obj.map(item => (item as Record<string, unknown>).user) };
      }
      // Check legacy nested property
      if ("legacy" in firstItem && typeof firstItem.legacy === "object") {
        return { path: "[].legacy", users: obj.map(item => (item as Record<string, unknown>).legacy) };
      }
    }
  }

  const record = obj as Record<string, unknown>;

  // Common user array field names
  const userArrayFields = ["users", "data", "entries", "results", "list", "items", "followers", "following"];

  for (const field of userArrayFields) {
    if (field in record && Array.isArray(record[field])) {
      const arr = record[field] as unknown[];
      if (arr.length > 0) {
        const nested = findUsersArray(arr);
        if (nested) {
          return {
            path: nested.path ? `${field}${nested.path}` : field,
            users: nested.users
          };
        }
      }
    }
  }

  // Recursively search nested objects
  for (const [key, value] of Object.entries(record)) {
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      const result = findUsersArray(value);
      if (result) {
        return { path: result.path ? `${key}.${result.path}` : key, users: result.users };
      }
    }
    if (Array.isArray(value)) {
      const result = findUsersArray(value);
      if (result) {
        return { path: `${key}${result.path ? "." + result.path : ""}`, users: result.users };
      }
    }
  }

  return null;
}

async function fetchPage(endpoint: string, username: string, cursor?: string): Promise<unknown> {
  const url = new URL(`${RAPIDAPI_BASE_URL}/${endpoint}`);
  url.searchParams.set("username", username);
  if (cursor) {
    url.searchParams.set("cursor", cursor);
  }

  console.log(`\n[FETCH] ${url.toString()}`);

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      "x-rapidapi-key": RAPIDAPI_KEY,
      "x-rapidapi-host": RAPIDAPI_HOST,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`HTTP ${response.status}: ${text}`);
  }

  return response.json();
}

async function probeEndpoint(endpointPath: string, username: string): Promise<ProbeResult> {
  console.log(`\n${"=".repeat(60)}`);
  console.log(`Probing endpoint: ${endpointPath} for user: @${username}`);
  console.log("=".repeat(60));

  // First page (no cursor)
  const firstPage = await fetchPage(endpointPath, username);

  console.log("\n[FIRST PAGE] Top-level keys:");
  const topLevelKeys = Object.keys(firstPage as object);
  console.log(topLevelKeys);

  console.log("\n[FIRST PAGE] Full response structure (first 2000 chars):");
  console.log(JSON.stringify(firstPage, null, 2).substring(0, 2000));

  // Find users array
  const usersResult = findUsersArray(firstPage);
  let users: unknown[] = [];
  let usersPath = "unknown";

  if (usersResult) {
    users = usersResult.users;
    usersPath = usersResult.path;
    console.log(`\n[FIRST PAGE] Found ${users.length} users at path: ${usersPath}`);
  } else {
    console.log("\n[FIRST PAGE] Could not find users array automatically");
  }

  // Find continuation token
  const tokenResult = findContinuationToken(firstPage);
  let continuationToken: string | null = null;
  let tokenPath: string | null = null;

  if (tokenResult) {
    continuationToken = tokenResult.value;
    tokenPath = tokenResult.path;
    console.log(`\n[FIRST PAGE] Found continuation token at path: ${tokenPath}`);
    console.log(`Token value (first 50 chars): ${continuationToken.substring(0, 50)}...`);
  } else {
    console.log("\n[FIRST PAGE] No continuation token found");
  }

  // Sample user
  let sampleUserKeys: string[] = [];
  let sampleUser: unknown = null;
  if (users.length > 0) {
    sampleUser = users[0];
    sampleUserKeys = Object.keys(sampleUser as object);
    console.log("\n[FIRST PAGE] Sample user keys:", sampleUserKeys);
    console.log("[FIRST PAGE] Sample user object:");
    console.log(JSON.stringify(sampleUser, null, 2).substring(0, 1500));
  }

  // Second page (with cursor) if available
  if (continuationToken) {
    console.log("\n" + "-".repeat(40));
    console.log("Fetching SECOND PAGE with cursor...");
    console.log("-".repeat(40));

    try {
      const secondPage = await fetchPage(endpointPath, username, continuationToken);

      const secondUsersResult = findUsersArray(secondPage);
      if (secondUsersResult) {
        console.log(`\n[SECOND PAGE] Found ${secondUsersResult.users.length} users at path: ${secondUsersResult.path}`);
      }

      const secondTokenResult = findContinuationToken(secondPage);
      if (secondTokenResult) {
        console.log(`[SECOND PAGE] Found continuation token at path: ${secondTokenResult.path}`);
      } else {
        console.log("[SECOND PAGE] No continuation token found (might be last page)");
      }
    } catch (error) {
      console.error("[SECOND PAGE] Error:", error);
    }
  }

  return {
    endpoint: endpointPath,
    usersCount: users.length,
    continuationTokenPath: tokenPath,
    continuationToken,
    sampleUserKeys,
    sampleUser,
    rawTopLevelKeys: topLevelKeys,
  };
}

async function main() {
  const username = process.argv[2];

  if (!username) {
    console.error("Usage: pnpm probe -- <username>");
    console.error("Example: pnpm probe -- elonmusk");
    process.exit(1);
  }

  if (!RAPIDAPI_KEY) {
    console.error("Error: RAPIDAPI_KEY environment variable is not set");
    process.exit(1);
  }

  console.log("FollowWatch RapidAPI Probe Script");
  console.log("==================================");
  console.log(`Target username: @${username}`);
  console.log(`API Host: ${RAPIDAPI_HOST}`);
  console.log(`Base URL: ${RAPIDAPI_BASE_URL}`);

  try {
    // Probe followers endpoint
    const followersResult = await probeEndpoint(FOLLOWERS_ENDPOINT_PATH, username);

    // Probe following endpoint
    const followingResult = await probeEndpoint(FOLLOWING_ENDPOINT_PATH, username);

    // Summary
    console.log("\n\n" + "=".repeat(60));
    console.log("PROBE SUMMARY");
    console.log("=".repeat(60));

    console.log("\nFollowers endpoint:");
    console.log(`  - Users per page: ${followersResult.usersCount}`);
    console.log(`  - Token path: ${followersResult.continuationTokenPath || "not found"}`);
    console.log(`  - Sample user keys: ${followersResult.sampleUserKeys.join(", ")}`);

    console.log("\nFollowing endpoint:");
    console.log(`  - Users per page: ${followingResult.usersCount}`);
    console.log(`  - Token path: ${followingResult.continuationTokenPath || "not found"}`);
    console.log(`  - Sample user keys: ${followingResult.sampleUserKeys.join(", ")}`);

  } catch (error) {
    console.error("\nFatal error:", error);
    process.exit(1);
  }
}

main();
