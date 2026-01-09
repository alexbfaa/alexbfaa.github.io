# FollowWatch

A production-ready web application for monitoring Twitter/X followers and following lists. Track changes over time and view relationships in chronological order.

## Features

- **Instant Lookup**: View followers or following for any Twitter/X account
- **Account Tracking**: Monitor accounts with configurable check intervals (5 min to daily)
- **Historical Data**: Track when relationships were first detected and when they changed
- **Chronological Ordering**: Option to skip the first 20 results on initial pages for better chronological accuracy
- **Background Polling**: Automated cron job to check tracked accounts on schedule

## Tech Stack

- **Framework**: Next.js 14+ (App Router)
- **Language**: TypeScript
- **Styling**: TailwindCSS + shadcn/ui components
- **Database**: PostgreSQL + Prisma ORM
- **API**: RapidAPI (twttrapi)

## Prerequisites

- Node.js 18+
- PostgreSQL database
- RapidAPI account with twttrapi subscription

## Getting Started

### 1. Clone and Install

```bash
git clone <repository-url>
cd followwatch
npm install
```

### 2. Environment Setup

Copy the example environment file and fill in your values:

```bash
cp .env.example .env
```

Configure the following variables:

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/followwatch?schema=public"

# RapidAPI Configuration
RAPIDAPI_KEY=your_rapidapi_key_here
RAPIDAPI_HOST=twttrapi.p.rapidapi.com
RAPIDAPI_BASE_URL=https://twttrapi.p.rapidapi.com

# Endpoint paths
FOLLOWERS_ENDPOINT_PATH=user-followers
FOLLOWING_ENDPOINT_PATH=user-followings

# Cron secret (for production security)
CRON_SECRET=your_secure_random_string
```

### 3. Database Setup

Generate Prisma client and push schema to database:

```bash
npm run db:generate
npm run db:push
```

For production, use migrations:

```bash
npm run db:migrate
```

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## API Probe Script

Before going live, run the probe script to verify API connectivity and response structure:

```bash
npm run probe -- <username>
# Example: npm run probe -- elonmusk
```

This will:
1. Fetch the first page of followers and following
2. Log the response structure and sample user data
3. Fetch a second page using the continuation token
4. Display a summary of findings

## Running Tests

```bash
# Run tests in watch mode
npm test

# Run tests once
npm run test:run
```

## Cron Setup

The polling endpoint needs to be called periodically to check tracked accounts.

### Local Development

Use a tool like `curl` or a cron simulator:

```bash
# Trigger poll manually
curl http://localhost:3000/api/cron/poll
```

### Production (Vercel)

Add a `vercel.json` cron configuration:

```json
{
  "crons": [
    {
      "path": "/api/cron/poll",
      "schedule": "*/5 * * * *"
    }
  ]
}
```

### Other Platforms

Use an external cron service like:
- **cron-job.org**: Free scheduled HTTP requests
- **Upstash QStash**: Serverless cron jobs
- **GitHub Actions**: Scheduled workflows

Example with `curl`:

```bash
# Every 5 minutes
*/5 * * * * curl -X POST "https://your-app.com/api/cron/poll" -H "Authorization: Bearer YOUR_CRON_SECRET"
```

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── accounts/         # Account management endpoints
│   │   ├── cron/poll/        # Polling cron handler
│   │   └── lookup/           # Instant lookup endpoint
│   ├── accounts/             # Tracked accounts pages
│   ├── track/                # Add account page
│   ├── layout.tsx            # Root layout
│   └── page.tsx              # Instant lookup (home)
├── components/
│   ├── layout/               # Sidebar, MainLayout
│   └── ui/                   # shadcn/ui components
├── lib/
│   ├── pagination.ts         # Pagination helper with skip-first-20
│   ├── prisma.ts             # Prisma client singleton
│   ├── rapidapiClient.ts     # RapidAPI adapter
│   └── utils.ts              # Utility functions
├── __tests__/                # Unit tests
└── ...
scripts/
└── probeRapidApi.ts          # API probe script
prisma/
└── schema.prisma             # Database schema
```

## Data Model

### TrackedAccount
- Stores account information and polling schedule
- Includes resume tokens for interrupted fetches

### RelationshipEdge
- Records follower/following relationships
- Tracks `firstSeenAt` and `lastSeenAt` timestamps
- `isActive` flag indicates current relationship status

### PollRun
- Logs each polling operation
- Records success/failure and counts

## API Quirk: Skip First 20

The RapidAPI endpoint returns the first ~20 results of the initial page in a non-chronological order. To get better chronological ordering:

1. Enable "Strict chronological" mode (default: ON)
2. This skips the first 20 results only on the first page
3. Subsequent pages are returned in full

You can toggle this behavior in the UI.

## Rate Limiting

- **Instant Lookup**: 10 requests per minute per IP (in-memory)
- **Cron Polling**: Backs off for 15 minutes on 429 responses
- **Concurrent Polls**: Max 3 accounts per cron run

## Security

- API keys are never exposed to the client
- Username validation prevents injection
- Cron endpoint secured with `CRON_SECRET` header
- Per-IP rate limiting on public endpoints

## Deployment

### Vercel (Recommended)

1. Push to GitHub
2. Import project in Vercel
3. Set environment variables
4. Deploy

### Docker

```dockerfile
# Dockerfile example
FROM node:18-alpine
WORKDIR /app
COPY . .
RUN npm ci
RUN npm run build
RUN npm run db:generate
CMD ["npm", "start"]
```

### Other Platforms

Works with any Node.js hosting that supports:
- Next.js 14+
- PostgreSQL connection
- Environment variables

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests
5. Submit a pull request

## License

MIT
