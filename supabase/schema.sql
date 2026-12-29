create table if not exists profiles (
  id uuid primary key references auth.users on delete cascade,
  name text, email text,
  created_at timestamptz default now());

create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles on delete cascade,
  project_name text not null, github_url text,
  created_at timestamptz default now());

create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects on delete cascade,
  review_type text, language text, source_code text, file_name text,
  overall_score int, summary text, metrics jsonb, ai_extras jsonb,
  created_at timestamptz default now());

create table if not exists review_findings (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references reviews on delete cascade,
  source text, severity text, issue text, explanation text,
  suggested_fix text, file_name text, line_number int,
  rule text, category text);

-- Row Level Security: with no policies, the public key can read nothing.
-- The backend uses the secret key and filters by user itself.
alter table profiles enable row level security;
alter table projects enable row level security;
alter table reviews enable row level security;
alter table review_findings enable row level security;

-- Create a profile row automatically on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'user_name'), new.email);
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Day 5: add file name to existing databases (safe to run more than once)
alter table reviews add column if not exists file_name text;

-- Day 6: extra columns for findings (safe to run more than once)
alter table review_findings add column if not exists rule text;
alter table review_findings add column if not exists category text;

-- Day 14: indexes so the dashboard stays fast as history grows (safe to run more than once)
create index if not exists projects_user_id_idx on projects (user_id);
create index if not exists reviews_project_id_idx on reviews (project_id);
create index if not exists reviews_created_at_idx on reviews (created_at desc);
create index if not exists review_findings_review_id_idx on review_findings (review_id);

-- Day 17: leaderboard opt-in (safe to run more than once). Off by default.
alter table profiles add column if not exists show_on_leaderboard boolean not null default false;

-- Day 18: admin flag (safe to run more than once). Nobody is an admin by default.
-- Make yourself an admin by running, with your own email:
--   update profiles set is_admin = true where email = 'your-email@example.com';
alter table profiles add column if not exists is_admin boolean not null default false;

-- Day 19: email notifications opt-in (safe to run more than once). Off by default.
alter table profiles add column if not exists email_notifications boolean not null default false;
