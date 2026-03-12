# Ghettobird - Columbus Police Helicopter Tracker

Real-time tracking of Columbus Police Department helicopters with proximity alerts.

## Features

- **Live Tracking**: Monitor all 6 CPD helicopters (N551CP, N552CP, N553CP, N556CP, N557CP, N559CP)
- **Proximity Alerts**: Get notified when aircraft enter your radius (up to 30 miles)
- **Flight Paths**: Track selected aircraft movements over time
- **Map View**: Interactive map with aircraft positions
- **Rate Limited**: Respects OpenSky API limits with exponential backoff

## Tech Stack

- Next.js 16 + TypeScript
- React Query for data fetching
- Leaflet for maps
- OpenSky Network API for ADS-B data
- shadcn/ui components

## Setup

1. Clone and install:
```bash
bun install
```

2. Create `.env.local` with OpenSky credentials (optional, increases API limits):
```
OPENSKY_CLIENT_ID="your-client-id"
OPENSKY_CLIENT_SECRET="your-client-secret"
```

3. Run:
```bash
bun dev
```

## API Rate Limits

- Anonymous: 400 credits/day (~1 request/minute)
- Authenticated: 4000 credits/day (~2.7 requests/minute)
- The app caches for 60 seconds and uses exponential backoff

## Credits

- ADS-B data from [OpenSky Network](https://opensky-network.org)
- Aircraft registry from FAA
