# Proposal: teacher / staff / BII cards shared to their students' Talk boards

Status: PROPOSAL ONLY. Not applied. Needs Ricardo's approval before any migration or RLS change.

## Why this needs a database change
- Saved Talk board cards live in `family_kv` under the key `phrases`. Its RLS policies only allow
  `parent_id = auth.uid()`, so a teacher cannot write into a family's data and a family cannot read a teacher's.
- `org_kv` can only be written by admins, and only `public:*` / `clip:*` keys are readable by everyone.
- The links already exist and can be reused: `classrooms` (teacher_id), `classroom_students`
  (classroom_id, child_id, parent_id, parent_consent), and `staff_classrooms` (staff_id, classroom_id).

## Proposed tables
```sql
create table public.shared_cards (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  classroom_id uuid not null references public.classrooms (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shared_cards_classroom on public.shared_cards (classroom_id);
alter table public.shared_cards enable row level security;

-- A family hides a teacher card for itself only. The card stays for other families and for the teacher.
create table public.shared_card_hides (
  parent_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null references public.shared_cards (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (parent_id, card_id)
);
alter table public.shared_card_hides enable row level security;
```

## Proposed helper (security definer, reuses existing links)
```sql
create or replace function public.can_share_to_classroom(p_classroom uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_teacher_of(p_classroom)
      or exists (select 1 from public.staff_classrooms sc where sc.classroom_id = p_classroom and sc.staff_id = auth.uid())
      or public.is_admin();
$$;

create or replace function public.family_in_classroom(p_classroom uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.classroom_students s
                 where s.classroom_id = p_classroom and s.parent_id = auth.uid() and s.parent_consent);
$$;
```

## Proposed RLS
- `shared_cards`
  - select: `can_share_to_classroom(classroom_id) or family_in_classroom(classroom_id)`
  - insert: `author_id = auth.uid() and can_share_to_classroom(classroom_id)`
  - update/delete: `can_share_to_classroom(classroom_id)` (the teacher/staff of that class, or admin).
    Families get no update/delete policy, so they cannot delete a teacher card.
- `shared_card_hides`
  - select/insert/delete: `parent_id = auth.uid()` (a family hides or unhides only for itself).

## App changes after approval
1. Teacher/staff/BII saving a new phrase picks the classroom(s); the app writes `shared_cards` rows.
2. A family's board loads `shared_cards` for the classrooms its children are in (consented), minus its `shared_card_hides`.
3. Teacher cards show a small "From school" badge. The family sees "Hide" instead of "Remove".
4. Pictures for shared cards would need a storage policy for `bloom-media`; propose separately.
