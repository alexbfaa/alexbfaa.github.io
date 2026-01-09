import { describe, it, expect } from "vitest";
import { applyStrictChronological, deduplicateUsers } from "@/lib/pagination";
import { RapidUser } from "@/lib/rapidapiClient";

// Helper to create mock users
function createMockUser(id: string, handle?: string): RapidUser {
  return {
    userId: id,
    handle: handle || `user_${id}`,
    name: `User ${id}`,
    bio: `Bio for user ${id}`,
    avatarUrl: `https://example.com/avatar/${id}.jpg`,
    followersCount: 100,
    followingCount: 50,
    profileUrl: `https://x.com/user_${id}`,
  };
}

describe("applyStrictChronological", () => {
  it("should skip first 20 users on first page", () => {
    // Create 30 users
    const users = Array.from({ length: 30 }, (_, i) =>
      createMockUser(`${i + 1}`)
    );

    const result = applyStrictChronological(users, true);

    expect(result).toHaveLength(10);
    expect(result[0].userId).toBe("21"); // Should start from user 21
    expect(result[9].userId).toBe("30"); // Should end at user 30
  });

  it("should not skip any users on subsequent pages", () => {
    const users = Array.from({ length: 30 }, (_, i) =>
      createMockUser(`${i + 1}`)
    );

    const result = applyStrictChronological(users, false);

    expect(result).toHaveLength(30);
    expect(result[0].userId).toBe("1");
  });

  it("should return all users if first page has <= 20 users", () => {
    const users = Array.from({ length: 15 }, (_, i) =>
      createMockUser(`${i + 1}`)
    );

    const result = applyStrictChronological(users, true);

    expect(result).toHaveLength(15);
    expect(result[0].userId).toBe("1");
  });

  it("should handle empty array", () => {
    const result = applyStrictChronological([], true);
    expect(result).toHaveLength(0);
  });

  it("should handle exactly 20 users on first page", () => {
    const users = Array.from({ length: 20 }, (_, i) =>
      createMockUser(`${i + 1}`)
    );

    const result = applyStrictChronological(users, true);

    expect(result).toHaveLength(20);
  });

  it("should handle 21 users on first page", () => {
    const users = Array.from({ length: 21 }, (_, i) =>
      createMockUser(`${i + 1}`)
    );

    const result = applyStrictChronological(users, true);

    expect(result).toHaveLength(1);
    expect(result[0].userId).toBe("21");
  });
});

describe("deduplicateUsers", () => {
  it("should remove duplicate users by userId", () => {
    const users: RapidUser[] = [
      createMockUser("1", "alice"),
      createMockUser("2", "bob"),
      createMockUser("1", "alice_dupe"), // Duplicate ID
      createMockUser("3", "charlie"),
    ];

    const result = deduplicateUsers(users);

    expect(result).toHaveLength(3);
    expect(result.map((u) => u.userId)).toEqual(["1", "2", "3"]);
    expect(result[0].handle).toBe("alice"); // First occurrence kept
  });

  it("should keep unique users unchanged", () => {
    const users: RapidUser[] = [
      createMockUser("1"),
      createMockUser("2"),
      createMockUser("3"),
    ];

    const result = deduplicateUsers(users);

    expect(result).toHaveLength(3);
  });

  it("should handle empty array", () => {
    const result = deduplicateUsers([]);
    expect(result).toHaveLength(0);
  });

  it("should handle all duplicates", () => {
    const users: RapidUser[] = [
      createMockUser("1"),
      createMockUser("1"),
      createMockUser("1"),
    ];

    const result = deduplicateUsers(users);

    expect(result).toHaveLength(1);
    expect(result[0].userId).toBe("1");
  });

  it("should fall back to handle if userId is empty", () => {
    const users: RapidUser[] = [
      { ...createMockUser("1"), userId: "", handle: "alice" },
      { ...createMockUser("2"), userId: "", handle: "bob" },
      { ...createMockUser("3"), userId: "", handle: "alice" }, // Duplicate handle
    ];

    const result = deduplicateUsers(users);

    expect(result).toHaveLength(2);
    expect(result.map((u) => u.handle)).toEqual(["alice", "bob"]);
  });
});
