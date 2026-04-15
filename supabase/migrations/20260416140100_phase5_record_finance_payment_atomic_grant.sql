-- Grant must be separate from 20260416140000: Supabase CLI SQL splitter can mis-parse
-- files where `record_finance_payment_atomic` is followed by another statement (issue #5062).

grant execute on function public.record_finance_payment_atomic(
  uuid,
  bigint,
  text,
  timestamptz,
  text,
  text,
  uuid,
  jsonb
) to authenticated;
