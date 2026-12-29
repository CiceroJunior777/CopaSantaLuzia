-- Planejamento das fases do mata-mata
alter table tournament add column if not exists ko_rule text not null default 'cross_groups' check (ko_rule in ('cross_groups','ranking'));
alter table tournament add column if not exists avoid_same_group_until_final boolean not null default true;
