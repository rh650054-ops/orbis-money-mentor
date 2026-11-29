-- VANT Financial Core (29/11/2026): production tables the core reads that the chain did not need yet.
create table if not exists public.personal_expenses (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, category text, name text,
  amount numeric, type text, icon text, color text, date date, notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
alter table public.personal_expenses enable row level security;

-- Raio-X category catalogue (same rows as 20260929_extrato_raio_x_v1.sql), for the Financial Core's categories
create table if not exists public.extrato_categorias (
  slug text primary key, rotulo text not null, icone text not null,
  esfera_padrao text not null check (esfera_padrao in ('corre','pessoal')), tipo text not null check (tipo in ('saida','entrada')), ordem int not null default 100);
insert into public.extrato_categorias (slug, rotulo, icone, esfera_padrao, tipo, ordem) values
  ('mercadoria', 'Mercadoria', '📦', 'corre', 'saida', 1), ('onibus', 'Ônibus / passagem', '🚌', 'corre', 'saida', 3),
  ('combustivel', 'Combustível', '⛽', 'corre', 'saida', 4), ('transporte_app', 'Transporte por app', '🚗', 'pessoal', 'saida', 10),
  ('delivery', 'Delivery', '🍔', 'pessoal', 'saida', 11), ('restaurante', 'Bares e lanches', '🍽️', 'pessoal', 'saida', 12)
on conflict (slug) do nothing;
