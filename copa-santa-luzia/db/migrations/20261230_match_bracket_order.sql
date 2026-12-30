-- Corrige a ordenação estável dos confrontos do mata-mata.
ALTER TABLE public.matches
  ADD COLUMN IF NOT EXISTS bracket_order integer;

CREATE INDEX IF NOT EXISTS matches_bracket_order_idx
  ON public.matches (stage, phase_no, bracket_order);

-- Atualiza o cache de esquema usado pela API REST do Supabase.
NOTIFY pgrst, 'reload schema';
