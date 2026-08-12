-- Keep clinic routing stable for inquiry visibility.
-- clinic_id remains the authoritative relational key; clinic_slug is a safe operational fallback.

alter table public.inquiries
  add column if not exists clinic_slug text;

alter table public.pre_visit_forms
  add column if not exists clinic_slug text;

update public.inquiries
set clinic_slug = clinics.slug
from public.clinics
where inquiries.clinic_id = clinics.id
  and inquiries.clinic_slug is null;

update public.pre_visit_forms
set clinic_slug = clinics.slug
from public.clinics
where pre_visit_forms.clinic_id = clinics.id
  and pre_visit_forms.clinic_slug is null;

create index if not exists inquiries_clinic_slug_idx
on public.inquiries(clinic_slug);

create index if not exists pre_visit_forms_clinic_slug_idx
on public.pre_visit_forms(clinic_slug);
