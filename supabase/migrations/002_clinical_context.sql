create table if not exists public.patient_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  age integer,
  biological_sex text check (biological_sex in ('Male', 'Female', 'Other', 'Prefer not to say')),
  drug_allergies text[] not null default '{}',
  chronic_conditions text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.health_events
  add column if not exists primary_doctor_name text,
  add column if not exists primary_clinic_location text,
  add column if not exists symptom_onset_date date,
  add column if not exists symptom_onset_label text,
  add column if not exists prior_self_medication text,
  add column if not exists next_review_date date;

alter table public.clinical_episodes
  add column if not exists visit_type text not null default 'first_visit';

alter table public.event_documents
  add column if not exists doctor_name text,
  add column if not exists clinic_location text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'clinical_episodes_visit_type_check'
      and conrelid = 'public.clinical_episodes'::regclass
  ) then
    alter table public.clinical_episodes
      add constraint clinical_episodes_visit_type_check
      check (visit_type in ('first_visit', 'follow_up', 'second_opinion'));
  end if;
end $$;

alter table public.patient_profiles enable row level security;

drop policy if exists patient_profiles_select_own on public.patient_profiles;
create policy patient_profiles_select_own on public.patient_profiles
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists patient_profiles_insert_own on public.patient_profiles;
create policy patient_profiles_insert_own on public.patient_profiles
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists patient_profiles_update_own on public.patient_profiles;
create policy patient_profiles_update_own on public.patient_profiles
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists patient_profiles_delete_own on public.patient_profiles;
create policy patient_profiles_delete_own on public.patient_profiles
  for delete to authenticated using (auth.uid() = user_id);
