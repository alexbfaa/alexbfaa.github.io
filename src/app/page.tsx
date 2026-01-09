"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { UserTable } from "@/components/UserTable";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RapidUser } from "@/lib/rapidapiClient";
import { InfoIcon, Loader2 } from "lucide-react";

type FetchKind = "followers" | "following";
type LimitOption = "50" | "100" | "250" | "all";

interface FetchResult {
  users: RapidUser[];
  fetchedCount: number;
  pagesFetched: number;
  endedBecause: string;
}

export default function InstantLookupPage() {
  const [username, setUsername] = useState("");
  const [kind, setKind] = useState<FetchKind>("followers");
  const [limit, setLimit] = useState<LimitOption>("50");
  const [strictChronological, setStrictChronological] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<FetchResult | null>(null);

  const handleFetch = async () => {
    // Validate username
    const normalizedUsername = username.trim().replace(/^@/, "");
    if (!normalizedUsername) {
      setError("Please enter a username");
      return;
    }

    if (!/^[a-zA-Z0-9_]{1,15}$/.test(normalizedUsername)) {
      setError("Invalid username. Use 1-15 characters: letters, numbers, or underscore");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: normalizedUsername,
          kind,
          limit,
          strictChronological,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch data");
      }

      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Instant Lookup</h1>
        <p className="text-muted-foreground mt-1">
          View followers or following for any Twitter/X account
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Search</CardTitle>
          <CardDescription>
            Enter a username to fetch their followers or following list
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                placeholder="elonmusk"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleFetch()}
              />
            </div>

            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as FetchKind)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="followers">Followers</SelectItem>
                  <SelectItem value="following">Following</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Limit</Label>
              <Select value={limit} onValueChange={(v) => setLimit(v as LimitOption)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                  <SelectItem value="250">250</SelectItem>
                  <SelectItem value="all">All</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="strict-chrono" className="text-sm">
                Strict chronological (skip first 20)
              </Label>
              <div className="flex items-center gap-2 pt-1">
                <Switch
                  id="strict-chrono"
                  checked={strictChronological}
                  onCheckedChange={setStrictChronological}
                />
                <span className="text-sm text-muted-foreground">
                  {strictChronological ? "On" : "Off"}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <Button onClick={handleFetch} disabled={loading} className="w-full md:w-auto">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {loading ? "Fetching..." : "Fetch"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Alert variant="info">
        <InfoIcon className="h-4 w-4" />
        <AlertDescription>
          Ordering is based on RapidAPI pagination behavior; true follow timestamps may not be available.
          When &quot;Strict chronological&quot; is enabled, the first 20 results from the initial page are
          skipped as they are typically not in chronological order.
        </AlertDescription>
      </Alert>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {result && (
        <Card>
          <CardHeader>
            <CardTitle>
              Results: {result.users.length} {kind}
            </CardTitle>
            <CardDescription>
              Fetched {result.fetchedCount} users across {result.pagesFetched} page(s).
              Ended because: {result.endedBecause}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <UserTable users={result.users} loading={loading} />
          </CardContent>
        </Card>
      )}

      {loading && !result && (
        <Card>
          <CardContent className="pt-6">
            <UserTable users={[]} loading={true} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
