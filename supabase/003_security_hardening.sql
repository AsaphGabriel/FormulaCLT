-- ============================================================================
-- FormulaCLT v3.1 — Hardening de Seguranca & Remocao de Overloads PGRST203
-- Rodar no Supabase SQL Editor APOS 001 e 002.
-- ============================================================================

-- 1. Remove assinaturas antigas (001) que causam erro PGRST203 de ambiguidade no PostgREST
DROP FUNCTION IF EXISTS public.manage_create_driver(TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.manage_update_driver(TEXT, TEXT, TEXT, TEXT, BOOLEAN);

-- 2. Revoga execucao publica das funcoes internas de autorizacao
REVOKE ALL ON FUNCTION public._require_manager(TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._assert_can_manage_championship(TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- 3. Defesa em profundidade: revoga privilegios diretos de escrita de anon/authenticated
REVOKE INSERT, UPDATE, DELETE ON public.championships, public.stages, public.teams,
  public.drivers, public.driver_aliases, public.sessions, public.session_results,
  public.fan_comments FROM anon, authenticated;

REVOKE ALL ON public.managers, public.championship_managers, public.manager_sessions,
  public.fan_votes, public.fan_comment_rate_limits FROM PUBLIC, anon, authenticated;

-- 4. Constraints anti-XSS e anti-DoS em URLs de imagens (max ~180 KB, sem javascript:/svg inline)
ALTER TABLE public.drivers DROP CONSTRAINT IF EXISTS chk_drivers_photo_url_safe;
ALTER TABLE public.drivers ADD CONSTRAINT chk_drivers_photo_url_safe CHECK (
  photo_url IS NULL OR (
    char_length(photo_url) <= 180000 AND (
      photo_url ~* '^\./teams/[a-z0-9_-]+\.svg$' OR
      photo_url ~* '^https://' OR
      photo_url ~* '^data:image/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$'
    )
  )
);

ALTER TABLE public.teams DROP CONSTRAINT IF EXISTS chk_teams_logo_url_safe;
ALTER TABLE public.teams ADD CONSTRAINT chk_teams_logo_url_safe CHECK (
  logo_url IS NULL OR (
    char_length(logo_url) <= 180000 AND (
      logo_url ~* '^\./teams/[a-z0-9_-]+\.svg$' OR
      logo_url ~* '^https://' OR
      logo_url ~* '^data:image/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$'
    )
  )
);

-- 5. Invalidar sessoes antigas ao trocar propria senha ou ao Admin Master alterar/desativar gerenciador
CREATE OR REPLACE FUNCTION public.change_own_password(
  p_token TEXT,
  p_current_password TEXT,
  p_new_password TEXT
)
RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
AS $$
DECLARE v_mgr public.managers;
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
  -- Revoga outras sessoes antigas mantendo apenas a sessao atual
  DELETE FROM public.manager_sessions WHERE manager_id = v_mgr.id AND token <> p_token;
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
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions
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

  -- Se desativou ou trocou a senha, revoga todas as sessoes ativas daquele gerenciador
  IF p_active = false OR (p_new_password IS NOT NULL AND length(trim(p_new_password)) >= 6) THEN
    DELETE FROM public.manager_sessions WHERE manager_id = p_manager_id;
  END IF;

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
