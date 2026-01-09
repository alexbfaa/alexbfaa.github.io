"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { formatDistanceToNow, format } from "date-fns";
import { ArrowLeft, ExternalLink, RefreshCw } from "lucide-react";

interface TrackedAccount {
  id: string;
  username: string;
  intervalMinutes: number;
  createdAt: string;
  lastCheckedAt: string | null;
  nextDueAt: string;
  lastError: string | null;
}

interface Edge {
  id: string;
  otherId: string;
  otherHandle: string;
  otherName: string | null;
  otherBio: string | null;
  otherAvatarUrl: string | null;
  otherFollowersCount: number | null;
  otherFollowingCount: number | null;
  profileUrl: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  isActive: boolean;
}

interface AccountStats {
  followers: number;
  following: number;
}

type LimitOption = "50" | "100" | "250" | "all";

export default function AccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [account, setAccount] = useState<TrackedAccount | null>(null);
  const [stats, setStats] = useState<AccountStats | null>(null);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [loading, setLoading] = useState(true);
  const [edgesLoading, setEdgesLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [activeTab, setActiveTab] = useState<"followers" | "following">("followers");
  const [activeOnly, setActiveOnly] = useState(true);
  const [limit, setLimit] = useState<LimitOption>("50");

  useEffect(() => {
    fetchAccount();
  }, [id]);

  useEffect(() => {
    if (account) {
      fetchEdges();
    }
  }, [account, activeTab, activeOnly, limit]);

  const fetchAccount = async () => {
    try {
      const response = await fetch(`/api/accounts/${id}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch account");
      }

      setAccount(data.account);
      setStats(data.stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  const fetchEdges = async () => {
    setEdgesLoading(true);
    try {
      const params = new URLSearchParams({
        kind: activeTab,
        activeOnly: activeOnly.toString(),
        limit: limit,
      });

      const response = await fetch(`/api/accounts/${id}/edges?${params}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch edges");
      }

      setEdges(data.edges);
    } catch (err) {
      console.error("Error fetching edges:", err);
    } finally {
      setEdgesLoading(false);
    }
  };

  const formatNumber = (num: number | null): string => {
    if (num === null) return "-";
    if (num >= 1000000) return (num / 1000000).toFixed(1) + "M";
    if (num >= 1000) return (num / 1000).toFixed(1) + "K";
    return num.toString();
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !account) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <Alert variant="destructive">
          <AlertDescription>{error || "Account not found"}</AlertDescription>
        </Alert>
        <Link href="/accounts">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Accounts
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/accounts">
          <Button variant="ghost" size="icon">
            <ArrowLeft className="h-5 w-5" />
          </Button>
        </Link>
        <div>
          <h1 className="text-3xl font-bold">@{account.username}</h1>
          <p className="text-muted-foreground">
            Tracking since {format(new Date(account.createdAt), "PPP")}
          </p>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Followers</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats?.followers.toLocaleString() || 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Active Following</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {stats?.following.toLocaleString() || 0}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Check Interval</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {account.intervalMinutes < 60
                ? `${account.intervalMinutes}m`
                : account.intervalMinutes < 1440
                ? `${account.intervalMinutes / 60}h`
                : `${account.intervalMinutes / 1440}d`}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Last Checked</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {account.lastCheckedAt
                ? formatDistanceToNow(new Date(account.lastCheckedAt), {
                    addSuffix: true,
                  })
                : "Never"}
            </div>
          </CardContent>
        </Card>
      </div>

      {account.lastError && (
        <Alert variant="destructive">
          <AlertDescription>
            <strong>Last Error:</strong> {account.lastError}
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div className="flex justify-between items-start">
            <div>
              <CardTitle>Relationships</CardTitle>
              <CardDescription>
                View tracked followers and following (sorted by first seen date)
              </CardDescription>
            </div>
            <Button variant="outline" onClick={fetchEdges}>
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as "followers" | "following")}
          >
            <div className="flex flex-wrap gap-4 items-center justify-between mb-4">
              <TabsList>
                <TabsTrigger value="followers">
                  Followers ({stats?.followers || 0})
                </TabsTrigger>
                <TabsTrigger value="following">
                  Following ({stats?.following || 0})
                </TabsTrigger>
              </TabsList>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <Switch
                    id="active-only"
                    checked={activeOnly}
                    onCheckedChange={setActiveOnly}
                  />
                  <Label htmlFor="active-only" className="text-sm">
                    Active only
                  </Label>
                </div>

                <Select value={limit} onValueChange={(v) => setLimit(v as LimitOption)}>
                  <SelectTrigger className="w-24">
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
            </div>

            <TabsContent value="followers">
              <EdgeTable edges={edges} loading={edgesLoading} formatNumber={formatNumber} />
            </TabsContent>
            <TabsContent value="following">
              <EdgeTable edges={edges} loading={edgesLoading} formatNumber={formatNumber} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}

function EdgeTable({
  edges,
  loading,
  formatNumber,
}: {
  edges: Edge[];
  loading: boolean;
  formatNumber: (num: number | null) => string;
}) {
  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }

  if (edges.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        No relationships found
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-12">Avatar</TableHead>
          <TableHead>Handle</TableHead>
          <TableHead>Name</TableHead>
          <TableHead className="max-w-xs">Bio</TableHead>
          <TableHead className="text-right">Followers</TableHead>
          <TableHead className="text-right">Following</TableHead>
          <TableHead>First Seen</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="w-12">Link</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {edges.map((edge) => (
          <TableRow key={edge.id}>
            <TableCell>
              <Avatar className="h-8 w-8">
                <AvatarImage src={edge.otherAvatarUrl || undefined} alt={edge.otherHandle} />
                <AvatarFallback>
                  {edge.otherHandle.substring(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </TableCell>
            <TableCell className="font-medium">@{edge.otherHandle}</TableCell>
            <TableCell>{edge.otherName || "-"}</TableCell>
            <TableCell className="max-w-xs truncate text-muted-foreground">
              {edge.otherBio || "-"}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatNumber(edge.otherFollowersCount)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatNumber(edge.otherFollowingCount)}
            </TableCell>
            <TableCell className="text-sm">
              {formatDistanceToNow(new Date(edge.firstSeenAt), { addSuffix: true })}
            </TableCell>
            <TableCell>
              <Badge variant={edge.isActive ? "success" : "secondary"}>
                {edge.isActive ? "Active" : "Removed"}
              </Badge>
            </TableCell>
            <TableCell>
              {edge.profileUrl && (
                <a
                  href={edge.profileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
