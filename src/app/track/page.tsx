"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, CheckCircle2 } from "lucide-react";

const INTERVAL_OPTIONS = [
  { value: "5", label: "Every 5 minutes" },
  { value: "10", label: "Every 10 minutes" },
  { value: "30", label: "Every 30 minutes" },
  { value: "60", label: "Every hour" },
  { value: "360", label: "Every 6 hours" },
  { value: "1440", label: "Once daily" },
];

export default function AddTrackPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [interval, setInterval] = useState("60");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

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
    setSuccess(false);
    setStatus("Creating tracked account...");

    try {
      const response = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: normalizedUsername,
          intervalMinutes: parseInt(interval, 10),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to add account");
      }

      setStatus("Running baseline fetch for followers and following...");

      // Trigger baseline fetch
      const baselineResponse = await fetch(`/api/accounts/${data.id}/baseline`, {
        method: "POST",
      });

      if (!baselineResponse.ok) {
        const baselineData = await baselineResponse.json();
        throw new Error(baselineData.error || "Baseline fetch failed");
      }

      setSuccess(true);
      setStatus(null);

      // Redirect to accounts page after short delay
      setTimeout(() => {
        router.push("/accounts");
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
      setStatus(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Add Account to Track</h1>
        <p className="text-muted-foreground mt-1">
          Start monitoring a Twitter/X account for follower and following changes
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New Tracked Account</CardTitle>
          <CardDescription>
            Enter the username and select how often you want to check for changes
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="username">Username</Label>
              <Input
                id="username"
                placeholder="elonmusk"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={loading}
              />
              <p className="text-xs text-muted-foreground">
                Enter the username without the @ symbol
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="interval">Check Interval</Label>
              <Select value={interval} onValueChange={setInterval} disabled={loading}>
                <SelectTrigger id="interval">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTERVAL_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                How frequently should we check for changes?
              </p>
            </div>

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {success && (
              <Alert variant="default" className="border-green-500 bg-green-50 text-green-700">
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription>
                  Account added successfully! Redirecting to tracked accounts...
                </AlertDescription>
              </Alert>
            )}

            {status && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {status}
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {loading ? "Adding..." : "Add Account"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">How it works</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            1. We&apos;ll immediately fetch a baseline snapshot of the account&apos;s
            followers and following lists.
          </p>
          <p>
            2. At your selected interval, we&apos;ll check for any changes.
          </p>
          <p>
            3. New followers or unfollows will be recorded with timestamps so you can
            track changes over time.
          </p>
          <p className="text-xs">
            Note: To conserve API credits, the baseline fetch is limited to
            approximately 5,000 users. Very large accounts may not have complete
            historical data.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
