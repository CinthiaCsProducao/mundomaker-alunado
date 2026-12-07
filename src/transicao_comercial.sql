-- Documento de Transição (Comercial -> Sucesso do Cliente)
-- Formulário público /comercial (com código de acesso) -> fila de aprovação na Base Escolas.

-- 1) Código de acesso (guardado só no banco; ninguém lê pelo navegador) --------------------------
CREATE TABLE IF NOT EXISTS public.config_publica (chave text PRIMARY KEY, valor text NOT NULL);
ALTER TABLE public.config_publica ENABLE ROW LEVEL SECURITY;   -- sem policies: só funções internas acessam

-- 2) Fila de envios -------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transicoes_comercial (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_em   timestamptz NOT NULL DEFAULT now(),
  dados       jsonb NOT NULL,
  status      text  NOT NULL DEFAULT 'pendente',   -- pendente | criada | recusada
  escola_id   text,
  tratado_por text,
  tratado_em  timestamptz
);
ALTER TABLE public.transicoes_comercial ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tc_sel ON public.transicoes_comercial;
DROP POLICY IF EXISTS tc_upd ON public.transicoes_comercial;
CREATE POLICY tc_sel ON public.transicoes_comercial FOR SELECT TO authenticated
  USING (public.has_perm('baseEscolas') OR public.is_admin());
CREATE POLICY tc_upd ON public.transicoes_comercial FOR UPDATE TO authenticated
  USING (public.has_perm('baseEscolas') OR public.is_admin())
  WITH CHECK (public.has_perm('baseEscolas') OR public.is_admin());
-- sem policy de INSERT/DELETE: o público só envia pela função abaixo

-- 3) Conferência do código (5 erros em 15 min bloqueiam por 15 min) --------------------------------
CREATE OR REPLACE FUNCTION public.transicao_codigo_ok(p_codigo text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cod text; falhas int;
BEGIN
  SELECT valor INTO cod FROM config_publica WHERE chave = 'codigo_transicao';
  IF cod IS NULL OR length(trim(cod)) < 4 THEN RETURN 'nao_configurado'; END IF;
  SELECT count(*) INTO falhas FROM tentativas_cnpj
    WHERE escola_id = 'transicao' AND criado_em > now() - interval '15 minutes';
  IF falhas >= 10 THEN RETURN 'bloqueado'; END IF;
  IF lower(trim(coalesce(p_codigo, ''))) = lower(trim(cod)) THEN RETURN 'ok'; END IF;
  INSERT INTO tentativas_cnpj(escola_id) VALUES ('transicao');
  DELETE FROM tentativas_cnpj WHERE criado_em < now() - interval '2 days';
  RETURN 'incorreto';
END $$;
REVOKE ALL ON FUNCTION public.transicao_codigo_ok(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.validar_codigo_transicao(p_codigo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE st text;
BEGIN
  st := public.transicao_codigo_ok(p_codigo);
  RETURN jsonb_build_object('ok', st = 'ok', 'motivo', st);
END $$;
REVOKE ALL ON FUNCTION public.validar_codigo_transicao(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validar_codigo_transicao(text) TO anon, authenticated;

-- 4) Envio público ---------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enviar_transicao(p_codigo text, p_dados jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE st text; d jsonb; cnpj text; n int; segs jsonb;
BEGIN
  st := public.transicao_codigo_ok(p_codigo);
  IF st <> 'ok' THEN RETURN jsonb_build_object('ok', false, 'motivo', st); END IF;
  IF coalesce((p_dados->>'consentimento')::boolean, false) IS NOT TRUE THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'sem_consentimento');
  END IF;

  cnpj := regexp_replace(coalesce(p_dados->>'cnpj', ''), '\D', '', 'g');
  IF length(cnpj) <> 14 THEN RETURN jsonb_build_object('ok', false, 'motivo', 'cnpj'); END IF;
  n := coalesce(nullif(p_dados->>'num_alunos', '')::int, 0);
  IF n < 1 OR n > 100000 THEN RETURN jsonb_build_object('ok', false, 'motivo', 'alunos'); END IF;
  IF coalesce(trim(p_dados->>'nome'), '') = '' OR coalesce(trim(p_dados->>'vendedor_nome'), '') = '' THEN
    RETURN jsonb_build_object('ok', false, 'motivo', 'obrigatorio');
  END IF;

  segs := CASE WHEN jsonb_typeof(p_dados->'segmentos') = 'array' THEN p_dados->'segmentos' ELSE '[]'::jsonb END;
  IF jsonb_array_length(segs) > 6 THEN segs := '[]'::jsonb; END IF;

  d := jsonb_build_object(
    'vendedor_nome',  left(p_dados->>'vendedor_nome', 150),
    'vendedor_email', left(p_dados->>'vendedor_email', 200),
    'nome',           left(p_dados->>'nome', 200),
    'cnpj',           cnpj,
    'cep',            left(p_dados->>'cep', 20),
    'logradouro',     left(p_dados->>'logradouro', 200),
    'numero',         left(p_dados->>'numero', 20),
    'complemento',    left(p_dados->>'complemento', 100),
    'bairro',         left(p_dados->>'bairro', 100),
    'cidade',         left(p_dados->>'cidade', 100),
    'uf',             left(p_dados->>'uf', 2),
    'contato_nome',     left(p_dados->>'contato_nome', 150),
    'contato_cargo',    left(p_dados->>'contato_cargo', 100),
    'contato_email',    left(p_dados->>'contato_email', 200),
    'contato_telefone', left(p_dados->>'contato_telefone', 40),
    'num_alunos',     n,
    'segmentos',      segs,
    'duracao_aula',   left(p_dados->>'duracao_aula', 100),
    'programa',       left(p_dados->>'programa', 60),
    'validade',       left(p_dados->>'validade', 10),
    'usa_arquitetura', left(p_dados->>'usa_arquitetura', 200),
    'formacao_local', left(p_dados->>'formacao_local', 100),
    'contexto',       left(p_dados->>'contexto', 4000),
    'consentimento_em', now()
  );
  INSERT INTO transicoes_comercial(dados) VALUES (d);
  RETURN jsonb_build_object('ok', true);
END $$;
REVOKE ALL ON FUNCTION public.enviar_transicao(text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enviar_transicao(text, jsonb) TO anon, authenticated;

-- 5) Aviso no sino quando chega um envio novo ---------------------------------------------------------
CREATE OR REPLACE FUNCTION public.avisar_transicao()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notificacoes (tipo, titulo, mensagem)
  VALUES ('formulario', 'Novo documento de transição: ' || coalesce(new.dados->>'nome', 'escola'),
          'Enviado por ' || coalesce(new.dados->>'vendedor_nome', 'Comercial') || '. Abra Base Escolas > Transições para criar a escola.');
  RETURN new;
END $$;
DROP TRIGGER IF EXISTS avisar_transicao ON public.transicoes_comercial;
CREATE TRIGGER avisar_transicao AFTER INSERT ON public.transicoes_comercial
FOR EACH ROW EXECUTE FUNCTION public.avisar_transicao();

-- 6) DEFINA O CÓDIGO DE ACESSO (troque o texto entre aspas; mínimo 4 caracteres) -------------------------
-- INSERT INTO public.config_publica(chave, valor) VALUES ('codigo_transicao', 'TROQUE-ESTE-CODIGO')
--   ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor;
