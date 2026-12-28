-- Patrocinadores da Copa Santa Luzia
create table if not exists public.sponsors (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  tier text not null default 'oficial' check (tier in ('master','oficial','apoio')),
  logo_url text,
  website text,
  instagram text,
  whatsapp text,
  description text,
  sort_order int not null default 10,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.sponsors enable row level security;
drop policy if exists "public read sponsors" on public.sponsors;
create policy "public read sponsors" on public.sponsors for select to anon, authenticated using (active = true);
drop policy if exists "admin manage sponsors" on public.sponsors;
create policy "admin manage sponsors" on public.sponsors for all to authenticated
using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');
create index if not exists sponsors_active_tier_order_idx on public.sponsors (active, tier, sort_order);
