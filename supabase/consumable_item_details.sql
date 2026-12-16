-- Add optional item details to existing consumables databases.
alter table public.consumable_items add column if not exists url text not null default '';
alter table public.consumable_items add column if not exists barcode text not null default '';
alter table public.consumable_items add column if not exists image_data text not null default '';
