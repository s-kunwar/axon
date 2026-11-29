create extension if not exists vector;

create table if not exists public.health_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  specialty text,
  status text not null default 'meds_ongoing' check (status in ('meds_ongoing', 'revisit_scheduled', 'resolved')),
  revisit_in_days int,
  last_visit_at timestamptz not null default now(),
  handoff_summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.clinical_episodes (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.health_events(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  visit_date timestamptz not null default now(),
  doctor_name text,
  clinic_location text,
  capture_mode text not null check (capture_mode in ('live_consented', 'post_visit_debrief')),
  audio_storage_path text,
  encrypted_transcript jsonb,
  reasoning_graph jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.event_documents (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.health_events(id) on delete cascade not null,
  episode_id uuid references public.clinical_episodes(id) on delete set null,
  user_id uuid references auth.users(id) on delete cascade not null,
  doc_type text not null check (doc_type in ('prescription', 'lab_report', 'doctor_note', 'pharmacy_bill')),
  storage_path text not null,
  extracted_data jsonb not null default '{}'::jsonb,
  captured_at timestamptz not null default now()
);

create table if not exists public.timeline_revisions (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.health_events(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  target_type text not null check (target_type in ('diagnosis', 'medication')),
  previous_value text not null,
  new_value text not null,
  revision_reason text not null,
  revised_by text not null default 'Doctor 2',
  audio_timestamp_sec int,
  created_at timestamptz not null default now()
);

create table if not exists public.episode_chunks (
  id uuid primary key default gen_random_uuid(),
  event_id uuid references public.health_events(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  source_type text not null check (source_type in ('transcript', 'prescription', 'lab_report', 'doctor_note', 'pharmacy_bill', 'revision')),
  source_ref text not null,
  content text not null,
  embedding vector(768)
);

create index if not exists health_events_user_last_visit_idx on public.health_events (user_id, last_visit_at desc);
create index if not exists clinical_episodes_event_idx on public.clinical_episodes (event_id);
create index if not exists event_documents_event_idx on public.event_documents (event_id);
create index if not exists timeline_revisions_event_idx on public.timeline_revisions (event_id);
create index if not exists episode_chunks_event_idx on public.episode_chunks (event_id);

alter table public.health_events enable row level security;
alter table public.clinical_episodes enable row level security;
alter table public.event_documents enable row level security;
alter table public.timeline_revisions enable row level security;
alter table public.episode_chunks enable row level security;

do $$
declare table_name text;
begin
  foreach table_name in array array['health_events','clinical_episodes','event_documents','timeline_revisions','episode_chunks'] loop
    execute format('drop policy if exists %I on public.%I', table_name || '_select_own', table_name);
    execute format('create policy %I on public.%I for select to authenticated using (auth.uid() = user_id)', table_name || '_select_own', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_insert_own', table_name);
    execute format('create policy %I on public.%I for insert to authenticated with check (auth.uid() = user_id)', table_name || '_insert_own', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_update_own', table_name);
    execute format('create policy %I on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)', table_name || '_update_own', table_name);
    execute format('drop policy if exists %I on public.%I', table_name || '_delete_own', table_name);
    execute format('create policy %I on public.%I for delete to authenticated using (auth.uid() = user_id)', table_name || '_delete_own', table_name);
  end loop;
end $$;

-- Run once in the Supabase Dashboard if needed:
-- insert into storage.buckets (id, name, public) values ('clinical-vault', 'clinical-vault', false)
--   on conflict (id) do nothing;
-- create policy "clinical_vault_select_own" on storage.objects for select to authenticated
--   using (bucket_id = 'clinical-vault' and auth.uid()::text = (storage.foldername(name))[1]);
-- create policy "clinical_vault_insert_own" on storage.objects for insert to authenticated
--   with check (bucket_id = 'clinical-vault' and auth.uid()::text = (storage.foldername(name))[1]);
-- create policy "clinical_vault_update_own" on storage.objects for update to authenticated
--   using (bucket_id = 'clinical-vault' and auth.uid()::text = (storage.foldername(name))[1]);
-- create policy "clinical_vault_delete_own" on storage.objects for delete to authenticated
--   using (bucket_id = 'clinical-vault' and auth.uid()::text = (storage.foldername(name))[1]);
