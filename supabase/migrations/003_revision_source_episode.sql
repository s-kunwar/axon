alter table public.timeline_revisions
  add column if not exists source_episode_id uuid
  references public.clinical_episodes(id) on delete set null;
