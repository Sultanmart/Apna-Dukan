create table if not exists public.delivery_cash_deposits (
  id uuid primary key default gen_random_uuid(),
  partner_user_id uuid not null,
  amount numeric(12,2) not null check (amount > 0),
  deposit_date date not null default current_date,
  note text,
  created_by text not null,
  created_at timestamptz not null default now()
);
create index if not exists delivery_cash_deposits_partner_date_idx
  on public.delivery_cash_deposits (partner_user_id, deposit_date desc);
alter table public.delivery_cash_deposits enable row level security;
