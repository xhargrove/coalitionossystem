-- Grants separated from 20260417120000 (Supabase CLI `*_atomic` + GRANT in one file — issue #5062).

grant execute on function public.booking_replacement_assign_atomic(uuid, uuid, uuid, text, uuid) to authenticated;
grant execute on function public.booking_operator_notes_patch_atomic(uuid, text, text, uuid, boolean, boolean) to authenticated;
