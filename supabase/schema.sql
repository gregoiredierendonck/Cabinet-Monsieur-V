-- Le Cabinet de Monsieur Vanderkoeken — base de données des réservations (Supabase / PostgreSQL)
-- À exécuter une fois dans Supabase : SQL Editor › New query › coller ce fichier › Run.

-- ------------------------------------------------------------------ tables
create table if not exists public.slots (
  id uuid primary key default gen_random_uuid(),
  starts_at timestamptz not null unique,
  duration_min int not null default 30 check (duration_min between 10 and 240),
  capacity int not null default 2 check (capacity between 1 and 2),
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  slot_id uuid not null references public.slots(id) on delete cascade,
  people int not null check (people in (1, 2)),
  first_name text not null check (char_length(first_name) between 1 and 80),
  last_name text not null check (char_length(last_name) between 1 and 80),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  phone text not null check (char_length(phone) between 8 and 30),
  status text not null default 'confirmed' check (status in ('confirmed', 'cancelled')),
  cancel_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now()
);
create index if not exists bookings_slot_idx on public.bookings(slot_id);

-- Comptes administrateurs : ajouter ici l'e-mail de chaque membre de l'association
-- qui a un compte Supabase Auth (Authentication › Users › Add user).
create table if not exists public.admins (email text primary key);
-- insert into public.admins(email) values ('contact@lecabinetdemonsieurv.com');

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where lower(email) = lower(auth.jwt() ->> 'email'));
$$;

-- ------------------------------------------------------------------ sécurité (RLS)
alter table public.slots enable row level security;
alter table public.bookings enable row level security;
alter table public.admins enable row level security;

drop policy if exists "admin slots" on public.slots;
create policy "admin slots" on public.slots for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admin bookings" on public.bookings;
create policy "admin bookings" on public.bookings for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Aucune politique pour le public : les visiteurs ne lisent ni n'écrivent directement les tables,
-- ils passent uniquement par les deux fonctions ci-dessous.

-- ------------------------------------------------------------------ fonctions publiques
-- Créneaux ouverts avec places restantes (sans aucune donnée personnelle).
create or replace function public.get_available_slots(p_from timestamptz, p_to timestamptz)
returns table (id uuid, starts_at timestamptz, capacity int, remaining int)
language sql stable security definer set search_path = public as $$
  select s.id, s.starts_at, s.capacity,
         greatest(0, s.capacity - coalesce(sum(b.people) filter (where b.status = 'confirmed'), 0))::int as remaining
  from public.slots s
  left join public.bookings b on b.slot_id = s.id
  where s.is_open and s.starts_at >= greatest(p_from, now()) and s.starts_at < p_to
    and p_to - p_from <= interval '200 days'
  group by s.id
  order by s.starts_at;
$$;

-- Réservation : verrouille le créneau pour que deux réservations simultanées ne dépassent jamais la capacité.
create or replace function public.book_slot(p_slot uuid, p_people int, p_first text, p_last text, p_email text, p_phone text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_slot public.slots;
  v_used int;
  v_id uuid;
begin
  if p_people not in (1, 2) then raise exception 'Nombre de visiteurs invalide.'; end if;
  select * into v_slot from public.slots where id = p_slot for update;
  if not found or not v_slot.is_open or v_slot.starts_at <= now() then
    raise exception 'Ce créneau n’est plus disponible.';
  end if;
  select coalesce(sum(people), 0) into v_used from public.bookings where slot_id = p_slot and status = 'confirmed';
  if v_used + p_people > v_slot.capacity then
    raise exception 'Il ne reste plus assez de places sur ce créneau.';
  end if;
  -- limite anti-abus : 3 réservations actives par adresse e-mail
  if (select count(*) from public.bookings b join public.slots s on s.id = b.slot_id
      where lower(b.email) = lower(trim(p_email)) and b.status = 'confirmed' and s.starts_at > now()) >= 3 then
    raise exception 'Vous avez déjà plusieurs réservations à venir. Contactez-nous pour en ajouter.';
  end if;
  insert into public.bookings(slot_id, people, first_name, last_name, email, phone)
  values (p_slot, p_people, trim(p_first), trim(p_last), lower(trim(p_email)), trim(p_phone))
  returning id into v_id;
  return v_id;
end;
$$;

-- Annulation par le visiteur via le lien reçu par e-mail (prévu pour l'étape « e-mails »).
create or replace function public.cancel_booking(p_token uuid)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  update public.bookings set status = 'cancelled' where cancel_token = p_token and status = 'confirmed';
  return found;
end;
$$;

revoke all on function public.get_available_slots(timestamptz, timestamptz) from public;
revoke all on function public.book_slot(uuid, int, text, text, text, text) from public;
revoke all on function public.cancel_booking(uuid) from public;
grant execute on function public.get_available_slots(timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.book_slot(uuid, int, text, text, text, text) to anon, authenticated;
grant execute on function public.cancel_booking(uuid) to anon, authenticated;

-- Nettoyage RGPD (à lancer régulièrement, ou via Database › Cron) : supprime les réservations passées depuis plus de 3 mois.
-- delete from public.bookings b using public.slots s where s.id = b.slot_id and s.starts_at < now() - interval '3 months';
