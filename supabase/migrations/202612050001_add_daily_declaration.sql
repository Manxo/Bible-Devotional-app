-- Add the daily declaration field to devotional records.
-- Existing readings start empty and admins can fill them in when editing.
alter table public.devotionals
  add column if not exists daily_declaration text not null default '';
