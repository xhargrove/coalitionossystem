-- Enum additions must run in a separate migration from UPDATEs that use the new labels.
-- PostgreSQL: "unsafe use of new value" (55P04) if ADD VALUE and USING that value share one transaction.

do $$
begin
  if exists (select 1 from pg_type where typname = 'chapter_status') then
    alter type public.chapter_status add value if not exists 'restricted';
    alter type public.chapter_status add value if not exists 'suspended';
  end if;
exception
  when duplicate_object then null;
end $$;
