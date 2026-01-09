import { describe, it, expect } from "vitest";

/**
 * Unit tests for edge diff/upsert logic
 *
 * These tests verify the core logic for detecting changes in follower/following
 * relationships without requiring a database connection.
 */

interface MockEdge {
  id: string;
  otherId: string;
  isActive: boolean;
}

interface MockUser {
  userId: string;
  handle: string;
}

/**
 * Pure function that calculates edge diffs
 * This mirrors the logic in the cron poll handler
 */
function calculateEdgeDiff(
  existingEdges: MockEdge[],
  currentUsers: MockUser[]
): {
  toDeactivate: string[]; // Edge IDs to mark as inactive
  toActivate: MockUser[]; // Users to activate/upsert
  newUsers: MockUser[]; // Users that are completely new
} {
  const currentUserIds = new Set(currentUsers.map((u) => u.userId));
  const existingIds = new Set(existingEdges.map((e) => e.otherId));

  // Edges to deactivate: active edges no longer in current list
  const toDeactivate = existingEdges
    .filter((e) => e.isActive && !currentUserIds.has(e.otherId))
    .map((e) => e.id);

  // All current users should be activated/upserted
  const toActivate = currentUsers;

  // New users: those not in existing edges at all
  const newUsers = currentUsers.filter((u) => !existingIds.has(u.userId));

  return { toDeactivate, toActivate, newUsers };
}

describe("calculateEdgeDiff", () => {
  describe("detecting unfollows (toDeactivate)", () => {
    it("should identify edges to deactivate when users unfollow", () => {
      const existingEdges: MockEdge[] = [
        { id: "e1", otherId: "u1", isActive: true },
        { id: "e2", otherId: "u2", isActive: true },
        { id: "e3", otherId: "u3", isActive: true },
      ];

      // User u2 has unfollowed
      const currentUsers: MockUser[] = [
        { userId: "u1", handle: "alice" },
        { userId: "u3", handle: "charlie" },
      ];

      const result = calculateEdgeDiff(existingEdges, currentUsers);

      expect(result.toDeactivate).toEqual(["e2"]);
    });

    it("should not deactivate already inactive edges", () => {
      const existingEdges: MockEdge[] = [
        { id: "e1", otherId: "u1", isActive: true },
        { id: "e2", otherId: "u2", isActive: false }, // Already inactive
      ];

      const currentUsers: MockUser[] = [
        { userId: "u1", handle: "alice" },
      ];

      const result = calculateEdgeDiff(existingEdges, currentUsers);

      expect(result.toDeactivate).toEqual([]);
    });

    it("should handle all users unfollowing", () => {
      const existingEdges: MockEdge[] = [
        { id: "e1", otherId: "u1", isActive: true },
        { id: "e2", otherId: "u2", isActive: true },
      ];

      const currentUsers: MockUser[] = [];

      const result = calculateEdgeDiff(existingEdges, currentUsers);

      expect(result.toDeactivate).toEqual(["e1", "e2"]);
    });
  });

  describe("detecting new follows (newUsers)", () => {
    it("should identify completely new followers", () => {
      const existingEdges: MockEdge[] = [
        { id: "e1", otherId: "u1", isActive: true },
      ];

      const currentUsers: MockUser[] = [
        { userId: "u1", handle: "alice" },
        { userId: "u2", handle: "bob" }, // New follower
        { userId: "u3", handle: "charlie" }, // New follower
      ];

      const result = calculateEdgeDiff(existingEdges, currentUsers);

      expect(result.newUsers).toHaveLength(2);
      expect(result.newUsers.map((u) => u.userId)).toEqual(["u2", "u3"]);
    });

    it("should not count returning users as new", () => {
      const existingEdges: MockEdge[] = [
        { id: "e1", otherId: "u1", isActive: true },
        { id: "e2", otherId: "u2", isActive: false }, // Previously unfollowed
      ];

      const currentUsers: MockUser[] = [
        { userId: "u1", handle: "alice" },
        { userId: "u2", handle: "bob" }, // Returning, not new
      ];

      const result = calculateEdgeDiff(existingEdges, currentUsers);

      expect(result.newUsers).toHaveLength(0);
    });

    it("should handle first poll with no existing edges", () => {
      const existingEdges: MockEdge[] = [];

      const currentUsers: MockUser[] = [
        { userId: "u1", handle: "alice" },
        { userId: "u2", handle: "bob" },
      ];

      const result = calculateEdgeDiff(existingEdges, currentUsers);

      expect(result.newUsers).toHaveLength(2);
      expect(result.toDeactivate).toEqual([]);
    });
  });

  describe("toActivate list", () => {
    it("should include all current users for upsert", () => {
      const existingEdges: MockEdge[] = [
        { id: "e1", otherId: "u1", isActive: true },
      ];

      const currentUsers: MockUser[] = [
        { userId: "u1", handle: "alice" },
        { userId: "u2", handle: "bob" },
      ];

      const result = calculateEdgeDiff(existingEdges, currentUsers);

      expect(result.toActivate).toEqual(currentUsers);
    });
  });

  describe("edge cases", () => {
    it("should handle empty existing edges and empty current users", () => {
      const result = calculateEdgeDiff([], []);

      expect(result.toDeactivate).toEqual([]);
      expect(result.toActivate).toEqual([]);
      expect(result.newUsers).toEqual([]);
    });

    it("should handle no changes", () => {
      const existingEdges: MockEdge[] = [
        { id: "e1", otherId: "u1", isActive: true },
        { id: "e2", otherId: "u2", isActive: true },
      ];

      const currentUsers: MockUser[] = [
        { userId: "u1", handle: "alice" },
        { userId: "u2", handle: "bob" },
      ];

      const result = calculateEdgeDiff(existingEdges, currentUsers);

      expect(result.toDeactivate).toEqual([]);
      expect(result.newUsers).toEqual([]);
    });

    it("should handle complete turnover", () => {
      const existingEdges: MockEdge[] = [
        { id: "e1", otherId: "u1", isActive: true },
        { id: "e2", otherId: "u2", isActive: true },
      ];

      const currentUsers: MockUser[] = [
        { userId: "u3", handle: "charlie" },
        { userId: "u4", handle: "diana" },
      ];

      const result = calculateEdgeDiff(existingEdges, currentUsers);

      expect(result.toDeactivate).toEqual(["e1", "e2"]);
      expect(result.newUsers).toHaveLength(2);
    });
  });
});
