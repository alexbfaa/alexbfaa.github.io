"use client";

import { RapidUser } from "@/lib/rapidapiClient";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ExternalLink } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface UserTableProps {
  users: RapidUser[];
  loading?: boolean;
}

export function UserTable({ users, loading }: UserTableProps) {
  if (loading) {
    return <UserTableSkeleton />;
  }

  if (users.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        No users to display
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
          <TableHead className="w-12">Link</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((user) => (
          <TableRow key={user.userId || user.handle}>
            <TableCell>
              <Avatar className="h-8 w-8">
                <AvatarImage src={user.avatarUrl || undefined} alt={user.handle} />
                <AvatarFallback>{user.handle.substring(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
            </TableCell>
            <TableCell className="font-medium">@{user.handle}</TableCell>
            <TableCell>{user.name}</TableCell>
            <TableCell className="max-w-xs truncate text-muted-foreground">
              {user.bio || "-"}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatNumber(user.followersCount)}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {formatNumber(user.followingCount)}
            </TableCell>
            <TableCell>
              <a
                href={user.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function UserTableSkeleton() {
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
          <TableHead className="w-12">Link</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {Array.from({ length: 5 }).map((_, i) => (
          <TableRow key={i}>
            <TableCell>
              <Skeleton className="h-8 w-8 rounded-full" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-24" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-32" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-48" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-16 ml-auto" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-4 w-16 ml-auto" />
            </TableCell>
            <TableCell>
              <Skeleton className="h-8 w-8" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function formatNumber(num: number): string {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + "M";
  }
  if (num >= 1000) {
    return (num / 1000).toFixed(1) + "K";
  }
  return num.toString();
}
