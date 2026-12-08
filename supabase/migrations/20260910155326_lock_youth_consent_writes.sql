/*
# Lock youth consent writes behind server validation

The youth registration function is the only client-callable path that may create or
update guardian consent details and set the profile account type. This prevents a
browser client from inserting arbitrary consent rows outside the validated flow.
*/

REVOKE INSERT, UPDATE, DELETE ON public.youth_account_details FROM authenticated;
GRANT SELECT ON public.youth_account_details TO authenticated;
