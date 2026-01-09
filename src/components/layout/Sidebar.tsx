"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Search, UserPlus, Users, Eye } from "lucide-react";

const navItems = [
  {
    href: "/",
    label: "Instant Lookup",
    icon: Search,
  },
  {
    href: "/track",
    label: "Add Account to Track",
    icon: UserPlus,
  },
  {
    href: "/accounts",
    label: "Tracked Accounts",
    icon: Users,
  },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-64 min-h-screen border-r bg-card">
      <div className="p-6">
        <Link href="/" className="flex items-center gap-2">
          <Eye className="h-6 w-6" />
          <span className="font-bold text-xl">FollowWatch</span>
        </Link>
      </div>

      <nav className="px-3">
        <ul className="space-y-1">
          {navItems.map((item) => {
            const isActive = pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(item.href));
            const Icon = item.icon;

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="absolute bottom-4 left-0 right-0 px-6">
        <p className="text-xs text-muted-foreground text-center">
          FollowWatch v1.0
        </p>
      </div>
    </aside>
  );
}
