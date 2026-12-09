-- Polar subscriptions. New signups start at 'pending_payment'; stores that existed before keep 'none' and stay open.
alter table stores drop constraint if exists stores_billing_status_check;
alter table stores add constraint stores_billing_status_check
  check (billing_status in ('none','active','overdue','pending_payment','canceled'));
alter table stores add column if not exists polar_subscription_id text;
alter table stores add column if not exists polar_customer_id text;
create index if not exists stores_polar_subscription_idx on stores (polar_subscription_id);
