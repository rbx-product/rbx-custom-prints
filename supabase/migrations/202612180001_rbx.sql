begin;

create table public.user_roles (
  user_id uuid references auth.users on delete cascade,
  role text not null check (role in ('admin')),
  primary key (user_id,role)
);
create table public.customer_profiles (
  user_id uuid primary key references auth.users on delete cascade,
  full_name text not null default '' check (length(full_name)<=100),
  phone text not null default '' check (phone='' or phone ~ '^[6-9][0-9]{9}$')
);
create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  recipient text not null check (length(recipient) between 1 and 100),
  address text not null check (length(address) between 1 and 300),
  city text not null check (length(city) between 1 and 80),
  state text not null check (length(state) between 1 and 80),
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$')
);
create index addresses_user_idx on public.addresses(user_id);
create table public.products (
  id text primary key check (id ~ '^[a-z0-9-]+$'),
  data jsonb not null check (jsonb_typeof(data)='object' and data->>'id'=id),
  active boolean not null default true,
  position integer not null default 0
);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products on delete cascade,
  colour text not null,
  size text not null,
  unique(product_id,colour,size)
);
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id text not null references public.products on delete cascade,
  object_path text not null,
  alt text not null,
  position integer not null default 0
);
create table public.print_areas (
  id text primary key,
  width_cm numeric(6,2) not null check(width_cm>0),
  height_cm numeric(6,2) not null check(height_cm>0),
  price_paise integer not null check(price_paise>=0),
  back_price_paise integer not null check(back_price_paise>=0)
);
insert into public.print_areas values ('chest',10,10,5000,10000),('a4',21,29.7,15000,12500),('a3',29.7,42,20000,15000);
create table public.pricing_rules (
  id boolean primary key default true check(id),
  settings jsonb not null default '{}'
);
insert into public.pricing_rules default values;
create table public.saved_designs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  design jsonb not null,
  updated_at timestamptz not null default now()
);
create index saved_designs_user_idx on public.saved_designs(user_id);
create table public.shopping_carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references auth.users on delete cascade
);
create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.shopping_carts on delete cascade,
  design_id uuid references public.saved_designs on delete set null,
  quantity integer not null check(quantity>0)
);
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete set null,
  token_hash text not null check(length(token_hash)=64),
  status smallint not null default 0 check(status between 0 and 9),
  paid boolean not null default false,
  total integer not null check(total>0),
  customer jsonb not null,
  items jsonb not null,
  quote jsonb not null,
  provider_order text unique,
  shipment jsonb not null default '{}',
  history jsonb not null default jsonb_build_array(jsonb_build_object('status',0,'at',now())),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);
create index orders_user_idx on public.orders(user_id,created_at desc);
create index orders_status_idx on public.orders(status,created_at desc);
create index orders_paid_idx on public.orders(paid_at) where paid;
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  line_no integer not null check(line_no>=0),
  product_id text references public.products on delete set null,
  configuration jsonb not null,
  line_total integer not null check(line_total>=0),
  unique(order_id,line_no)
);
create table public.design_assets (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders on delete cascade,
  saved_design_id uuid references public.saved_designs on delete cascade,
  object_path text not null unique,
  kind text not null,
  check ((order_id is null)<>(saved_design_id is null))
);
create index design_assets_order_idx on public.design_assets(order_id);
create table public.payments (
  provider_id text primary key,
  order_id uuid not null unique references public.orders on delete restrict,
  amount integer not null check(amount>0),
  captured_at timestamptz not null default now()
);
create table public.shipments (
  order_id uuid primary key references public.orders on delete cascade,
  courier text not null,
  tracking text not null
);
create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders on delete cascade,
  status smallint not null check(status between 0 and 9),
  note text not null default '',
  actor uuid references auth.users on delete set null,
  created_at timestamptz not null default now()
);
create index order_status_history_order_idx on public.order_status_history(order_id,created_at);
create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  variant_id uuid unique references public.product_variants on delete restrict,
  on_hand integer not null default 0 check(on_hand>=0)
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  inventory_id uuid not null references public.inventory on delete restrict,
  delta integer not null check(delta<>0),
  reason text not null,
  created_at timestamptz not null default now()
);
create index stock_movements_inventory_idx on public.stock_movements(inventory_id,created_at);
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  contact jsonb not null default '{}'
);
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid references public.suppliers on delete restrict,
  amount integer not null check(amount>=0),
  items jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category text not null,
  amount integer not null check(amount>0),
  notes text not null default '',
  created_at timestamptz not null default now()
);
create table public.bulk_enquiries (
  id uuid primary key default gen_random_uuid(),
  details jsonb not null,
  attachment text,
  status text not null default 'new' check(status in ('new','quoted','approved','declined')),
  quote jsonb,
  created_at timestamptz not null default now()
);
create table public.quotations (
  enquiry_id uuid primary key references public.bulk_enquiries on delete cascade,
  amount integer not null check(amount>=0),
  advance integer not null default 0 check(advance between 0 and amount),
  notes text not null default ''
);
create table public.coupons (
  code text primary key,
  discount_bps integer not null check(discount_bps between 1 and 10000),
  expires_at timestamptz,
  active boolean not null default true
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders on delete cascade,
  kind text not null,
  payload jsonb not null,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor uuid references auth.users on delete set null,
  action text not null,
  subject text not null,
  created_at timestamptz not null default now()
);
create index audit_date_idx on public.audit_logs(created_at desc);

