-- ============================================================================
-- FormulaCLT v3 — Migracao Aditiva Nuvem (Escuderias, Fotos, Numero e Torcida)
-- Rodar no Supabase SQL Editor APOS 001_formulaclt_cloud.sql.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.teams (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES public.championships(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  logo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (championship_id, name)
);

ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS driver_number INTEGER;
ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS photo_url TEXT;
ALTER TABLE public.drivers ADD COLUMN IF NOT EXISTS team_id TEXT REFERENCES public.teams(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.fan_votes (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES public.championships(id) ON DELETE CASCADE,
  driver_id TEXT NOT NULL REFERENCES public.drivers(id) ON DELETE CASCADE,
  voter_key TEXT NOT NULL,
  reaction TEXT NOT NULL CHECK (reaction IN ('like', 'favorite')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (driver_id, voter_key, reaction)
);

CREATE TABLE IF NOT EXISTS public.fan_comments (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES public.championships(id) ON DELETE CASCADE,
  driver_id TEXT NOT NULL REFERENCES public.drivers(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 60),
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 3 AND 400),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.fan_comment_rate_limits (
  voter_key TEXT PRIMARY KEY,
  last_comment_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_teams_champ ON public.teams(championship_id);
CREATE INDEX IF NOT EXISTS idx_fan_votes_driver ON public.fan_votes(driver_id, reaction);
CREATE INDEX IF NOT EXISTS idx_fan_comments_champ ON public.fan_comments(championship_id, created_at DESC);

ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fan_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fan_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fan_comment_rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS public_read_teams ON public.teams;
CREATE POLICY public_read_teams ON public.teams FOR SELECT USING (true);

DROP POLICY IF EXISTS public_read_fan_comments ON public.fan_comments;
CREATE POLICY public_read_fan_comments ON public.fan_comments FOR SELECT USING (true);

-- fan_votes e fan_comment_rate_limits ficam 100% privados (sem policy para anon)

-- RPCs de Escuderias
CREATE OR REPLACE FUNCTION public.manage_create_team(
  p_token TEXT,
  p_championship_id TEXT,
  p_name TEXT,
  p_accent_color TEXT,
  p_logo_url TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_id TEXT;
BEGIN
  PERFORM public._assert_can_manage_championship(p_token, p_championship_id);
  v_id := 'tm_' || encode(gen_random_bytes(6), 'hex');
  INSERT INTO public.teams (id, championship_id, name, accent_color, logo_url)
  VALUES (v_id, p_championship_id, upper(trim(p_name)), trim(p_accent_color), p_logo_url);
  RETURN jsonb_build_object('id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_update_team(
  p_token TEXT,
  p_team_id TEXT,
  p_name TEXT DEFAULT NULL,
  p_accent_color TEXT DEFAULT NULL,
  p_logo_url TEXT DEFAULT '__KEEP__'
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_champ_id TEXT;
BEGIN
  SELECT championship_id INTO v_champ_id FROM public.teams WHERE id = p_team_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Escuderia não encontrada.'; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);

  UPDATE public.teams
  SET name = coalesce(upper(trim(p_name)), name),
      accent_color = coalesce(trim(p_accent_color), accent_color),
      logo_url = CASE WHEN p_logo_url = '__KEEP__' THEN logo_url ELSE p_logo_url END
  WHERE id = p_team_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_delete_team(p_token TEXT, p_team_id TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_champ_id TEXT;
BEGIN
  SELECT championship_id INTO v_champ_id FROM public.teams WHERE id = p_team_id;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);
  UPDATE public.drivers SET team_id = NULL WHERE team_id = p_team_id;
  DELETE FROM public.teams WHERE id = p_team_id;
END;
$$;

-- Atualiza RPCs de pilotos para aceitar numero, foto e equipe
CREATE OR REPLACE FUNCTION public.manage_create_driver(
  p_token TEXT,
  p_championship_id TEXT,
  p_official_name TEXT,
  p_accent_color TEXT,
  p_driver_number INTEGER DEFAULT NULL,
  p_photo_url TEXT DEFAULT NULL,
  p_team_id TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_id TEXT;
BEGIN
  PERFORM public._assert_can_manage_championship(p_token, p_championship_id);
  v_id := 'drv_' || encode(gen_random_bytes(6), 'hex');
  INSERT INTO public.drivers (id, championship_id, official_name, accent_color, driver_number, photo_url, team_id, active)
  VALUES (v_id, p_championship_id, upper(trim(p_official_name)), trim(p_accent_color), p_driver_number, p_photo_url, p_team_id, true);
  RETURN jsonb_build_object('id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_update_driver(
  p_token TEXT,
  p_driver_id TEXT,
  p_official_name TEXT DEFAULT NULL,
  p_accent_color TEXT DEFAULT NULL,
  p_active BOOLEAN DEFAULT NULL,
  p_driver_number INTEGER DEFAULT -1,
  p_photo_url TEXT DEFAULT '__KEEP__',
  p_team_id TEXT DEFAULT '__KEEP__'
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_champ_id TEXT;
BEGIN
  SELECT championship_id INTO v_champ_id FROM public.drivers WHERE id = p_driver_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Piloto não encontrado.'; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);

  UPDATE public.drivers
  SET official_name = coalesce(upper(trim(p_official_name)), official_name),
      accent_color = coalesce(trim(p_accent_color), accent_color),
      active = coalesce(p_active, active),
      driver_number = CASE WHEN p_driver_number = -1 THEN driver_number ELSE p_driver_number END,
      photo_url = CASE WHEN p_photo_url = '__KEEP__' THEN photo_url ELSE p_photo_url END,
      team_id = CASE WHEN p_team_id = '__KEEP__' THEN team_id ELSE NULLIF(p_team_id, '') END
  WHERE id = p_driver_id;
END;
$$;

-- RPCs da Torcida (A04)
CREATE OR REPLACE FUNCTION public.get_fan_stats(p_championship_id TEXT, p_voter_key TEXT)
RETURNS TABLE (
  driver_id TEXT,
  likes BIGINT,
  favorites BIGINT,
  viewer_liked BOOLEAN,
  viewer_favorited BOOLEAN
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    d.id AS driver_id,
    count(v.id) FILTER (WHERE v.reaction = 'like')::BIGINT AS likes,
    count(v.id) FILTER (WHERE v.reaction = 'favorite')::BIGINT AS favorites,
    EXISTS (
      SELECT 1 FROM public.fan_votes l
      WHERE l.driver_id = d.id AND l.voter_key = p_voter_key AND l.reaction = 'like'
    ) AS viewer_liked,
    EXISTS (
      SELECT 1 FROM public.fan_votes f
      WHERE f.driver_id = d.id AND f.voter_key = p_voter_key AND f.reaction = 'favorite'
    ) AS viewer_favorited
  FROM public.drivers d
  LEFT JOIN public.fan_votes v ON v.driver_id = d.id
  WHERE d.championship_id = p_championship_id AND d.active = true
  GROUP BY d.id;
$$;

CREATE OR REPLACE FUNCTION public.toggle_fan_vote(
  p_championship_id TEXT,
  p_driver_id TEXT,
  p_voter_key TEXT,
  p_reaction TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_deleted TEXT;
BEGIN
  IF p_reaction NOT IN ('like', 'favorite') THEN
    RAISE EXCEPTION 'Reação inválida.';
  END IF;
  DELETE FROM public.fan_votes
  WHERE driver_id = p_driver_id AND voter_key = p_voter_key AND reaction = p_reaction
  RETURNING id INTO v_deleted;
  IF v_deleted IS NOT NULL THEN RETURN false; END IF;

  INSERT INTO public.fan_votes (id, championship_id, driver_id, voter_key, reaction)
  VALUES ('fv_' || encode(gen_random_bytes(6), 'hex'), p_championship_id, p_driver_id, p_voter_key, p_reaction)
  ON CONFLICT DO NOTHING;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_fan_comment(
  p_championship_id TEXT,
  p_driver_id TEXT,
  p_voter_key TEXT,
  p_display_name TEXT,
  p_body TEXT
)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE
  v_name TEXT;
  v_body TEXT;
  v_rate TEXT;
  v_id TEXT;
  v_now TIMESTAMPTZ := now();
BEGIN
  v_name := regexp_replace(btrim(coalesce(p_display_name, '')), '\s+', ' ', 'g');
  v_body := btrim(coalesce(p_body, ''));
  IF char_length(v_name) < 2 OR char_length(v_name) > 60 THEN
    RAISE EXCEPTION 'Informe seu nome ou apelido (entre 2 e 60 caracteres).';
  END IF;
  IF char_length(v_body) < 3 OR char_length(v_body) > 400 THEN
    RAISE EXCEPTION 'O comentário deve ter entre 3 e 400 caracteres.';
  END IF;

  INSERT INTO public.fan_comment_rate_limits (voter_key, last_comment_at)
  VALUES (p_voter_key, v_now)
  ON CONFLICT (voter_key) DO UPDATE
    SET last_comment_at = EXCLUDED.last_comment_at
    WHERE public.fan_comment_rate_limits.last_comment_at <= v_now - interval '30 seconds'
  RETURNING voter_key INTO v_rate;

  IF v_rate IS NULL THEN
    RAISE EXCEPTION 'Aguarde 30 segundos antes de enviar outro comentário.';
  END IF;

  v_id := 'fc_' || encode(gen_random_bytes(6), 'hex');
  INSERT INTO public.fan_comments (id, championship_id, driver_id, display_name, body, created_at)
  VALUES (v_id, p_championship_id, p_driver_id, v_name, v_body, v_now);

  RETURN jsonb_build_object(
    'id', v_id,
    'championship_id', p_championship_id,
    'driver_id', p_driver_id,
    'display_name', v_name,
    'body', v_body,
    'created_at', v_now
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_delete_fan_comment(p_token TEXT, p_comment_id TEXT)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_champ_id TEXT;
BEGIN
  SELECT championship_id INTO v_champ_id FROM public.fan_comments WHERE id = p_comment_id;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);
  DELETE FROM public.fan_comments WHERE id = p_comment_id;
END;
$$;
