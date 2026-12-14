-- Optional formatting and reply context for messages sent from the composer.
alter table bkcho.plans add column if not exists options jsonb;
