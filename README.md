# FleetFlow — Enterprise Logistics & Fleet Management Platform

FleetFlow is a production-ready, full-stack logistics and fleet management SaaS built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Shadcn/UI**, **Recharts**, **PostgreSQL**, **Prisma ORM**, **Redis**, **Socket.IO**, and **Leaflet / OpenStreetMap**.

## Key Features

- **Role-Based Access Control (5 Roles):** Super Admin, Administrator, Fleet Manager, Driver, and Customer with HTTP-only JWT sessions (`jose`), bcrypt password hashing, protected Next.js middleware, and strict API ownership guards.
- **Executive Admin Dashboard:** Live PostgreSQL metrics, date range filters, revenue & delivery performance charts (Recharts), warehouse capacity progress bars, and recent activity feed.
- **Shipment Management (Full CRUD):** Create, edit, delete, search, filter, paginate, generate unique tracking IDs (`FF-YYYY-XXXXXX`), assign drivers & vehicles, and progress through the full delivery lifecycle.
- **Real-Time Fleet Tracking:** Interactive OpenStreetMap / Leaflet map with live Socket.IO updates, pickup/destination markers, polylines, ETA telemetry, and a clearly labeled **Simulated GPS** mode when no hardware GPS provider is connected.
- **Driver Management & Mobile Driver Portal:** Manage licenses, expiry warnings, performance ratings, vehicle assignments, and give drivers a responsive mobile-first dashboard to manage their assigned deliveries and availability.
- **Vehicle & Maintenance Management:** Fleet registry with capacities, fuel types, status tracking, and preventive maintenance logs.
- **Route Management:** Corridor visualization on OpenStreetMap with auto-calculated Haversine distance and estimated travel duration.
- **Warehouse & Inventory Management:** Track hub occupancy, incoming/outgoing shipments, SKU stock quantities, and low-stock alerts.
- **Customer Portal:** Isolated customer workspace to request shipments, track only their own orders, view history, and submit feedback.
- **Analytics & Reports:** Monthly shipment volume, delivery success rate, driver performance, warehouse performance, and one-click CSV report exports.
- **Redis Caching + Graceful Fallback:** Uses `REDIS_URL` via `ioredis` when available, and automatically falls back to an in-memory TTL cache in local environments without Redis.

## Tech Stack

- **Frontend:** Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS, Radix/Shadcn UI, Lucide React, Recharts, Leaflet
- **Backend:** Next.js API Routes, Custom Node.js HTTP server (`server.ts`) with Socket.IO, Zod validation
- **Database:** PostgreSQL + Prisma ORM (13 relational models)
- **Caching / Real-Time:** Redis (`ioredis`) + Socket.IO
- **Auth & Security:** `jose` JWT, `bcryptjs` (cost 12), HTTP-only cookies, SHA-256 hashed password reset tokens

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and set your PostgreSQL `DATABASE_URL` and a strong `JWT_SECRET`.
   ```bash
   cp .env.example .env
   ```

3. **Generate Prisma client, push schema, and seed realistic data:**
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```

4. **Start the full-stack server (Next.js + Socket.IO):**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Seeded Accounts

All seeded accounts share the default password: `Password@123` (override via `SEED_DEFAULT_PASSWORD` before seeding).

| Role | Email |
| :--- | :--- |
| Super Admin | `superadmin@fleetflow.io` |
| Administrator | `admin@fleetflow.io` |
| Fleet Manager | `manager@fleetflow.io` |
| Driver | `driver1@fleetflow.io` (also `driver2`–`driver5`) |
| Customer | `customer@fleetflow.io` (also `customer2`, `customer3`) |

## Available Scripts

- `npm run dev` — Starts Next.js + Socket.IO custom server with hot reload (`tsx watch server.ts`)
- `npm run build` — Generates Prisma client, builds Next.js production bundle, and compiles `server.ts`
- `npm run start` — Runs production server (`node dist/server.js`)
- `npm run typecheck` — Runs strict TypeScript validation
- `npm run db:migrate` — Creates/applies Prisma migrations in dev
- `npm run db:seed` — Seeds realistic PostgreSQL sample data

## Simulated GPS Notice

When physical GPS hardware or an external telematics API is not configured, FleetFlow provides an optional server-side GPS simulator (`ENABLE_GPS_SIMULATION="true"`). Every simulated tracking record is explicitly stored with `isSimulated: true` and clearly badged **Simulated GPS** in the tracking UI, shipment timeline, and map popups.

## Render Deployment

A complete Render Blueprint is included in [`render.yaml`](./render.yaml) provisioning:
1. Web Service (`fleetflow-web`) with health check `/api/health`
2. Managed PostgreSQL (`fleetflow-postgres`)
3. Managed Redis (`fleetflow-redis`)

After deploying, set `NEXT_PUBLIC_APP_URL` to your Render service URL and run `npm run db:seed` once from the Render Shell if you want initial demo data.
