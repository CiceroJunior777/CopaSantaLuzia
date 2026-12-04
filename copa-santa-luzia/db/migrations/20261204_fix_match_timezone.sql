-- Corrige os horários antigos que foram gravados como UTC sem o fuso local.
-- Execute este arquivo UMA ÚNICA VEZ no SQL Editor do Supabase.
-- As partidas antigas foram inseridas como se o horário de Brasília fosse UTC;
-- somar 3 horas preserva o horário que foi escolhido no painel (UTC-3).
update public.matches
set date = date + interval '3 hours'
where date is not null;
