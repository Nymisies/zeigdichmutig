-- "Zeig dich Mutig" – Supabase Schema
-- In Supabase Dashboard unter "SQL Editor" einmalig ausführen.

create extension if not exists pgcrypto;

create table submissions (
  id uuid primary key default gen_random_uuid(),
  child_name text not null,
  child_age int not null check (child_age between 5 and 16),
  story text not null,
  image_path text not null,
  parent_email text not null,
  consent boolean not null default false,
  status text not null default 'pending', -- pending | approved | rejected (für spätere Moderation/Voting)
  votes int not null default 0,           -- für spätere Abstimmungsphase
  wants_freebie boolean not null default false, -- Dankeschön-Kurs "Kleine Helden" gewünscht
  created_at timestamptz not null default now()
);

alter table submissions enable row level security;

-- Öffentliches Einreichen erlauben (Eltern brauchen keinen Account)
create policy "Öffentliches Einreichen erlauben"
  on submissions for insert
  to anon
  with check (consent = true);

-- Bewusst KEINE Lese-Policy für anon: Einreichungen (inkl. E-Mail) sind
-- nur für Claas im Supabase-Dashboard sichtbar, bis eine Voting-Phase
-- mit eigener öffentlicher Ansicht (ohne E-Mail) gebaut wird.

-- Storage-Bucket "photos" mit Hard-Limit anlegen (serverseitig, greift auch wenn
-- die Komprimierung im Browser umgangen wird): 5 MB max., nur Bilddateien.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Öffentlicher Foto-Upload"
  on storage.objects for insert
  to anon
  with check (bucket_id = 'photos');

-- Privater Bucket "originals": Archiv (bleibt bis zur manuellen Löschung nach der Buchproduktion) für die unkomprimierten
-- Originalfotos (Druckqualität fürs Buch). NICHT public. Nur "insert" für
-- anon (Upload beim Absenden), kein "select" — nur die Netlify-Funktion
-- mit dem service_role Key kann sie lesen und nach dem Mailversand wieder
-- löschen. So bleibt dauerhaft nur Speicher für die kleinen Web-Fotos belegt.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('originals', 'originals', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "Original-Upload (privat)"
  on storage.objects for insert
  to anon
  with check (bucket_id = 'originals');

-- Heartbeat-Tabelle für den GitHub-Actions-Keepalive: eine simple Lese-Abfrage
-- zählt bei Supabase NICHT als "Aktivität" gegen die 7-Tage-Pause im Free-Tier
-- (per E-Mail-Warnung am 22.09. bestätigt, obwohl der Ping erfolgreich lief).
-- Ein echter Schreibzugriff (Insert) hier zählt zuverlässig. Kein Grant für
-- anon/authenticated — nur der service_role Key (im GitHub-Secret) kann hier
-- schreiben, die Zeilen sind rein technisch und für niemand sonst sichtbar.
create table if not exists keepalive_ping (
  id bigint generated always as identity primary key,
  pinged_at timestamptz not null default now()
);

-- ============================================================
-- GALERIE + ABSTIMMUNG (26.09.)
-- ============================================================

-- Öffentliche, datenschutzsichere Sicht auf freigegebene Einsendungen:
-- NUR status='approved', NIEMALS parent_email oder die anderen Rohdaten.
-- Claas gibt einzelne Einsendungen frei, indem er im Supabase Table Editor
-- bei der jeweiligen Zeile status auf 'approved' setzt.
create or replace view public_submissions as
select id, child_name, child_age, story, image_path, votes, created_at
from submissions
where status = 'approved';

grant select on public_submissions to anon;

-- Abstimmen per RPC statt direktem UPDATE-Recht für anon — schmalere,
-- gezieltere Berechtigung: erhöht nur den Zähler einer freigegebenen
-- Einsendung um 1, sonst nichts. security definer umgeht RLS gezielt
-- nur für genau diesen einen Zweck.
create or replace function cast_vote(p_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update submissions set votes = votes + 1
  where id = p_id and status = 'approved';
$$;

grant execute on function cast_vote(uuid) to anon;

-- ============================================================
-- FEHLERPROTOKOLL (09.10.): technische Fehlerberichte aus dem Formular
-- ============================================================
-- Wenn das Absenden bei jemandem scheitert, schickt die Seite still einen
-- technischen Bericht (Schritt, Fehlertext, Browser, Foto-Typ/-Größe) hierher —
-- ohne Namen, Mail-Adresse oder Geschichte. So sehen wir beim nächsten Mal sofort,
-- woran es lag. anon darf nur schreiben (insert), nicht lesen.
create table if not exists client_errors (
  id bigint generated always as identity primary key,
  step text not null check (char_length(step) <= 40),
  message text check (char_length(message) <= 500),
  user_agent text check (char_length(user_agent) <= 300),
  file_type text check (char_length(file_type) <= 60),
  file_size bigint,
  page text check (char_length(page) <= 200),
  created_at timestamptz not null default now()
);

alter table client_errors enable row level security;

create policy "Fehlerberichte einreichen"
  on client_errors for insert
  to anon
  with check (true);

-- ============================================================
-- Alles Folgende steht auch einzeln in migrations/2026-10-28-zuspruch.sql
-- (dort einmalig im SQL Editor ausführen). Die alte Abstimmung (cast_vote, votes)
-- wurde durch Zuspruch ersetzt; die Sicht public_submissions oben ist damit überholt.
-- ============================================================

-- ============================================================
-- ZUSPRUCH statt Abstimmung (28.10.2026)
-- ============================================================
-- Einmalig im Supabase SQL Editor ausführen (New query -> einfügen -> Run).
-- Gefahrlos mehrfach ausführbar. Die laufende Seite funktioniert währenddessen weiter.
--
-- Was das macht:
--  1. contest_settings: Termine + Jahrgang ("edition") stehen in der Datenbank statt im Code.
--     -> Termine ändern ohne neues Deployment; nächstes Jahr einfach die Werte ändern.
--  2. submissions: Zähler hearts / sparks / stars (Herz / Funke / Stern) + Spalte edition.
--  3. give_support(): schenkt EINEN Zuspruch (nur wenn die Zuspruch-Phase offen ist).
--  4. public_submissions: öffentliche Sicht OHNE Zahlen. Sie liefert nur "top_reactions"
--     = die am häufigsten geschenkte(n) Art(en), z.B. 'stern' oder bei Gleichstand 'herz,stern'.
--  5. public_support_totals: Gesamtsummen für den Gemeinschaftszähler.

-- 1) Einstellungen (genau eine Zeile) ---------------------------------------
create table if not exists contest_settings (
  id int primary key default 1 check (id = 1),
  edition int not null,                 -- Jahrgang, z.B. 2026
  submissions_open timestamptz not null,
  submissions_close timestamptz not null,
  support_start timestamptz not null,   -- ab hier kann Zuspruch geschenkt werden
  support_end timestamptz               -- leer = unbegrenzt
);

insert into contest_settings (id, edition, submissions_open, submissions_close, support_start, support_end)
values (1, 2026, '2026-09-01T00:00:00+02:00', '2026-11-01T00:00:00+01:00',
        '2026-11-01T00:00:00+01:00', '2026-12-01T00:00:00+01:00')
on conflict (id) do nothing;

alter table contest_settings enable row level security;
drop policy if exists "Einstellungen lesen" on contest_settings;
create policy "Einstellungen lesen" on contest_settings for select to anon using (true);
grant select on contest_settings to anon;

-- 2) Spalten an den Einreichungen -------------------------------------------
alter table submissions add column if not exists hearts int not null default 0;
alter table submissions add column if not exists sparks int not null default 0;
alter table submissions add column if not exists stars  int not null default 0;
alter table submissions add column if not exists edition int not null default 2026;

