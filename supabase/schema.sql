-- Smart Clinic AI — Supabase / PostgreSQL Production Schema & RLS Policies
-- ==========================================================================
-- Run this migration inside your Supabase SQL Editor when migrating from the
-- built-in Express JSON repository (`server/store.ts`) to Supabase PostgreSQL.
-- NEVER place `SUPABASE_SERVICE_ROLE_KEY` in frontend (`VITE_*`) code.

create extension if not exists "pgcrypto";

-- Custom enums
create type user_role as enum ('patient', 'receptionist', 'doctor');
create type booking_status as enum (
  'Pending Verification',
  'Scheduled',
  'Verified',
  'Waiting',
  'Called',
  'In Consultation',
  'Completed',
  'Cancelled'
);
create type booking_source as enum ('web', 'voice', 'walk-in');
create type clinic_language as enum ('en', 'kn', 'hi');

-- 1. Doctors Directory (public metadata safe for patient booking dropdowns)
create table public.doctors (
  id text primary key,
  name text not null,
  department text not null check (department in ('General Medicine', 'Cardiology', 'Pediatrics', 'Orthopedics')),
  room text not null,
  qualification text not null,
  experience_years integer not null default 0 check (experience_years >= 0),
  avg_consult_minutes integer not null default 10 check (avg_consult_minutes > 0),
  available boolean not null default true,
  avatar_url text,
  initials text not null,
  accent_color text not null default '#0D7A75',
  languages text[] not null default array['en'],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Application Users / Role Claims (linked 1:1 with Supabase auth.users)
create table public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  login_id text unique not null,
  display_name text not null,
  role user_role not null default 'patient',
  phone text,
  doctor_id text references public.doctors(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint doctor_role_requires_id check (
    (role = 'doctor' and doctor_id is not null) or (role <> 'doctor')
  )
);

-- 3. Patient Profiles
create table public.patient_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  full_name text not null,
  phone text not null check (phone ~ '^[0-9]{10}$'),
  preferred_language clinic_language not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Appointments & Tokens
create sequence public.token_seq start 109;

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  token_number text unique not null default ('SC-' || nextval('public.token_seq')::text),
  patient_user_id uuid not null references public.users(id) on delete restrict,
  patient_name text not null,
  phone text not null check (phone ~ '^[0-9]{10}$'),
  language clinic_language not null default 'en',
  department text not null check (department in ('General Medicine', 'Cardiology', 'Pediatrics', 'Orthopedics')),
  preferred_doctor_id text references public.doctors(id) on delete set null,
  assigned_doctor_id text references public.doctors(id) on delete set null,
  preferred_date date,
  time_slot text,
  source booking_source not null default 'web',
  status booking_status not null default 'Pending Verification',
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  verified_by_user_id uuid references public.users(id) on delete set null,
  checked_in_at timestamptz,
  called_at timestamptz,
  consultation_started_at timestamptz,
  completed_at timestamptz,
  pharmacy_status text not null default 'none' check (pharmacy_status in ('none', 'processing', 'dispensed')),
  dispensed_at timestamptz,
  rejection_reason text,
  assignment_history jsonb not null default '[]'::jsonb,
  -- Hard database guard: unverified tokens can never hold an assigned doctor
  constraint unverified_cannot_be_assigned check (
    status <> 'Pending Verification' or assigned_doctor_id is null
  )
);

create index idx_appointments_patient on public.appointments(patient_user_id, created_at desc);
create index idx_appointments_doctor_status on public.appointments(assigned_doctor_id, status, created_at asc);
create index idx_appointments_phone_dept on public.appointments(phone, department, created_at desc);

-- 5. Queue Events History
create table public.queue_events (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.appointments(id) on delete cascade,
  token_number text not null,
  from_status booking_status,
  to_status booking_status not null,
  actor_user_id uuid not null references public.users(id) on delete restrict,
  actor_role user_role not null,
  note text not null default '',
  created_at timestamptz not null default now()
);

-- 6. Prescriptions (released_to_patient controls patient visibility)
create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid unique not null references public.appointments(id) on delete cascade,
  patient_user_id uuid not null references public.users(id) on delete restrict,
  doctor_id text not null references public.doctors(id) on delete restrict,
  diagnosis text not null,
  notes text not null default '',
  medicines jsonb not null default '[]'::jsonb,
  instructions text not null default '',
  follow_up_date date,
  released_to_patient boolean not null default false,
  recorded_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Immutable Audit Logs
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  timestamp timestamptz not null default now(),
  actor_user_id uuid references public.users(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  token_number text,
  detail text not null
);

-- Helper functions for RLS role lookups
create or replace function public.current_user_role()
returns user_role language sql stable security definer as $$
  select role from public.users where id = auth.uid();
$$;

create or replace function public.current_doctor_id()
returns text language sql stable security definer as $$
  select doctor_id from public.users where id = auth.uid();
$$;

-- Enable Row-Level Security on ALL tables
alter table public.doctors enable row level security;
alter table public.users enable row level security;
alter table public.patient_profiles enable row level security;
alter table public.appointments enable row level security;
alter table public.queue_events enable row level security;
alter table public.prescriptions enable row level security;
alter table public.audit_logs enable row level security;

-- Doctors: public read for booking UI; only receptionists may toggle availability
create policy "Public read doctor directory"
  on public.doctors for select using (true);

create policy "Receptionist update doctor availability"
  on public.doctors for update
  using (public.current_user_role() = 'receptionist')
  with check (public.current_user_role() = 'receptionist');

-- Users: users read own profile; receptionists read patient metadata (via backend)
create policy "Users read own account"
  on public.users for select
  using (id = auth.uid());

-- Patient profiles: owner only + receptionists for verification
create policy "Patients manage own profile"
  on public.patient_profiles for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Receptionists read profiles"
  on public.patient_profiles for select
  using (public.current_user_role() = 'receptionist');

-- Appointments: strict isolation per role
create policy "Patients read own appointments"
  on public.appointments for select
  using (patient_user_id = auth.uid());

create policy "Patients insert pending appointments"
  on public.appointments for insert
  with check (
    patient_user_id = auth.uid()
    and status = 'Pending Verification'
    and assigned_doctor_id is null
  );

create policy "Receptionists read and manage appointments"
  on public.appointments for all
  using (public.current_user_role() = 'receptionist')
  with check (public.current_user_role() = 'receptionist');

create policy "Doctors read assigned verified appointments"
  on public.appointments for select
  using (
    public.current_user_role() = 'doctor'
    and assigned_doctor_id = public.current_doctor_id()
    and status <> 'Pending Verification'
  );

create policy "Doctors update assigned verified appointments"
  on public.appointments for update
  using (
    public.current_user_role() = 'doctor'
    and assigned_doctor_id = public.current_doctor_id()
    and status in ('Waiting', 'Called', 'In Consultation')
  );

-- Prescriptions: patient reads ONLY released own records; doctor manages ONLY own patients
create policy "Patients read released own prescriptions"
  on public.prescriptions for select
  using (patient_user_id = auth.uid() and released_to_patient = true);

create policy "Doctors manage own patient prescriptions"
  on public.prescriptions for all
  using (
    public.current_user_role() = 'doctor'
    and doctor_id = public.current_doctor_id()
  )
  with check (
    public.current_user_role() = 'doctor'
    and doctor_id = public.current_doctor_id()
  );

-- Audit logs: staff read; insert only through server/service role
create policy "Receptionists read audit logs"
  on public.audit_logs for select
  using (public.current_user_role() = 'receptionist');
