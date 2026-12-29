-- Compras Vila Madalena: formulário público + campos da solicitação
create sequence if not exists public.compras_protocolo_seq start 1001;

alter table public.compras_cards
  add column if not exists protocolo text,
  add column if not exists origem text not null default 'ppi',
  add column if not exists solicitante_nome text,
  add column if not exists solicitante_email text,
  add column if not exists area text,
  add column if not exists gestor_email text,
  add column if not exists categoria text,
  add column if not exists finalidade text,
  add column if not exists prazo_ideal timestamptz,
  add column if not exists pedido_original text,
  add column if not exists anexos jsonb not null default '[]'::jsonb;

update public.compras_cards set origem = 'manual' where ppi_nome = 'Manual' and origem = 'ppi';

create or replace function public.enviar_solicitacao_compra(p_dados jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_nome text := btrim(coalesce(p_dados->>'nome',''));
  v_email text := lower(btrim(coalesce(p_dados->>'email','')));
  v_gestor text := lower(btrim(coalesce(p_dados->>'gestor_email','')));
  v_area text := btrim(coalesce(p_dados->>'area',''));
  v_cat text := btrim(coalesce(p_dados->>'categoria',''));
  v_fin text := btrim(coalesce(p_dados->>'finalidade',''));
  v_pedido text := btrim(coalesce(p_dados->>'pedido',''));
  v_prazo timestamptz;
  v_links jsonb := '[]'::jsonb;
  v_l text;
  v_prot text;
  v_fase text;
  v_titulo text;
begin
  if coalesce(p_dados->>'site','') <> '' then return 'OK-0'; end if;  -- isca anti-robô
  if length(v_nome) < 2 or length(v_nome) > 120 then raise exception 'Informe seu nome'; end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_email) > 160 then raise exception 'E-mail inválido'; end if;
  if v_gestor !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' or length(v_gestor) > 160 then raise exception 'E-mail do gestor inválido'; end if;
  if v_area = '' or v_cat = '' or v_fin = '' then raise exception 'Preencha área, categoria e finalidade'; end if;
  if length(v_area) > 60 or length(v_cat) > 60 or length(v_fin) > 60 then raise exception 'Valor inválido'; end if;
  if length(v_pedido) < 3 or length(v_pedido) > 5000 then raise exception 'Descreva o pedido (máx. 5000 caracteres)'; end if;
  begin v_prazo := (p_dados->>'prazo')::timestamptz; exception when others then v_prazo := null; end;
  if v_prazo is null then raise exception 'Informe o prazo ideal de entrega'; end if;

  if (select count(*) from public.compras_cards
       where origem = 'formulario' and lower(solicitante_email) = v_email
         and criado_em > now() - interval '1 hour') >= 10 then
    raise exception 'Muitas solicitações em pouco tempo. Tente novamente mais tarde.';
  end if;

  for v_l in select btrim(x) from jsonb_array_elements_text(coalesce(p_dados->'links','[]'::jsonb)) x loop
    if v_l <> '' and length(v_l) <= 500 and jsonb_array_length(v_links) < 3 then
      v_links := v_links || to_jsonb(v_l);
    end if;
  end loop;

  select id into v_fase from public.compras_fases order by ordem limit 1;
  v_prot := 'VM-' || nextval('public.compras_protocolo_seq')::text;
  v_titulo := left(regexp_replace(v_pedido, '\s+', ' ', 'g'), 80);

  insert into public.compras_cards (
    ppi_nome, mtr_id, nome, grupo, especificacao, unidade, qtd_necessaria, qtd_com_10,
    data_necessaria, link, cotacoes, status, criado_por, origem, protocolo,
    solicitante_nome, solicitante_email, area, gestor_email, categoria, finalidade,
    prazo_ideal, pedido_original, anexos
  ) values (
    'Formulário', 'FORM-' || v_prot, v_titulo, v_area, v_pedido, 'Un', 0, 0,
    (v_prazo at time zone 'America/Sao_Paulo')::date, nullif(v_links->>0, ''),
    '[{},{},{}]'::jsonb, v_fase, v_nome || ' (formulário)', 'formulario', v_prot,
    v_nome, v_email, v_area, v_gestor, v_cat, v_fin, v_prazo, v_pedido, v_links
  );

  insert into public.notificacoes (tipo, titulo, mensagem, destinatario)
  select 'compras', 'Nova solicitação de compra ' || v_prot,
         v_nome || ' (' || v_area || ') pediu: ' || left(v_titulo, 60) || '. Abra Compras > Solicitações.', u.email
    from public.usuarios u
   where coalesce(u.ativo, true) = true
     and (u.permissoes->>'compras' = 'true' or u.permissoes->>'admin' = 'true');

  return v_prot;
end $$;

revoke all on function public.enviar_solicitacao_compra(jsonb) from public;
grant execute on function public.enviar_solicitacao_compra(jsonb) to anon, authenticated;