-- Neue Einreichungen bekommen automatisch den aktuellen Jahrgang aus den Einstellungen.
create or replace function set_edition()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.edition := coalesce((select edition from contest_settings where id = 1), new.edition);
  return new;
end;
$$;

drop trigger if exists trg_set_edition on submissions;
create trigger trg_set_edition before insert on submissions
  for each row execute function set_edition();

-- 3) Zuspruch schenken ------------------------------------------------------
create or replace function give_support(p_id uuid, p_kind text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s contest_settings%rowtype;
begin
  select * into s from contest_settings where id = 1;
  if not found then
    raise exception 'Keine Einstellungen vorhanden';
  end if;
  if now() < s.support_start or (s.support_end is not null and now() >= s.support_end) then
    raise exception 'Zuspruch ist gerade nicht geöffnet';
  end if;

  if p_kind = 'herz' then
    update submissions set hearts = hearts + 1
      where id = p_id and status = 'approved' and edition = s.edition;
  elsif p_kind = 'funke' then
    update submissions set sparks = sparks + 1
      where id = p_id and status = 'approved' and edition = s.edition;
  elsif p_kind = 'stern' then
    update submissions set stars = stars + 1
      where id = p_id and status = 'approved' and edition = s.edition;
  else
    raise exception 'Unbekannte Art von Zuspruch';
  end if;
end;
$$;

grant execute on function give_support(uuid, text) to anon;

-- 4) Öffentliche Sicht OHNE Zahlen ------------------------------------------
-- (alte Sicht mit "votes" ersetzen; die Seite liest mit select * und kommt damit klar)
drop view if exists public_submissions;
create view public_submissions as
select
  id, child_name, child_age, story, image_path, created_at, edition,
  concat_ws(',',
    case when hearts = greatest(hearts, sparks, stars) then 'herz' end,
    case when sparks = greatest(hearts, sparks, stars) then 'funke' end,
    case when stars  = greatest(hearts, sparks, stars) then 'stern' end
  ) as top_reactions
from submissions
where status = 'approved'
  -- nur solange die Runde läuft: nach support_end sind die Beiträge nicht mehr öffentlich abrufbar
  and exists (
    select 1 from contest_settings c
    where c.id = 1 and c.edition = submissions.edition
      and (c.support_end is null or now() < c.support_end)
  );

grant select on public_submissions to anon;

-- 5) Gemeinschaftszähler (nur Summen, keine Einzelwerte) --------------------
drop view if exists public_support_totals;
create view public_support_totals as
select
  coalesce(sum(hearts), 0)::int as hearts,
  coalesce(sum(sparks), 0)::int as sparks,
  coalesce(sum(stars), 0)::int  as stars
from submissions
where status = 'approved'
  and edition = (select edition from contest_settings where id = 1);

grant select on public_support_totals to anon;

-- ============================================================
-- OPTIONAL, ERST NACH DEM DEPLOYMENT DER NEUEN SEITE:
-- die alte Abstimmungs-Funktion abschalten.
-- revoke execute on function cast_vote(uuid) from anon;
-- ============================================================

-- ============================================================
-- NÄCHSTES JAHR: Runde 2027 starten (nur Werte ändern, kein Deployment nötig):
-- update contest_settings set
--   edition = 2027,
--   submissions_open  = '2027-09-01T00:00:00+02:00',
--   submissions_close = '2027-11-01T00:00:00+01:00',
--   support_start     = '2027-11-01T00:00:00+01:00',
--   support_end       = '2027-12-01T00:00:00+01:00'
-- where id = 1;
-- Neue Einreichungen bekommen automatisch edition = 2027. Die Beiträge von 2026
-- bleiben gespeichert, erscheinen aber nicht mehr in der Galerie von 2027.
-- ============================================================
