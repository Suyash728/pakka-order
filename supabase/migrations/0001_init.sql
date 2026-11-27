-- Pakka Order · initial schema (apply at Sat 28 Nov hour 0; never edit after applying)
-- All writes go through the backend (service role). Anon key can only READ demo-seller rows.

create table if not exists sellers (
  id text primary key,
  name text not null,
  aov_inr integer not null default 1400
);

create table if not exists catalog (
  sku text primary key,
  seller_id text not null references sellers(id),
  title text not null,
  category text not null,
  price_inr integer not null check (price_inr > 0),
  reference_photo text,               -- storage path of clean catalog photo
  invoice_tag_prefix text not null
);

create table if not exists orders (
  id text primary key check (id ~ '^PO-[0-9]{4}$'),
  seller_id text not null references sellers(id),
  sku text not null references catalog(sku),
  title text not null,
  value_inr integer not null check (value_inr >= 0),
  payment text not null check (payment in ('COD','PREPAID')),
  buyer_masked text not null,
  buyer_phone_hash text not null,     -- never store raw phone
  address text not null,
  pincode text not null check (pincode ~ '^[1-9][0-9]{5}$'),
  placed_at timestamptz not null,
  invoice_tag_id text not null,       -- e.g. KRT-0412-B07
  state text not null default 'NEW',
  risk_score integer,
  risk_band text,
  updated_at timestamptz not null default now()
);

create table if not exists order_events (
  id bigint generated always as identity primary key,
  order_id text not null references orders(id) on delete cascade,
  node text not null,
  tool text,
  tier text,
  model text,
  status text not null check (status in ('ok','retry','fallback','error','cached')),
  ms integer not null default 0,
  summary text check (char_length(summary) <= 160),
  created_at timestamptz not null default now()
);

create table if not exists challenges (
  nonce text primary key,
  order_id text not null references orders(id) on delete cascade,
  gesture text not null,
  target text not null,
  expires_at timestamptz not null,
  used boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists return_audits (
  id bigint generated always as identity primary key,
  order_id text not null references orders(id) on delete cascade,
  nonce text references challenges(nonce),
  whole_path text not null,
  tag_path text not null,
  verdict jsonb not null,
  decision text not null check (decision in ('APPROVE_REVERSE_PICKUP','BLOCK_AND_ESCALATE','HOLD_FOR_SELLER')),
  tier_used text not null,
  cached boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists ledger (
  id bigint generated always as identity primary key,
  order_id text not null references orders(id) on delete cascade,
  gate text not null check (gate in ('COD','RETURN')),
  saved_inr integer not null check (saved_inr >= 0),
  created_at timestamptz not null default now(),
  unique (order_id, gate)
);

-- Indexes
create index if not exists orders_state_idx on orders (state);
create index if not exists orders_seller_placed_idx on orders (seller_id, placed_at desc);
create index if not exists order_events_order_created_idx on order_events (order_id, created_at);
create index if not exists return_audits_order_idx on return_audits (order_id, created_at desc);

-- RLS: read-only for the demo seller, nothing for anon writes
alter table sellers enable row level security;
alter table catalog enable row level security;
alter table orders enable row level security;
alter table order_events enable row level security;
alter table challenges enable row level security;
alter table return_audits enable row level security;
alter table ledger enable row level security;

create policy "anon read demo seller" on sellers for select to anon using (id = 'demo-seller');
create policy "anon read demo catalog" on catalog for select to anon using (seller_id = 'demo-seller');
create policy "anon read demo orders" on orders for select to anon using (seller_id = 'demo-seller');
create policy "anon read demo events" on order_events for select to anon
  using (exists (select 1 from orders o where o.id = order_id and o.seller_id = 'demo-seller'));
create policy "anon read demo ledger" on ledger for select to anon
  using (exists (select 1 from orders o where o.id = order_id and o.seller_id = 'demo-seller'));
-- challenges and return_audits: no anon policy (backend only).

-- Realtime for the trace panel and ledger
alter publication supabase_realtime add table order_events;
alter publication supabase_realtime add table ledger;
alter publication supabase_realtime add table orders;

-- Private evidence bucket (served via 10-minute signed URLs from the backend)
insert into storage.buckets (id, name, public)
values ('return-evidence', 'return-evidence', false)
on conflict (id) do nothing;
