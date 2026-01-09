import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { validateUsername } from "@/lib/rapidapiClient";
import { addMinutes } from "date-fns";

export async function GET() {
  try {
    const accounts = await prisma.trackedAccount.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: {
            edges: true,
          },
        },
      },
    });

    return NextResponse.json({ accounts });
  } catch (error) {
    console.error("Error fetching accounts:", error);
    return NextResponse.json(
      { error: "Failed to fetch accounts" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { username, intervalMinutes } = body;

    // Validate username
    const validation = validateUsername(username || "");
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    // Validate interval
    const validIntervals = [5, 10, 30, 60, 360, 1440];
    if (!validIntervals.includes(intervalMinutes)) {
      return NextResponse.json(
        { error: "Invalid interval. Choose from: 5, 10, 30, 60, 360, 1440" },
        { status: 400 }
      );
    }

    // Check if account already exists
    const existing = await prisma.trackedAccount.findUnique({
      where: { username: validation.normalized },
    });

    if (existing) {
      return NextResponse.json(
        { error: "This account is already being tracked" },
        { status: 409 }
      );
    }

    // Create account
    const now = new Date();
    const account = await prisma.trackedAccount.create({
      data: {
        username: validation.normalized!,
        intervalMinutes,
        nextDueAt: now, // Will be updated after baseline fetch
        createdAt: now,
      },
    });

    return NextResponse.json({ id: account.id, username: account.username });
  } catch (error) {
    console.error("Error creating account:", error);
    return NextResponse.json(
      { error: "Failed to create account" },
      { status: 500 }
    );
  }
}
