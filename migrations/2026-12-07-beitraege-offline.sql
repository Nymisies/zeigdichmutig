-- Beiträge nach Ende der Runde nicht mehr öffentlich abrufbar machen (07.12.2026)
-- Einmalig im Supabase SQL Editor ausführen (New query -> einfügen -> Run).
--
-- Es wird NICHTS gelöscht. Nur die öffentliche Sicht liefert nach "support_end" keine Beiträge mehr.
-- Die Gesamtzahlen (public_support_totals) bleiben sichtbar.
-- Nächstes Jahr ist nichts zu tun: Mit neuen Terminen und neuem Jahrgang erscheinen
-- die neuen Beiträge automatisch wieder.

create or replace view public_submissions as
select
  id, child_name, child_age, story, image_path, created_at, edition,
  concat_ws(',',
    case when hearts = greatest(hearts, sparks, stars) then 'herz' end,
    case when sparks = greatest(hearts, sparks, stars) then 'funke' end,
    case when stars  = greatest(hearts, sparks, stars) then 'stern' end
  ) as top_reactions
from submissions
where status = 'approved'
  and exists (
    select 1 from contest_settings c
    where c.id = 1 and c.edition = submissions.edition
      and (c.support_end is null or now() < c.support_end)
  );

grant select on public_submissions to anon;

-- Kontrolle: Nach Ende der Runde muss hier 0 stehen.
select count(*) as oeffentlich_sichtbar from public_submissions;
