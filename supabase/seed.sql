-- =============================================================================
-- Vefa Görev Takip — Temel seed (canlı ortamda da çalıştırılabilir, idempotent)
-- Ekipler ve ekip etiketleri.
-- =============================================================================

insert into public.teams (name, slug, color) values
  ('Yazılım',    'yazilim',    '#2563eb'),  -- mavi
  ('Elektronik', 'elektronik', '#ea580c'),  -- turuncu
  ('Mekanik',    'mekanik',    '#16a34a')   -- yeşil
on conflict (slug) do nothing;

insert into public.tags (team_id, name, color)
select t.id, v.name, v.color
from (values
  ('yazilim',    'hover',                 '#6366f1'),
  ('yazilim',    'simülasyon',            '#0ea5e9'),
  ('yazilim',    'altyapı',               '#64748b'),
  ('yazilim',    'diagnostik',            '#a855f7'),
  ('elektronik', 'kablolama',             '#f59e0b'),
  ('elektronik', 'sensör entegrasyonu',   '#ef4444'),
  ('mekanik',    'kanat mekanizması',     '#14b8a6'),
  ('mekanik',    'montaj',                '#84cc16')
) as v (team_slug, name, color)
join public.teams t on t.slug = v.team_slug
on conflict (team_id, name) do nothing;
