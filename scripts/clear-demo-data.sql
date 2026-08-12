-- Database-only reset for an isolated AYATI demo project.
-- Auth demo users are removed by `npm run pilot:reset`.

begin;
select public.reset_ayati_demo_environment();
commit;
