-- Resolve legacy order item identifiers (Sheet ID/SKU/barcode) to the canonical
-- catalog_items row. Name fallback is allowed only when it is unambiguous.
create or replace function public.resolve_inventory_product(
  p_product_id text,
  p_product_name text
) returns setof public.catalog_items
language plpgsql
security definer
set search_path = public
as $$
declare
  v_matches integer;
begin
  return query
    select c.*
    from public.catalog_items c
    where c.id::text = p_product_id
       or c.data->>'external_id' = p_product_id
       or c.data->>'sku' = p_product_id
       or c.data->>'id' = p_product_id
       or c.data->>'product_id' = p_product_id
       or c.data->>'barcode' = p_product_id
    order by (c.id::text = p_product_id) desc
    limit 1;
  if found then return; end if;

  if nullif(trim(p_product_name), '') is null then return; end if;
  select count(*) into v_matches
  from public.catalog_items c
  where c.type = 'product'
    and lower(trim(coalesce(c.data->>'name',''))) = lower(trim(p_product_name));

  if v_matches > 1 then
    raise exception 'Product identifier % did not match and product name % is ambiguous. Update the product SKU/ID in Admin Catalog.', p_product_id, p_product_name;
  end if;
  if v_matches = 1 then
    return query
      select c.* from public.catalog_items c
      where c.type = 'product'
        and lower(trim(coalesce(c.data->>'name',''))) = lower(trim(p_product_name))
      limit 1;
  end if;
end;
$$;

create or replace function public.set_order_status_with_inventory(
  p_order_id text,
  p_new_status text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_item jsonb;
  v_product public.catalog_items%rowtype;
  v_product_key text;
  v_product_name text;
  v_qty numeric;
  v_stock numeric;
  v_action text := 'none';
begin
  if p_new_status not in ('pending', 'Accepted', 'Picked Up', 'Out for Delivery', 'Delivered', 'Cancelled') then
    raise exception 'Invalid order status';
  end if;

  select * into v_order from public.orders where id::text = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;

  if p_new_status = 'Cancelled' then
    if coalesce(v_order.inventory_deducted, false)
       and not coalesce(v_order.inventory_restored, false) then
      for v_item in select value from jsonb_array_elements(coalesce(v_order.items, '[]'::jsonb))
      loop
        if coalesce((v_item->>'is_free_gift')::boolean, false)
           or coalesce(v_item->>'product_id', '') = 'free-gift' then continue; end if;
        v_product_key := coalesce(v_item->>'product_id', v_item->>'sku', v_item->>'id', '');
        v_product_name := coalesce(v_item->>'name', '');
        v_qty := coalesce(nullif(v_item->>'quantity', '')::numeric, 0);
        if v_qty <= 0 then continue; end if;

        select * into v_product from public.resolve_inventory_product(v_product_key, v_product_name) limit 1;
        if not found then raise exception 'Cannot restore stock: product % (%) not found in Admin Catalog', v_product_key, v_product_name; end if;
        v_stock := coalesce(nullif(v_product.data->>'stock', '')::numeric, 0);

        update public.catalog_items
          set data = coalesce(data, '{}'::jsonb) || jsonb_build_object('stock', v_stock + v_qty),
              updated_at = now()
          where id = v_product.id;
        insert into public.inventory_movements
          (order_id, product_id, product_name, movement_type, quantity, stock_before, stock_after)
        values (p_order_id, v_product_key, coalesce(v_product_name, ''), 'restore', v_qty, v_stock, v_stock + v_qty);
      end loop;

      update public.orders set order_status = p_new_status,
        inventory_deducted = false, inventory_restored = true
      where id::text = p_order_id;
      v_action := 'restored';
    else
      update public.orders set order_status = p_new_status where id::text = p_order_id;
    end if;
  else
    if p_new_status in ('Accepted', 'Picked Up', 'Out for Delivery', 'Delivered')
       and not coalesce(v_order.inventory_deducted, false) then
      for v_item in select value from jsonb_array_elements(coalesce(v_order.items, '[]'::jsonb))
      loop
        if coalesce((v_item->>'is_free_gift')::boolean, false)
           or coalesce(v_item->>'product_id', '') = 'free-gift' then continue; end if;
        v_product_key := coalesce(v_item->>'product_id', v_item->>'sku', v_item->>'id', '');
        v_product_name := coalesce(v_item->>'name', '');
        v_qty := coalesce(nullif(v_item->>'quantity', '')::numeric, 0);
        if v_qty <= 0 then raise exception 'Invalid quantity for product %', v_product_key; end if;

        select * into v_product from public.resolve_inventory_product(v_product_key, v_product_name) limit 1;
        if not found then raise exception 'Cannot deduct stock: product % (%) not found in Admin Catalog', v_product_key, v_product_name; end if;
        v_stock := coalesce(nullif(v_product.data->>'stock', '')::numeric, 0);
        if v_stock < v_qty then
          raise exception 'Insufficient stock for % (available %, required %)', coalesce(v_product_name, v_product_key), v_stock, v_qty;
        end if;

        update public.catalog_items
          set data = coalesce(data, '{}'::jsonb) || jsonb_build_object('stock', v_stock - v_qty),
              updated_at = now()
          where id = v_product.id;
        insert into public.inventory_movements
          (order_id, product_id, product_name, movement_type, quantity, stock_before, stock_after)
        values (p_order_id, v_product_key, coalesce(v_product_name, ''), 'deduct', v_qty, v_stock, v_stock - v_qty);
      end loop;

      update public.orders set order_status = p_new_status,
        inventory_deducted = true, inventory_restored = false
      where id::text = p_order_id;
      v_action := 'deducted';
    else
      update public.orders set order_status = p_new_status where id::text = p_order_id;
    end if;
  end if;

  return jsonb_build_object('success', true, 'inventory_action', v_action);
end;
$$;

revoke all on function public.resolve_inventory_product(text, text) from public, anon, authenticated;
revoke all on function public.set_order_status_with_inventory(text, text) from public, anon, authenticated;
grant execute on function public.set_order_status_with_inventory(text, text) to service_role;
