-- Chapter Head may update membership roles within the same chapter when the chapter is active,
-- matching server-side rules (defense in depth; HQ retains full access via existing HQ policy).

create or replace function public.chapter_allows_chapter_head_roster_updates(target_chapter_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chapters c
    where c.id = target_chapter_id
      and c.status = 'active'
  );
$$;

drop policy if exists membership_update_chapter_head on public.memberships;

create policy membership_update_chapter_head on public.memberships
for update
using (
  exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = memberships.chapter_id
      and m.role = 'chapter_head'
      and m.status = 'active'
  )
  and public.chapter_allows_chapter_head_roster_updates(memberships.chapter_id)
)
with check (
  exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = memberships.chapter_id
      and m.role = 'chapter_head'
      and m.status = 'active'
  )
  and public.chapter_allows_chapter_head_roster_updates(memberships.chapter_id)
  and role in ('chapter_manager', 'dj', 'staff', 'artist', 'viewer')
);

create or replace function public.enforce_chapter_head_membership_update_scope()
returns trigger
language plpgsql
as $$
begin
  if public.current_user_has_hq_role() then
    return new;
  end if;

  if exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.chapter_id = new.chapter_id
      and m.role = 'chapter_head'
      and m.status = 'active'
  ) then
    if (new.id, new.user_id, new.chapter_id, new.status, new.assigned_by)
      is distinct from
      (old.id, old.user_id, old.chapter_id, old.status, old.assigned_by) then
      raise exception 'chapter head may only change membership role for local roster';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_chapter_head_membership_update_scope on public.memberships;
create trigger trg_enforce_chapter_head_membership_update_scope
before update on public.memberships
for each row
execute function public.enforce_chapter_head_membership_update_scope();
