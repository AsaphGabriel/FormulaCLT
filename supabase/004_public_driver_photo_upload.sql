-- ============================================================================
-- FormulaCLT v3.2 — Upload publico de foto no perfil do piloto (com limite
-- estrito de tipo PNG/JPG/WEBP, tamanho <= 120 KB e cooldown de 60 segundos).
-- Rodar no Supabase SQL Editor APOS 003_security_hardening.sql.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.driver_photo_rate_limits (
  voter_key TEXT PRIMARY KEY,
  last_upload_at TIMESTAMPTZ NOT NULL
);

ALTER TABLE public.driver_photo_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.driver_photo_rate_limits FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.public_update_driver_photo(
  p_driver_id TEXT,
  p_voter_key TEXT,
  p_photo_url TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_clean_photo TEXT;
  v_rate TEXT;
  v_now TIMESTAMPTZ := now();
BEGIN
  IF p_voter_key IS NULL OR char_length(trim(p_voter_key)) < 16 THEN
    RAISE EXCEPTION 'Identificador de navegador inválido.';
  END IF;

  v_clean_photo := btrim(coalesce(p_photo_url, ''));
  IF char_length(v_clean_photo) = 0 OR char_length(v_clean_photo) > 120000 THEN
    RAISE EXCEPTION 'A imagem excede o limite máximo permitido após compressão (120 KB).';
  END IF;

  IF v_clean_photo !~* '^data:image/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$' THEN
    RAISE EXCEPTION 'Formato inválido. Apenas PNG, JPG ou WEBP são aceitos.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.drivers WHERE id = p_driver_id AND active = true
  ) THEN
    RAISE EXCEPTION 'Piloto não encontrado ou inativo.';
  END IF;

  INSERT INTO public.driver_photo_rate_limits (voter_key, last_upload_at)
  VALUES (trim(p_voter_key), v_now)
  ON CONFLICT (voter_key) DO UPDATE
    SET last_upload_at = EXCLUDED.last_upload_at
    WHERE public.driver_photo_rate_limits.last_upload_at <= v_now - interval '60 seconds'
  RETURNING voter_key INTO v_rate;

  IF v_rate IS NULL THEN
    RAISE EXCEPTION 'Aguarde 60 segundos antes de enviar outra foto.';
  END IF;

  UPDATE public.drivers
  SET photo_url = v_clean_photo
  WHERE id = p_driver_id;
END;
$$;
