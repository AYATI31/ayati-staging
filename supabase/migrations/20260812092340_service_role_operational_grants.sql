-- Server routes are AYATI's only mutation surface. The service role must have
-- table privileges in addition to its RLS bypass; browser roles remain
-- read-only and continue to be constrained by table RLS policies.

grant select, insert, update, delete, truncate, references, trigger
on all tables in schema public
to service_role;

grant usage, select on all sequences in schema public to service_role;

alter default privileges in schema public
grant select, insert, update, delete, truncate, references, trigger
on tables to service_role;

alter default privileges in schema public
grant usage, select on sequences to service_role;

-- Principal resolution needs a direct authenticated read grant. The existing
-- RLS policy limits it to the caller's profile or an AYATI administrator.
grant select on public.admin_users to authenticated;
