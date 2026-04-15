-- Grants separated from 20260416190000_dj_portal_assignment_workflow.sql (CLI splitter safety).

grant execute on function public.current_user_can_read_booking_row(uuid, uuid) to authenticated;
grant execute on function public.dj_assignment_respond_atomic(uuid, text) to authenticated;
