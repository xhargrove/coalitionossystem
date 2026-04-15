-- app_role value must commit before policies reference it (PostgreSQL 55P04).

do $$
begin
  alter type public.app_role add value if not exists 'contractor';
exception
  when duplicate_object then null;
end $$;
