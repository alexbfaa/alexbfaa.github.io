"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDistanceToNow, format } from "date-fns";
import { RefreshCw, UserPlus, ExternalLink, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface TrackedAccount {
  id: string;
  username: string;
  intervalMinutes: number;
  createdAt: string;
  lastCheckedAt: string | null;
  nextDueAt: string;
  lastError: string | null;
  _count: {
    edges: number;
  };
}

export default function TrackedAccountsPage() {
  const [accounts, setAccounts] = useState<TrackedAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAccounts = async () => {
    try {
      const response = await fetch("/api/accounts");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to fetch accounts");
      }

      setAccounts(data.accounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  const handleDelete = async (id: string, username: string) => {
    if (!confirm(`Are you sure you want to delete tracking for @${username}?`)) {
      return;
    }

    try {
      const response = await fetch(`/api/accounts/${id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error("Failed to delete account");
      }

      setAccounts(accounts.filter((a) => a.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete");
    }
  };

  const getStatusBadge = (account: TrackedAccount) => {
    if (account.lastError) {
      if (account.lastError.toLowerCase().includes("rate")) {
        return <Badge variant="warning">Rate Limited</Badge>;
      }
      return <Badge variant="destructive">Error</Badge>;
    }
    return <Badge variant="success">OK</Badge>;
  };

  const formatInterval = (minutes: number) => {
    if (minutes < 60) return `${minutes}m`;
    if (minutes < 1440) return `${minutes / 60}h`;
    return `${minutes / 1440}d`;
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold">Tracked Accounts</h1>
            <p className="text-muted-foreground mt-1">
              Monitor changes in followers and following
            </p>
          </div>
        </div>
        <Card>
          <CardContent className="pt-6">
            <div className="space-y-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4">
                  <Skeleton className="h-12 w-full" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold">Tracked Accounts</h1>
          <p className="text-muted-foreground mt-1">
            Monitor changes in followers and following
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={fetchAccounts}>
            <RefreshCw className="h-4 w-4 mr-2" />
            Refresh
          </Button>
          <Link href="/track">
            <Button>
              <UserPlus className="h-4 w-4 mr-2" />
              Add Account
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {accounts.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground mb-4">
              No accounts are being tracked yet.
            </p>
            <Link href="/track">
              <Button>
                <UserPlus className="h-4 w-4 mr-2" />
                Add Your First Account
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>All Tracked Accounts</CardTitle>
            <CardDescription>
              {accounts.length} account{accounts.length !== 1 ? "s" : ""} being monitored
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Username</TableHead>
                  <TableHead>Interval</TableHead>
                  <TableHead>Last Checked</TableHead>
                  <TableHead>Next Check</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Edges</TableHead>
                  <TableHead className="w-24">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.map((account) => (
                  <TableRow key={account.id}>
                    <TableCell className="font-medium">
                      <Link
                        href={`/accounts/${account.id}`}
                        className="hover:underline"
                      >
                        @{account.username}
                      </Link>
                    </TableCell>
                    <TableCell>{formatInterval(account.intervalMinutes)}</TableCell>
                    <TableCell>
                      {account.lastCheckedAt
                        ? formatDistanceToNow(new Date(account.lastCheckedAt), {
                            addSuffix: true,
                          })
                        : "Never"}
                    </TableCell>
                    <TableCell>
                      {formatDistanceToNow(new Date(account.nextDueAt), {
                        addSuffix: true,
                      })}
                    </TableCell>
                    <TableCell>{getStatusBadge(account)}</TableCell>
                    <TableCell>{account._count.edges.toLocaleString()}</TableCell>
                    <TableCell>
                      <div className="flex gap-1">
                        <Link href={`/accounts/${account.id}`}>
                          <Button variant="ghost" size="icon">
                            <ExternalLink className="h-4 w-4" />
                          </Button>
                        </Link>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(account.id, account.username)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
