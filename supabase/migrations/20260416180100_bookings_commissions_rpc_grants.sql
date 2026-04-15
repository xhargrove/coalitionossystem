-- Grants separated from 20260416180000_bookings_commissions.sql (Supabase CLI SQL splitter + `*_atomic` names — issue #5062).

grant execute on function public.booking_hq_approve_with_commission_atomic(uuid, uuid, int, jsonb) to authenticated;
grant execute on function public.booking_chapter_submit_draft_atomic(uuid, uuid, int) to authenticated;
grant execute on function public.booking_chapter_cancel_atomic(uuid, uuid, int) to authenticated;
grant execute on function public.booking_hq_transition_atomic(uuid, uuid, int, text, text, text) to authenticated;
grant execute on function public.booking_hq_set_payout_atomic(uuid, uuid, int, text) to authenticated;
