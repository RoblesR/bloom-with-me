-- Optional display name a grown-up types at sign-in (public.parents row for that user).
-- Admins can already read parent rows ("parents: read own or admin") to look up staff by email.
-- No staff/admin screen lists parent accounts today, so this migration does not add a staff
-- read policy or a new page.

alter table public.parents
  add column if not exists display_name text check (char_length(display_name) <= 80);

update public.parents p
set display_name = left(trim(u.raw_user_meta_data->>'display_name'), 80)
from auth.users u
where u.id = p.id
  and (p.display_name is null or p.display_name = '')
  and nullif(trim(u.raw_user_meta_data->>'display_name'), '') is not null;
