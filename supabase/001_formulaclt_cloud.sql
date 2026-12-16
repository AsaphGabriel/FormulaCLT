-- ============================================================================
-- FormulaCLT v2 — Schema PostgreSQL + Row Level Security (RLS) + RPCs Seguras
-- Banco gratuito Supabase (leitura publica por codigo, escrita apenas por
-- gerenciadores autenticados via usuario + senha, sem e-mail).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tabelas publicas de leitura (RLS bloqueia INSERT/UPDATE/DELETE diretos)
CREATE TABLE IF NOT EXISTS public.championships (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  season_year INTEGER NOT NULL,
  total_stages INTEGER NOT NULL DEFAULT 12,
  scoring_mode TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stages (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES public.championships(id) ON DELETE CASCADE,
  stage_number INTEGER NOT NULL CHECK (stage_number BETWEEN 1 AND 24),
  name TEXT NOT NULL,
  month_label TEXT NOT NULL,
  scheduled_date TEXT,
  status TEXT NOT NULL DEFAULT 'scheduled',
  UNIQUE (championship_id, stage_number)
);

CREATE TABLE IF NOT EXISTS public.drivers (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES public.championships(id) ON DELETE CASCADE,
  official_name TEXT NOT NULL,
  accent_color TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (championship_id, official_name)
);

CREATE TABLE IF NOT EXISTS public.driver_aliases (
  id TEXT PRIMARY KEY,
  championship_id TEXT NOT NULL REFERENCES public.championships(id) ON DELETE CASCADE,
  driver_id TEXT NOT NULL REFERENCES public.drivers(id) ON DELETE CASCADE,
  normalized_name TEXT NOT NULL,
  raw_pdf_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (championship_id, normalized_name)
);

CREATE TABLE IF NOT EXISTS public.sessions (
  id TEXT PRIMARY KEY,
  stage_id TEXT NOT NULL REFERENCES public.stages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  session_type TEXT NOT NULL CHECK (session_type IN ('race', 'qualifying', 'heat')),
  track_name TEXT,
  event_date TEXT,
  source_pdf_name TEXT NOT NULL,
  source_pdf_hash TEXT NOT NULL,
  overall_best_lap_raw_name TEXT,
  overall_best_lap_ms INTEGER,
  imported_by_username TEXT,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (stage_id, source_pdf_hash)
);

CREATE TABLE IF NOT EXISTS public.session_results (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES public.sessions(id) ON DELETE CASCADE,
  driver_id TEXT REFERENCES public.drivers(id) ON DELETE SET NULL,
  raw_name TEXT NOT NULL,
  is_official_driver BOOLEAN NOT NULL DEFAULT false,
  position_raw TEXT NOT NULL,
  position_num INTEGER,
  is_nc BOOLEAN NOT NULL DEFAULT false,
  kart_number INTEGER,
  best_lap_num INTEGER,
  best_lap_ms INTEGER,
  total_time_ms INTEGER,
  gap_raw TEXT,
  interval_raw TEXT,
  last_lap_ms INTEGER,
  total_laps INTEGER,
  avg_speed_kmh DOUBLE PRECISION,
  uf TEXT,
  is_overall_best_lap BOOLEAN NOT NULL DEFAULT false,
  points_awarded DOUBLE PRECISION NOT NULL DEFAULT 0
);

-- 2. Tabelas privadas de gerenciadores (RLS bloqueia 100% do acesso direto via anon)
CREATE TABLE IF NOT EXISTS public.managers (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  is_master BOOLEAN NOT NULL DEFAULT false,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.championship_managers (
  championship_id TEXT NOT NULL REFERENCES public.championships(id) ON DELETE CASCADE,
  manager_id TEXT NOT NULL REFERENCES public.managers(id) ON DELETE CASCADE,
  PRIMARY KEY (championship_id, manager_id)
);

CREATE TABLE IF NOT EXISTS public.manager_sessions (
  token TEXT PRIMARY KEY,
  manager_id TEXT NOT NULL REFERENCES public.managers(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_stages_champ ON public.stages(championship_id);
CREATE INDEX IF NOT EXISTS idx_drivers_champ ON public.drivers(championship_id);
CREATE INDEX IF NOT EXISTS idx_aliases_champ ON public.driver_aliases(championship_id);
CREATE INDEX IF NOT EXISTS idx_sessions_stage ON public.sessions(stage_id);
CREATE INDEX IF NOT EXISTS idx_results_session ON public.session_results(session_id);
CREATE INDEX IF NOT EXISTS idx_results_driver ON public.session_results(driver_id);

-- 3. Row Level Security (RLS)
ALTER TABLE public.championships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_aliases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.managers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.championship_managers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manager_sessions ENABLE ROW LEVEL SECURITY;

-- Leitura publica apenas para dados de campeonato (sem dados pessoais nem credenciais)
DROP POLICY IF EXISTS public_read_championships ON public.championships;
CREATE POLICY public_read_championships ON public.championships FOR SELECT USING (true);

DROP POLICY IF EXISTS public_read_stages ON public.stages;
CREATE POLICY public_read_stages ON public.stages FOR SELECT USING (true);

DROP POLICY IF EXISTS public_read_drivers ON public.drivers;
CREATE POLICY public_read_drivers ON public.drivers FOR SELECT USING (true);

DROP POLICY IF EXISTS public_read_aliases ON public.driver_aliases;
CREATE POLICY public_read_aliases ON public.driver_aliases FOR SELECT USING (true);

DROP POLICY IF EXISTS public_read_sessions ON public.sessions;
CREATE POLICY public_read_sessions ON public.sessions FOR SELECT USING (true);

DROP POLICY IF EXISTS public_read_results ON public.session_results;
CREATE POLICY public_read_results ON public.session_results FOR SELECT USING (true);

-- managers, championship_managers e manager_sessions NAO possuem policy para anon:
-- qualquer SELECT/INSERT/UPDATE/DELETE direto pela anon key e negado automaticamente.

-- 4. Funcoes internas de autorizacao
CREATE OR REPLACE FUNCTION public._require_manager(p_token TEXT)
RETURNS public.managers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_mgr public.managers;
BEGIN
  IF p_token IS NULL OR length(trim(p_token)) < 16 THEN
    RAISE EXCEPTION 'Sessão de gerenciador inválida ou expirada.';
  END IF;

  SELECT m.* INTO v_mgr
  FROM public.manager_sessions s
  JOIN public.managers m ON m.id = s.manager_id
  WHERE s.token = p_token
    AND s.expires_at > now()
    AND m.active = true;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sessão de gerenciador inválida ou expirada.';
  END IF;

  RETURN v_mgr;
END;
$$;

CREATE OR REPLACE FUNCTION public._assert_can_manage_championship(p_token TEXT, p_championship_id TEXT)
RETURNS public.managers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_mgr public.managers;
BEGIN
  v_mgr := public._require_manager(p_token);
  IF v_mgr.is_master THEN
    RETURN v_mgr;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.championship_managers
    WHERE championship_id = p_championship_id AND manager_id = v_mgr.id
  ) THEN
    RAISE EXCEPTION 'Sem permissão para editar este campeonato.';
  END IF;

  RETURN v_mgr;
END;
$$;

-- 5. RPCs de Autenticacao (usuario + senha, sem e-mail)
CREATE OR REPLACE FUNCTION public.login_manager(p_username TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_mgr public.managers;
  v_token TEXT;
  v_champs TEXT[];
BEGIN
  SELECT * INTO v_mgr
  FROM public.managers
  WHERE lower(username) = lower(trim(p_username))
    AND active = true;

  IF NOT FOUND OR v_mgr.password_hash <> crypt(p_password, v_mgr.password_hash) THEN
    PERFORM pg_sleep(0.4);
    RAISE EXCEPTION 'Usuário ou senha inválidos.';
  END IF;

  DELETE FROM public.manager_sessions WHERE expires_at <= now();

  v_token := encode(gen_random_bytes(32), 'hex');
  INSERT INTO public.manager_sessions (token, manager_id, expires_at)
  VALUES (v_token, v_mgr.id, now() + interval '30 days');

  IF v_mgr.is_master THEN
    SELECT coalesce(array_agg(id), ARRAY[]::TEXT[]) INTO v_champs FROM public.championships;
  ELSE
    SELECT coalesce(array_agg(championship_id), ARRAY[]::TEXT[]) INTO v_champs
    FROM public.championship_managers WHERE manager_id = v_mgr.id;
  END IF;

  RETURN jsonb_build_object(
    'token', v_token,
    'manager', jsonb_build_object(
      'id', v_mgr.id,
      'username', v_mgr.username,
      'isMaster', v_mgr.is_master,
      'championshipIds', to_jsonb(v_champs)
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.whoami_manager(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_mgr public.managers;
  v_champs TEXT[];
BEGIN
  v_mgr := public._require_manager(p_token);
  IF v_mgr.is_master THEN
    SELECT coalesce(array_agg(id), ARRAY[]::TEXT[]) INTO v_champs FROM public.championships;
  ELSE
    SELECT coalesce(array_agg(championship_id), ARRAY[]::TEXT[]) INTO v_champs
    FROM public.championship_managers WHERE manager_id = v_mgr.id;
  END IF;

  RETURN jsonb_build_object(
    'id', v_mgr.id,
    'username', v_mgr.username,
    'isMaster', v_mgr.is_master,
    'championshipIds', to_jsonb(v_champs)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.logout_manager(p_token TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  DELETE FROM public.manager_sessions WHERE token = p_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.change_own_password(
  p_token TEXT,
  p_current_password TEXT,
  p_new_password TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_mgr public.managers;
BEGIN
  v_mgr := public._require_manager(p_token);
  IF length(trim(p_new_password)) < 6 THEN
    RAISE EXCEPTION 'A nova senha deve ter pelo menos 6 caracteres.';
  END IF;
  IF v_mgr.password_hash <> crypt(p_current_password, v_mgr.password_hash) THEN
    PERFORM pg_sleep(0.4);
    RAISE EXCEPTION 'Senha atual incorreta.';
  END IF;
  UPDATE public.managers
  SET password_hash = crypt(p_new_password, gen_salt('bf'))
  WHERE id = v_mgr.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_update_stage(
  p_token TEXT,
  p_stage_id TEXT,
  p_status TEXT,
  p_scheduled_date TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_champ_id TEXT;
BEGIN
  SELECT championship_id INTO v_champ_id FROM public.stages WHERE id = p_stage_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Etapa não encontrada.'; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);

  UPDATE public.stages
  SET status = coalesce(p_status, status),
      scheduled_date = NULLIF(trim(coalesce(p_scheduled_date, '')), '')
  WHERE id = p_stage_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_update_result_driver(
  p_token TEXT,
  p_result_id TEXT,
  p_driver_id TEXT,
  p_save_alias BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_champ_id TEXT;
  v_raw_name TEXT;
  v_norm TEXT;
BEGIN
  SELECT st.championship_id, r.raw_name INTO v_champ_id, v_raw_name
  FROM public.session_results r
  JOIN public.sessions s ON s.id = r.session_id
  JOIN public.stages st ON st.id = s.stage_id
  WHERE r.id = p_result_id;

  IF NOT FOUND THEN RAISE EXCEPTION 'Resultado não encontrado.'; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);

  UPDATE public.session_results
  SET driver_id = NULLIF(trim(coalesce(p_driver_id, '')), ''),
      is_official_driver = (NULLIF(trim(coalesce(p_driver_id, '')), '') IS NOT NULL)
  WHERE id = p_result_id;

  IF coalesce(p_save_alias, false) AND NULLIF(trim(coalesce(p_driver_id, '')), '') IS NOT NULL THEN
    v_norm := lower(regexp_replace(trim(regexp_replace(v_raw_name, '\.{2,}$', '')), '[^a-zA-Z0-9\s]', ' ', 'g'));
    v_norm := regexp_replace(v_norm, '\s+', ' ', 'g');
    IF length(v_norm) > 0 THEN
      INSERT INTO public.driver_aliases (id, championship_id, driver_id, normalized_name, raw_pdf_name)
      VALUES ('ali_' || encode(gen_random_bytes(6), 'hex'), v_champ_id, p_driver_id, v_norm, trim(v_raw_name))
      ON CONFLICT (championship_id, normalized_name)
      DO UPDATE SET driver_id = EXCLUDED.driver_id, raw_pdf_name = EXCLUDED.raw_pdf_name;
    END IF;
  END IF;
END;
$$;

-- 6. RPCs de Admin Master (gerenciadores e novos campeonatos)
CREATE OR REPLACE FUNCTION public.admin_list_managers(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_mgr public.managers;
  v_res JSONB;
BEGIN
  v_mgr := public._require_manager(p_token);
  IF NOT v_mgr.is_master THEN
    RAISE EXCEPTION 'Apenas o Admin Master pode gerenciar usuários.';
  END IF;

  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'id', m.id,
      'username', m.username,
      'isMaster', m.is_master,
      'active', m.active,
      'createdAt', m.created_at,
      'championshipIds', coalesce((
        SELECT jsonb_agg(cm.championship_id)
        FROM public.championship_managers cm
        WHERE cm.manager_id = m.id
      ), '[]'::jsonb)
    ) ORDER BY m.created_at ASC
  ), '[]'::jsonb) INTO v_res
  FROM public.managers m;

  RETURN v_res;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_manager(
  p_token TEXT,
  p_username TEXT,
  p_password TEXT,
  p_is_master BOOLEAN,
  p_championship_ids TEXT[]
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_mgr public.managers;
  v_new_id TEXT;
  v_cid TEXT;
BEGIN
  v_mgr := public._require_manager(p_token);
  IF NOT v_mgr.is_master THEN
    RAISE EXCEPTION 'Apenas o Admin Master pode criar gerenciadores.';
  END IF;

  IF length(trim(p_username)) < 3 OR length(trim(p_password)) < 6 THEN
    RAISE EXCEPTION 'Usuário (mín. 3) e senha (mín. 6) são obrigatórios.';
  END IF;

  v_new_id := 'mgr_' || encode(gen_random_bytes(6), 'hex');
  INSERT INTO public.managers (id, username, password_hash, is_master, active)
  VALUES (v_new_id, lower(trim(p_username)), crypt(p_password, gen_salt('bf')), coalesce(p_is_master, false), true);

  IF p_championship_ids IS NOT NULL THEN
    FOREACH v_cid IN ARRAY p_championship_ids LOOP
      INSERT INTO public.championship_managers (championship_id, manager_id)
      VALUES (v_cid, v_new_id)
      ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;

  RETURN jsonb_build_object('id', v_new_id, 'username', lower(trim(p_username)));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_manager(
  p_token TEXT,
  p_manager_id TEXT,
  p_active BOOLEAN,
  p_new_password TEXT,
  p_championship_ids TEXT[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_mgr public.managers;
  v_cid TEXT;
BEGIN
  v_mgr := public._require_manager(p_token);
  IF NOT v_mgr.is_master THEN
    RAISE EXCEPTION 'Apenas o Admin Master pode alterar gerenciadores.';
  END IF;

  UPDATE public.managers
  SET active = coalesce(p_active, active),
      password_hash = CASE
        WHEN p_new_password IS NOT NULL AND length(trim(p_new_password)) >= 6
        THEN crypt(p_new_password, gen_salt('bf'))
        ELSE password_hash
      END
  WHERE id = p_manager_id;

  IF p_championship_ids IS NOT NULL THEN
    DELETE FROM public.championship_managers WHERE manager_id = p_manager_id;
    FOREACH v_cid IN ARRAY p_championship_ids LOOP
      INSERT INTO public.championship_managers (championship_id, manager_id)
      VALUES (v_cid, p_manager_id)
      ON CONFLICT DO NOTHING;
    END LOOP;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_create_championship(
  p_token TEXT,
  p_code TEXT,
  p_name TEXT,
  p_season_year INTEGER,
  p_total_stages INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_mgr public.managers;
  v_id TEXT;
  v_clean_code TEXT;
  v_months TEXT[] := ARRAY['JANEIRO','FEVEREIRO','MARÇO','ABRIL','MAIO','JUNHO','JULHO','AGOSTO','SETEMBRO','OUTUBRO','NOVEMBRO','DEZEMBRO'];
  i INTEGER;
BEGIN
  v_mgr := public._require_manager(p_token);
  IF NOT v_mgr.is_master THEN
    RAISE EXCEPTION 'Apenas o Admin Master pode criar novos campeonatos.';
  END IF;

  v_clean_code := upper(regexp_replace(trim(p_code), '[^A-Za-z0-9_-]', '', 'g'));
  IF length(v_clean_code) < 3 THEN
    RAISE EXCEPTION 'Código do campeonato deve ter ao menos 3 caracteres.';
  END IF;

  v_id := 'champ_' || encode(gen_random_bytes(6), 'hex');
  INSERT INTO public.championships (id, code, name, season_year, total_stages, scoring_mode)
  VALUES (v_id, v_clean_code, upper(trim(p_name)), p_season_year, greatest(1, least(24, p_total_stages)), 'pending');

  FOR i IN 1..greatest(1, least(24, p_total_stages)) LOOP
    INSERT INTO public.stages (id, championship_id, stage_number, name, month_label, status)
    VALUES (
      v_id || '_stg_' || lpad(i::TEXT, 2, '0'),
      v_id,
      i,
      'ETAPA ' || i,
      CASE WHEN i <= 12 THEN v_months[i] ELSE 'ETAPA ' || i END,
      'scheduled'
    );
  END LOOP;

  RETURN jsonb_build_object('id', v_id, 'code', v_clean_code);
END;
$$;

-- 7. RPCs de Gestao do Campeonato (Pilotos, Aliases, Sessoes)
CREATE OR REPLACE FUNCTION public.manage_create_driver(
  p_token TEXT,
  p_championship_id TEXT,
  p_official_name TEXT,
  p_accent_color TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id TEXT;
BEGIN
  PERFORM public._assert_can_manage_championship(p_token, p_championship_id);
  v_id := 'drv_' || encode(gen_random_bytes(6), 'hex');
  INSERT INTO public.drivers (id, championship_id, official_name, accent_color, active)
  VALUES (v_id, p_championship_id, upper(trim(p_official_name)), trim(p_accent_color), true);
  RETURN jsonb_build_object('id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_update_driver(
  p_token TEXT,
  p_driver_id TEXT,
  p_official_name TEXT,
  p_accent_color TEXT,
  p_active BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_champ_id TEXT;
BEGIN
  SELECT championship_id INTO v_champ_id FROM public.drivers WHERE id = p_driver_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Piloto não encontrado.'; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);

  UPDATE public.drivers
  SET official_name = coalesce(upper(trim(p_official_name)), official_name),
      accent_color = coalesce(trim(p_accent_color), accent_color),
      active = coalesce(p_active, active)
  WHERE id = p_driver_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_delete_driver(p_token TEXT, p_driver_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_champ_id TEXT;
BEGIN
  SELECT championship_id INTO v_champ_id FROM public.drivers WHERE id = p_driver_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Piloto não encontrado.'; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);

  IF EXISTS (SELECT 1 FROM public.session_results WHERE driver_id = p_driver_id) THEN
    RAISE EXCEPTION 'Este piloto já possui corridas registradas. Desative-o em vez de excluir.';
  END IF;

  DELETE FROM public.drivers WHERE id = p_driver_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_upsert_alias(
  p_token TEXT,
  p_championship_id TEXT,
  p_driver_id TEXT,
  p_normalized_name TEXT,
  p_raw_pdf_name TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  PERFORM public._assert_can_manage_championship(p_token, p_championship_id);
  INSERT INTO public.driver_aliases (id, championship_id, driver_id, normalized_name, raw_pdf_name)
  VALUES ('ali_' || encode(gen_random_bytes(6), 'hex'), p_championship_id, p_driver_id, trim(p_normalized_name), trim(p_raw_pdf_name))
  ON CONFLICT (championship_id, normalized_name)
  DO UPDATE SET driver_id = EXCLUDED.driver_id, raw_pdf_name = EXCLUDED.raw_pdf_name;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_delete_alias(p_token TEXT, p_alias_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_champ_id TEXT;
BEGIN
  SELECT championship_id INTO v_champ_id FROM public.driver_aliases WHERE id = p_alias_id;
  IF NOT FOUND THEN RETURN; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);
  DELETE FROM public.driver_aliases WHERE id = p_alias_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_import_session(
  p_token TEXT,
  p_stage_id TEXT,
  p_session JSONB,
  p_results JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_champ_id TEXT;
  v_mgr public.managers;
  v_session_id TEXT;
  v_row JSONB;
BEGIN
  SELECT championship_id INTO v_champ_id FROM public.stages WHERE id = p_stage_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Etapa não encontrada.'; END IF;
  v_mgr := public._assert_can_manage_championship(p_token, v_champ_id);

  IF EXISTS (
    SELECT 1 FROM public.sessions
    WHERE stage_id = p_stage_id AND source_pdf_hash = (p_session->>'sourcePdfHash')
  ) THEN
    RAISE EXCEPTION 'Este arquivo PDF já foi importado nesta etapa.';
  END IF;

  v_session_id := 'ses_' || encode(gen_random_bytes(6), 'hex');
  INSERT INTO public.sessions (
    id, stage_id, title, session_type, track_name, event_date,
    source_pdf_name, source_pdf_hash, overall_best_lap_raw_name,
    overall_best_lap_ms, imported_by_username
  ) VALUES (
    v_session_id,
    p_stage_id,
    p_session->>'title',
    p_session->>'sessionType',
    p_session->>'trackName',
    p_session->>'eventDate',
    p_session->>'sourcePdfName',
    p_session->>'sourcePdfHash',
    p_session->>'overallBestLapRawName',
    NULLIF(p_session->>'overallBestLapMs', '')::INTEGER,
    v_mgr.username
  );

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_results) LOOP
    INSERT INTO public.session_results (
      id, session_id, driver_id, raw_name, is_official_driver,
      position_raw, position_num, is_nc, kart_number, best_lap_num,
      best_lap_ms, total_time_ms, gap_raw, interval_raw, last_lap_ms,
      total_laps, avg_speed_kmh, uf, is_overall_best_lap, points_awarded
    ) VALUES (
      'res_' || encode(gen_random_bytes(6), 'hex'),
      v_session_id,
      NULLIF(v_row->>'driverId', ''),
      v_row->>'rawName',
      coalesce((v_row->>'isOfficialDriver')::BOOLEAN, false),
      v_row->>'positionRaw',
      NULLIF(v_row->>'positionNum', '')::INTEGER,
      coalesce((v_row->>'isNc')::BOOLEAN, false),
      NULLIF(v_row->>'kartNumber', '')::INTEGER,
      NULLIF(v_row->>'bestLapNum', '')::INTEGER,
      NULLIF(v_row->>'bestLapMs', '')::INTEGER,
      NULLIF(v_row->>'totalTimeMs', '')::INTEGER,
      NULLIF(v_row->>'gapRaw', ''),
      NULLIF(v_row->>'intervalRaw', ''),
      NULLIF(v_row->>'lastLapMs', '')::INTEGER,
      NULLIF(v_row->>'totalLaps', '')::INTEGER,
      NULLIF(v_row->>'avgSpeedKmh', '')::DOUBLE PRECISION,
      NULLIF(v_row->>'uf', ''),
      coalesce((v_row->>'isOverallBestLap')::BOOLEAN, false),
      0
    );

    IF coalesce((v_row->>'saveAlias')::BOOLEAN, false)
       AND NULLIF(v_row->>'driverId', '') IS NOT NULL
       AND NULLIF(v_row->>'normalizedName', '') IS NOT NULL THEN
      INSERT INTO public.driver_aliases (id, championship_id, driver_id, normalized_name, raw_pdf_name)
      VALUES (
        'ali_' || encode(gen_random_bytes(6), 'hex'),
        v_champ_id,
        v_row->>'driverId',
        v_row->>'normalizedName',
        v_row->>'rawName'
      )
      ON CONFLICT (championship_id, normalized_name)
      DO UPDATE SET driver_id = EXCLUDED.driver_id, raw_pdf_name = EXCLUDED.raw_pdf_name;
    END IF;
  END LOOP;

  UPDATE public.stages SET status = 'completed' WHERE id = p_stage_id;
  RETURN jsonb_build_object('id', v_session_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.manage_delete_session(p_token TEXT, p_session_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_stage_id TEXT;
  v_champ_id TEXT;
BEGIN
  SELECT s.stage_id, st.championship_id INTO v_stage_id, v_champ_id
  FROM public.sessions s
  JOIN public.stages st ON st.id = s.stage_id
  WHERE s.id = p_session_id;

  IF NOT FOUND THEN RETURN; END IF;
  PERFORM public._assert_can_manage_championship(p_token, v_champ_id);

  DELETE FROM public.sessions WHERE id = p_session_id;
  IF NOT EXISTS (SELECT 1 FROM public.sessions WHERE stage_id = v_stage_id) THEN
    UPDATE public.stages SET status = 'scheduled' WHERE id = v_stage_id;
  END IF;
END;
$$;

-- 8. Seed Oficial: Formula CLT 2027 (codigo FCLT27) + 12 Etapas + 13 Pilotos
INSERT INTO public.championships (id, code, name, season_year, total_stages, scoring_mode)
VALUES ('champ_formulaclt_2027', 'FCLT27', 'FÓRMULA CLT', 2027, 12, 'pending')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.stages (id, championship_id, stage_number, name, month_label, status) VALUES
  ('stg_2027_01', 'champ_formulaclt_2027', 1, 'ETAPA 1', 'JANEIRO', 'scheduled'),
  ('stg_2027_02', 'champ_formulaclt_2027', 2, 'ETAPA 2', 'FEVEREIRO', 'scheduled'),
  ('stg_2027_03', 'champ_formulaclt_2027', 3, 'ETAPA 3', 'MARÇO', 'scheduled'),
  ('stg_2027_04', 'champ_formulaclt_2027', 4, 'ETAPA 4', 'ABRIL', 'scheduled'),
  ('stg_2027_05', 'champ_formulaclt_2027', 5, 'ETAPA 5', 'MAIO', 'scheduled'),
  ('stg_2027_06', 'champ_formulaclt_2027', 6, 'ETAPA 6', 'JUNHO', 'scheduled'),
  ('stg_2027_07', 'champ_formulaclt_2027', 7, 'ETAPA 7', 'JULHO', 'scheduled'),
  ('stg_2027_08', 'champ_formulaclt_2027', 8, 'ETAPA 8', 'AGOSTO', 'scheduled'),
  ('stg_2027_09', 'champ_formulaclt_2027', 9, 'ETAPA 9', 'SETEMBRO', 'scheduled'),
  ('stg_2027_10', 'champ_formulaclt_2027', 10, 'ETAPA 10', 'OUTUBRO', 'scheduled'),
  ('stg_2027_11', 'champ_formulaclt_2027', 11, 'ETAPA 11', 'NOVEMBRO', 'scheduled'),
  ('stg_2027_12', 'champ_formulaclt_2027', 12, 'ETAPA 12', 'DEZEMBRO', 'scheduled')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.drivers (id, championship_id, official_name, accent_color, active) VALUES
  ('drv_01', 'champ_formulaclt_2027', 'MATHEUS PERES', '#EF4444', true),
  ('drv_02', 'champ_formulaclt_2027', 'ARTHUR ATAIDE', '#2563EB', true),
  ('drv_03', 'champ_formulaclt_2027', 'PEDRO BOLELLI', '#EAB308', true),
  ('drv_04', 'champ_formulaclt_2027', 'FARID FILHO', '#16A34A', true),
  ('drv_05', 'champ_formulaclt_2027', 'FARID ZAINE', '#F97316', true),
  ('drv_06', 'champ_formulaclt_2027', 'MURILO MARQUES', '#9333EA', true),
  ('drv_07', 'champ_formulaclt_2027', 'ERICK BARROS', '#EC4899', true),
  ('drv_08', 'champ_formulaclt_2027', 'ASAPH GABRIEL', '#06B6D4', true),
  ('drv_09', 'champ_formulaclt_2027', 'ARTHUR JACQUES', '#F8FAFC', true),
  ('drv_10', 'champ_formulaclt_2027', 'FERNANDO FERNANDES', '#3B82F6', true),
  ('drv_11', 'champ_formulaclt_2027', 'LUISNS', '#9CA3AF', true),
  ('drv_12', 'champ_formulaclt_2027', 'YCARO', '#DC2626', true),
  ('drv_13', 'champ_formulaclt_2027', 'BRUNO BARROS', '#22C55E', true)
ON CONFLICT (id) DO NOTHING;

-- 9. Crie seu usuario Admin Master rodando o comando abaixo com a senha que voce escolher:
-- INSERT INTO public.managers (id, username, password_hash, is_master, active)
-- VALUES ('mgr_master', 'asaph', crypt('TROQUE_PELA_SUA_SENHA', gen_salt('bf')), true, true)
-- ON CONFLICT (username) DO NOTHING;
