alter table public.orders
  add column if not exists delivery_partner_accepted_at timestamptz;

create index if not exists orders_delivery_partner_accepted_at_idx
  on public.orders (delivery_partner_accepted_at);
