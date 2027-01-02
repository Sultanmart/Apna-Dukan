-- Manual stock changes are atomic and recorded in inventory history.
alter table public.inventory_movements
  drop constraint if exists inventory_movements_movement_type_check;

alter table public.inventory_movements
  add constraint inventory_movements_movement_type_check
  check (movement_type in ('deduct', 'restore', 'adjustment_in', 'adjustment_out'));

alter table public.inventory_movements
  add column if not exists note text not null default '';

create or replace function public.admin_adjust_product_stock(
  p_product_id text,
  p_delta numeric,
  p_note text default 'Manual stock update'
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product public.catalog_items%rowtype;
  v_stock numeric;
  v_after numeric;
begin
  if p_delta is null or p_delta = 0 or abs(p_delta) > 100000 then
    raise exception 'Invalid stock adjustment quantity';
  end if;

  select * into v_product
  from public.catalog_items
  where type = 'product'
    and (id::text = p_product_id
      or data->>'external_id' = p_product_id
      or data->>'sku' = p_product_id
      or data->>'barcode' = p_product_id)
  order by (id::text = p_product_id) desc
  limit 1
  for update;

  if not found then raise exception 'Product not found in Admin Catalog'; end if;
  v_stock := coalesce(nullif(v_product.data->>'stock', '')::numeric, 0);
  v_after := v_stock + p_delta;
  if v_after < 0 then raise exception 'Stock cannot be negative. Current stock: %', v_stock; end if;

  update public.catalog_items
  set data = coalesce(data, '{}'::jsonb) || jsonb_build_object('stock', v_after),
      updated_at = now()
  where id = v_product.id;

  insert into public.inventory_movements
    (order_id, product_id, product_name, movement_type, quantity, stock_before, stock_after, note)
  values
    ('MANUAL', coalesce(v_product.data->>'sku', v_product.data->>'external_id', v_product.id::text),
     coalesce(v_product.data->>'name', ''), case when p_delta > 0 then 'adjustment_in' else 'adjustment_out' end,
     abs(p_delta), v_stock, v_after, coalesce(nullif(trim(p_note), ''), 'Manual stock update'));

  return jsonb_build_object('success', true, 'stock_before', v_stock, 'stock_after', v_after);
end;
$$;

revoke all on function public.admin_adjust_product_stock(text, numeric, text) from public, anon, authenticated;
grant execute on function public.admin_adjust_product_stock(text, numeric, text) to service_role;
