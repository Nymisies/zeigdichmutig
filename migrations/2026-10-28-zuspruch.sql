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
where status = 'approved';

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
