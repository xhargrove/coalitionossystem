-- Enable RLS on networks (reference table for chapters). PostgREST exposes public.*; without RLS, anon/authenticated could read all rows.

alter table public.networks enable row level security;

drop policy if exists networks_select on public.networks;
create policy networks_select on public.networks
for select
to authenticated
using (
  public.current_user_has_hq_role()
  or exists (
    select 1
    from public.chapters c
    inner join public.memberships m on m.chapter_id = c.id
    where c.network_id = networks.id
      and m.user_id = auth.uid()
      and m.status = 'active'
  )
);

drop policy if exists networks_mutate_hq on public.networks;
create policy networks_mutate_hq on public.networks
for all
to authenticated
using (public.current_user_has_hq_role())
with check (public.current_user_has_hq_role());
