-- VANT Financial Core (29/11/2026): production tables the core reads that the chain did not need yet.
create table if not exists public.personal_expenses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, category text, name text,
  amount numeric, type text, icon text, color text, date date, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.personal_expenses enable row level security;
