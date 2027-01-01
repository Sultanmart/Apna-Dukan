alter table public.orders add column if not exists delivered_at timestamptz;

create index if not exists orders_delivery_partner_delivered_at_idx
on public.orders (delivery_partner_id, delivered_at);