do $$
declare relation text;
begin
  foreach relation in array array['user_roles','customer_profiles','addresses','products','product_variants','product_images','print_areas','pricing_rules','saved_designs','shopping_carts','cart_items','orders','order_items','design_assets','payments','shipments','order_status_history','inventory','stock_movements','suppliers','purchases','expenses','bulk_enquiries','quotations','coupons','notifications','audit_logs']
  loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public, anon, authenticated',relation);
    execute format('grant all on public.%I to service_role',relation);
  end loop;
end $$;
grant select,insert,update on public.customer_profiles to authenticated;
grant select,insert,update,delete on public.addresses to authenticated;
create policy own_profile on public.customer_profiles for all to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create policy own_addresses on public.addresses for all to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);

insert into storage.buckets (id,name,public,file_size_limit)
values ('artwork','artwork',false,12582912)
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit;

create function public.create_rbx_order(owner_id uuid, tracking_hash text, amount integer, details jsonb, configurations jsonb, totals jsonb)
returns uuid language plpgsql set search_path = '' as $$
declare order_id uuid;
begin
  insert into public.orders(user_id,token_hash,total,customer,items,quote)
  values (owner_id,tracking_hash,amount,details,configurations,totals) returning id into order_id;
  insert into public.order_items(order_id,line_no,product_id,configuration,line_total)
  select order_id,(i.ordinality-1)::integer,i.item->>'productId',i.item,(totals->'lines'->((i.ordinality-1)::integer)->>'total')::integer
  from jsonb_array_elements(configurations) with ordinality as i(item,ordinality);
  insert into public.order_status_history(order_id,status) values(order_id,0);
  return order_id;
end $$;

create function public.record_rbx_capture(gateway_order text, gateway_payment text, amount_paise integer)
returns boolean language plpgsql set search_path = '' as $$
declare target public.orders;
begin
  select * into target from public.orders where provider_order=gateway_order for update;
  if not found or target.total<>amount_paise then return false; end if;
  if target.paid then
    return exists (select 1 from public.payments where provider_id=gateway_payment and order_id=target.id);
  end if;
  insert into public.payments(provider_id,order_id,amount) values(gateway_payment,target.id,amount_paise);
  update public.orders set paid=true,paid_at=now(),status=case when status=9 then 9 else 1 end,
    history=history || jsonb_build_array(jsonb_build_object('status',1,'at',now()))
    where id=target.id;
  insert into public.order_status_history(order_id,status) values(target.id,1);
  insert into public.notifications(order_id,kind,payload) values(target.id,'order_status',jsonb_build_object('status',1));
  return true;
end $$;

create function public.update_rbx_status(target_id uuid,new_status smallint,new_courier text,new_tracking text,production_note text,admin_id uuid)
returns boolean language plpgsql set search_path = '' as $$
declare target public.orders;
begin
  select * into target from public.orders where id=target_id for update;
  if not found or (new_status=1 and not target.paid) or (new_status between 2 and 8 and not target.paid)
    or (target.status=9 and new_status<>9) or (new_status<target.status) then return false; end if;
  if new_status=7 and (new_tracking='' or new_courier='') then return false; end if;
  update public.orders set status=new_status,shipment=jsonb_build_object('courier',new_courier,'tracking',new_tracking),
    history=case when new_status<>target.status then history || jsonb_build_array(jsonb_build_object('status',new_status,'at',now())) else history end where id=target_id;
  if new_tracking<>'' then
    insert into public.shipments(order_id,courier,tracking) values(target_id,new_courier,new_tracking)
    on conflict(order_id) do update set courier=excluded.courier,tracking=excluded.tracking;
  else
    delete from public.shipments where order_id=target_id;
  end if;
  if new_status<>target.status or production_note<>'' then
    insert into public.order_status_history(order_id,status,note,actor) values(target_id,new_status,production_note,admin_id);
  end if;
  if new_status<>target.status then
    insert into public.notifications(order_id,kind,payload) values(target_id,'order_status',jsonb_build_object('status',new_status));
  end if;
  insert into public.audit_logs(actor,action,subject) values(admin_id,'order.update',target_id::text);
  return true;
end $$;

revoke all on function public.create_rbx_order(uuid,text,integer,jsonb,jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.record_rbx_capture(text,text,integer) from public, anon, authenticated;
revoke all on function public.update_rbx_status(uuid,smallint,text,text,text,uuid) from public, anon, authenticated;
grant execute on function public.create_rbx_order(uuid,text,integer,jsonb,jsonb,jsonb) to service_role;
grant execute on function public.record_rbx_capture(text,text,integer) to service_role;
grant execute on function public.update_rbx_status(uuid,smallint,text,text,text,uuid) to service_role;

commit;