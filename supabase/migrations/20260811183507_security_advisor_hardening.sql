alter function public.set_updated_at() set search_path = '';

revoke all on function public.rls_auto_enable() from public, anon, authenticated;
grant execute on function public.rls_auto_enable() to service_role;

-- Public catalogue policies can rely directly on the approved-clinic RLS
-- policy. This removes the need to expose a SECURITY DEFINER helper as an RPC.
drop policy if exists "Public approved clinic specialties" on public.clinic_specialties;
create policy "Public approved clinic specialties"
on public.clinic_specialties for select to anon, authenticated
using (
  exists (
    select 1 from public.clinics c
    where c.id = clinic_specialties.clinic_id
      and c.status = 'approved'
  )
);

drop policy if exists "Public approved clinic services" on public.services;
create policy "Public approved clinic services"
on public.services for select to anon, authenticated
using (
  exists (
    select 1 from public.clinics c
    where c.id = services.clinic_id
      and c.status = 'approved'
  )
);

drop policy if exists "Public approved clinic doctors" on public.doctors;
create policy "Public approved clinic doctors"
on public.doctors for select to anon, authenticated
using (
  exists (
    select 1 from public.clinics c
    where c.id = doctors.clinic_id
      and c.status = 'approved'
  )
);

drop policy if exists "Public approved clinic languages" on public.clinic_languages;
create policy "Public approved clinic languages"
on public.clinic_languages for select to anon, authenticated
using (
  exists (
    select 1 from public.clinics c
    where c.id = clinic_languages.clinic_id
      and c.status = 'approved'
  )
);

drop policy if exists "Public approved doctor languages" on public.doctor_languages;
create policy "Public approved doctor languages"
on public.doctor_languages for select to anon, authenticated
using (
  exists (
    select 1
    from public.doctors d
    join public.clinics c on c.id = d.clinic_id
    where d.id = doctor_languages.doctor_id
      and c.status = 'approved'
  )
);

drop policy if exists "Public approved clinic insurance" on public.clinic_insurance_providers;
create policy "Public approved clinic insurance"
on public.clinic_insurance_providers for select to anon, authenticated
using (
  exists (
    select 1 from public.clinics c
    where c.id = clinic_insurance_providers.clinic_id
      and c.status = 'approved'
  )
);

drop policy if exists "Public approved clinic hours" on public.operating_hours;
create policy "Public approved clinic hours"
on public.operating_hours for select to anon, authenticated
using (
  exists (
    select 1 from public.clinics c
    where c.id = operating_hours.clinic_id
      and c.status = 'approved'
  )
);

drop policy if exists "Public approved experience signals" on public.experience_signals;
create policy "Public approved experience signals"
on public.experience_signals for select to anon, authenticated
using (
  exists (
    select 1 from public.clinics c
    where c.id = experience_signals.clinic_id
      and c.status = 'approved'
  )
);

revoke all on function public.is_public_clinic(uuid) from public, anon, authenticated;
grant execute on function public.is_public_clinic(uuid) to service_role;
