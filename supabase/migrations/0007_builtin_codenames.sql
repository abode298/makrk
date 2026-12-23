-- Promote Codenames to built-in paragraph 12.\n-- Move existing user-created paragraphs after the new built-in slot.\nupdate public.game_paragraphs set position = position + 1 where position >= 12;
alter table public.paragraph_content
  drop constraint if exists paragraph_content_paragraph_number_check;
alter table public.paragraph_content
  add constraint paragraph_content_paragraph_number_check check (paragraph_number between 1 and 12);
insert into public.paragraph_content (paragraph_number, content)
values (12, '{"words":[]}'::jsonb)
on conflict (paragraph_number) do nothing;
