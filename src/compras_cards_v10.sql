-- Compras v10: dois quadros separados (Compras Produção e Compras Vila Madalena)
alter table public.compras_fases add column if not exists quadro text not null default 'producao';
alter table public.compras_cards add column if not exists quadro text not null default 'producao';

insert into public.compras_fases (id, label, cor, ordem, espera_aprovacao, libera_aprovacao, exige_aprovacao, final, cancelada, quadro) values
  ('vm_nova',      'Nova solicitação',     '#9e9e9e', 1, false, false, false, false, false, 'vila_madalena'),
  ('vm_cotacao',   'Em cotação',           '#1e88e5', 2, false, false, false, false, false, 'vila_madalena'),
  ('vm_aprovacao', 'Aguardando aprovação', '#FFA300', 3, true,  false, false, false, false, 'vila_madalena'),
  ('vm_aprovado',  'Aprovado',             '#39DF18', 4, false, true,  true,  false, false, 'vila_madalena'),
  ('vm_comprado',  'Comprado',             '#7e57c2', 5, false, false, true,  false, false, 'vila_madalena'),
  ('vm_recebido',  'Recebido',             '#2e7d32', 6, false, false, true,  true,  false, 'vila_madalena'),
  ('vm_cancelado', 'Cancelado',            '#c62828', 7, false, false, false, false, true,  'vila_madalena')
on conflict (id) do nothing;

-- solicitações já recebidas pelo formulário vão para o quadro Vila Madalena
update public.compras_cards set quadro = 'vila_madalena', status = 'vm_nova' where origem = 'formulario';

-- quem tem acesso a um dos quadros enxerga as tabelas do Compras
drop policy if exists cc_sel on public.compras_cards;
create policy cc_sel on public.compras_cards for select to authenticated
  using (public.has_perm('compras') or public.has_perm('comprasVM') or public.is_admin());
drop policy if exists cc_ins on public.compras_cards;
create policy cc_ins on public.compras_cards for insert to authenticated
  with check (public.has_perm('compras') or public.has_perm('comprasVM') or public.is_admin());
drop policy if exists cc_upd on public.compras_cards;
create policy cc_upd on public.compras_cards for update to authenticated
  using (public.has_perm('compras') or public.has_perm('comprasVM') or public.is_admin())
  with check (public.has_perm('compras') or public.has_perm('comprasVM') or public.is_admin());
drop policy if exists cf_sel on public.compras_fases;
create policy cf_sel on public.compras_fases for select to authenticated
  using (public.has_perm('compras') or public.has_perm('comprasVM') or public.is_admin());
drop policy if exists cm_sel on public.compras_movimentos;
create policy cm_sel on public.compras_movimentos for select to authenticated
  using (public.has_perm('compras') or public.has_perm('comprasVM') or public.is_admin());
drop policy if exists ca_sel on public.compras_alteracoes;
create policy ca_sel on public.compras_alteracoes for select to authenticated
  using (public.has_perm('compras') or public.has_perm('comprasVM') or public.is_admin());

create or replace function public.compras_responsaveis() returns table (email text, nome text)
language sql stable security definer set search_path = public as $$
  select u.email::text, coalesce(nullif(u.nome::text, ''), u.email::text)
    from public.usuarios u
   where coalesce(u.ativo, true) = true
     and (public.has_perm('compras') or public.has_perm('comprasVM') or public.is_admin())
     and (u.permissoes->>'admin' = 'true' or u.permissoes->>'compras' = 'true' or u.permissoes->>'comprasVM' = 'true')
   order by 2;
$$;
grant execute on function public.compras_responsaveis() to authenticated;

-- formulário público: cria o card no quadro Vila Madalena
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
  if coalesce(p_dados->>'site','') <> '' then return 'OK-0'; end if;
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

  select id into v_fase from public.compras_fases where quadro = 'vila_madalena' order by ordem limit 1;
  v_prot := 'VM-' || nextval('public.compras_protocolo_seq')::text;
  v_titulo := left(regexp_replace(v_pedido, '\s+', ' ', 'g'), 80);

  insert into public.compras_cards (
    ppi_nome, mtr_id, nome, grupo, especificacao, unidade, qtd_necessaria, qtd_com_10,
    data_necessaria, link, cotacoes, status, criado_por, origem, quadro, protocolo,
    solicitante_nome, solicitante_email, area, gestor_email, categoria, finalidade,
    prazo_ideal, pedido_original, anexos
  ) values (
    'Formulário', 'FORM-' || v_prot, v_titulo, v_area, v_pedido, 'Un', 0, 0,
    (v_prazo at time zone 'America/Sao_Paulo')::date, nullif(v_links->>0, ''),
    '[{},{},{}]'::jsonb, v_fase, v_nome || ' (formulário)', 'formulario', 'vila_madalena', v_prot,
    v_nome, v_email, v_area, v_gestor, v_cat, v_fin, v_prazo, v_pedido, v_links
  );

  insert into public.notificacoes (tipo, titulo, mensagem, destinatario)
  select 'compras', 'Nova solicitação de compra ' || v_prot,
         v_nome || ' (' || v_area || ') pediu: ' || left(v_titulo, 60) || '. Abra Compras Vila Madalena.', u.email
    from public.usuarios u
   where coalesce(u.ativo, true) = true
     and (u.permissoes->>'comprasVM' = 'true' or u.permissoes->>'admin' = 'true');

  return v_prot;
end $$;
revoke all on function public.enviar_solicitacao_compra(jsonb) from public;
grant execute on function public.enviar_solicitacao_compra(jsonb) to anon, authenticated;
