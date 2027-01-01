-- Apna Dukan: allow the agreed Accepted -> Delivered flow.
-- Admin confirms payment at the same time as marking the order Delivered.
create or replace function public.guard_order_status_progress()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_old text := lower(replace(replace(trim(coalesce(old.order_status, '')), '_', ' '), '-', ' '));
  v_new text := lower(replace(replace(trim(coalesce(new.order_status, '')), '_', ' '), '-', ' '));
  v_old_rank integer;
  v_new_rank integer;
begin
  if v_new = v_old then
    return new;
  end if;

  if v_new = 'cancelled' then
    return new;
  end if;

  -- The current business flow intentionally has no Pickup / Out for Delivery steps.
  if v_old = 'accepted' and v_new = 'delivered' then
    return new;
  end if;

  v_old_rank := case v_old
    when '' then 0
    when 'pending' then 0
    when 'accepted' then 1
    when 'picked up' then 2
    when 'out for delivery' then 3
    when 'delivered' then 4
    else null
  end;

  v_new_rank := case v_new
    when 'pending' then 0
    when 'accepted' then 1
    when 'picked up' then 2
    when 'out for delivery' then 3
    when 'delivered' then 4
    else null
  end;

  if v_old_rank is null or v_new_rank is null then
    raise exception 'Invalid order status transition: % -> %', old.order_status, new.order_status;
  end if;

  if v_new_rank < v_old_rank then
    raise exception 'Order status cannot move backwards: % -> %', old.order_status, new.order_status;
  end if;

  if v_new_rank > v_old_rank + 1 then
    raise exception 'Order status cannot skip a step: % -> %', old.order_status, new.order_status;
  end if;

  return new;
end;
$$;
