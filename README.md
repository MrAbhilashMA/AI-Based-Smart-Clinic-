# Smart Clinic AI — Three Separate, Interconnected Portals

Smart Clinic AI is now upgraded to a full-stack **React + TypeScript + Vite + Express** application with **three strictly separated portal websites** sharing a single server-side backend, role-based access control (RBAC), and atomic persistent repository (`data/clinic-db.json`), plus a production-ready **Supabase PostgreSQL schema with Row-Level Security** (`supabase/schema.sql`).

## Separate Portal URLs

| Portal | URL Path | Visibility |
| --- | --- | --- |
| **Public Clinic Website** | `/` | Patient-facing landing page with scroll-driven 3D clinic walkthrough, services, live doctors directory (`GET /api/doctors/public`), date/time-slot booking, about, and contact. Contains **zero** staff links. |
| **Patient Portal** | `/patient` (and `/patient/voice`) | Dedicated **Patient Login & Registration ONLY**, collapsible sidebar dashboard, slot & voice booking, queue tracking, and released prescriptions. |
| **Receptionist Portal** | `/reception` | Direct URL access only. Dedicated front-desk login, collapsible sidebar console, walk-in registration (`POST /api/reception/walk-in`), verification, and doctor assignment. |
| **Doctor Portal** | `/doctor` | Direct URL access only. Dedicated doctor login, collapsible sidebar workspace, and strictly assigned verified queue with prescription release & print preview. |

## Quick Start (Local Development)

```bash
npm install
npm run dev
```

The server listens on `http://localhost:3000` (Express mounts Vite middleware in dev mode).

Type-check and build for production:

```bash
npm run lint
npm run build
NODE_ENV=production node server.ts
```

## Authentication & Demo Account Setup

All passwords are hashed on the server using **Node `crypto.scryptSync` + per-user random salt** and verified with `crypto.timingSafeEqual`. Sessions use **HMAC-SHA256 signed `Authorization: Bearer` tokens** held strictly in browser memory (never stored in `localStorage` or `sessionStorage`).

- **Patients**: Register a new account right on `/patient` (server enforces `role: 'patient'`), or click the seeded demo patient ID (`aditi@demo.clinic`) to set a first-run password.
- **Receptionist (`/reception`)**: First-run setup flow lets you set a password for `reception@demo.clinic` (locks setup once claimed), or pre-configure `DEMO_RECEPTION_PASSWORD` in `.env`.
- **Doctors (`/doctor`)**: First-run setup flow supports:
  - `dr.priya@demo.clinic` (General Medicine)
  - `dr.rohan@demo.clinic` (Cardiology)
  - `dr.ananya@demo.clinic` (Pediatrics)
  - `dr.vikram@demo.clinic` (Orthopedics — initially unavailable)
  Or pre-configure `DEMO_DOCTOR_PASSWORD` in `.env`.

> **Important Security Note**: For production deployment, replace the local JSON repository with Supabase Auth / PostgreSQL (`supabase/schema.sql`), configure HTTPS, set strong secrets in server environment variables, and never expose `SUPABASE_SERVICE_ROLE_KEY` to browser code.

## Independent Subdomain Deployment

Each portal can be built and deployed on its own domain/subdomain while connecting to the same backend API:

```bash
# Patient site (e.g., https://patient.clinic.example)
VITE_PORTAL_MODE=patient VITE_API_BASE_URL=https://api.clinic.example npm run build

# Receptionist site (e.g., https://reception.clinic.example)
VITE_PORTAL_MODE=reception VITE_API_BASE_URL=https://api.clinic.example npm run build

# Doctor site (e.g., https://doctor.clinic.example)
VITE_PORTAL_MODE=doctor VITE_API_BASE_URL=https://api.clinic.example npm run build
```

On the Express backend, set:

```bash
ALLOWED_ORIGINS=https://patient.clinic.example,https://reception.clinic.example,https://doctor.clinic.example
```

When `VITE_PORTAL_MODE=patient`, navigating manually to `/reception` or `/doctor` returns a clean 404 — no staff UI is exposed in that deployment.

## Database & Supabase Migration (`supabase/schema.sql`)

The repository includes a complete PostgreSQL schema with tables, constraints, indexes, and strict **Row-Level Security (RLS)** policies for:
- `doctors`
- `users` (explicit role enum: `patient | receptionist | doctor`)
- `patient_profiles`
- `appointments` (with DB check constraint preventing unverified bookings from having an assigned doctor)
- `queue_events`
- `prescriptions` (with `released_to_patient` visibility control)
- `audit_logs`

## What Works Now vs. What Needs External Setup

**Working Right Now**
- Strict URL isolation across `/patient`, `/reception`, and `/doctor` with zero staff leaks in Patient UI.
- Real Express backend API with server-side `scrypt` password hashing, signed Bearer sessions, revocation on logout, and strict RBAC on every `/api/*` endpoint.
- Shared persistent server storage (`data/clinic-db.json`) so changes synchronize across tabs, portals, and refreshes (`GET`/`POST`/`PATCH` polling).
- Duplicate booking warnings, immutable audit logs (actor + timestamp), unavailable doctor assignment blocks, doctor ownership enforcement, and prescription release toggle + printable preview.
- Voice booking in English (`en-IN`), Kannada (`kn-IN`), and Hindi (`hi-IN`) using Web Speech API + `speechSynthesis` with manual controls and digit-by-digit phone confirmation.

**Requires External Configuration**
- **Supabase PostgreSQL & Auth**: Run `supabase/schema.sql` and wire `server/store.ts` to Supabase/Postgres queries using server-side env vars.
- **Real ML Wait-Time Prediction**: `server/waitTimeEstimator.ts` currently runs an explicit arithmetic baseline (`patientsAhead × assumedAvgConsultMinutes`). Point it to a trained model endpoint via `ML_WAIT_PREDICTION_URL` when ready.
- **WhatsApp / SMS Notifications**: Not connected in this prototype.
