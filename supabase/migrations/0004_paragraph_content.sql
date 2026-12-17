-- Editable content for the 11 built-in MAKRK paragraphs
create table if not exists public.paragraph_content (
  paragraph_number smallint primary key check (paragraph_number between 1 and 11),
  content jsonb not null default '{"categories":[]}'::jsonb,
  updated_at timestamptz not null default now()
);
