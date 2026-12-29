-- Estoque - PARTE 5: funções de movimentação com NF / valor / fornecedor
drop function if exists public.estoque_movimentar(uuid, text, numeric, text);
drop function if exists public.estoque_aplicar(uuid, text, numeric, text, text, text, text);

create or replace function public.estoque_aplicar(p_item uuid, p_tipo text, p_valor numeric, p_pessoa text, p_obs text, p_origem text, p_email text,
  p_nf text default null, p_valor_unit numeric default null, p_fornecedor text default null, p_card uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_it public.estoque_itens%rowtype;
  v_novo numeric;
  v_delta numeric;
  v_fase text;
  v_card_ok boolean := false;
  v_card uuid;
  v_prot text;
  v_criou boolean := false;
begin
  select * into v_it from public.estoque_itens where id = p_item and ativo for update;
  if not found then raise exception 'Item não encontrado'; end if;
  if p_valor is null or p_valor < 0 or p_valor > 1000000 then raise exception 'Quantidade inválida'; end if;
  if p_valor_unit is not null and (p_valor_unit < 0 or p_valor_unit > 10000000) then raise exception 'Valor inválido'; end if;
  if p_tipo = 'retirada' then
    if p_valor <= 0 then raise exception 'Informe a quantidade'; end if;
    if p_valor > v_it.saldo then raise exception 'Saldo insuficiente: há % % em estoque', v_it.saldo, v_it.unidade; end if;
    v_delta := -p_valor; v_novo := v_it.saldo - p_valor;
  elsif p_tipo = 'entrada' then
    if p_valor <= 0 then raise exception 'Informe a quantidade'; end if;
    v_delta := p_valor; v_novo := v_it.saldo + p_valor;
  elsif p_tipo = 'ajuste' then
    v_novo := p_valor; v_delta := p_valor - v_it.saldo;
  else raise exception 'Tipo inválido'; end if;

  perform set_config('app.estoque_rpc', 'on', true);
  update public.estoque_itens set saldo = v_novo where id = p_item;
  if p_tipo = 'entrada' and p_valor_unit is not null then
    update public.estoque_itens set preco_habitual = p_valor_unit,
      fornecedor = coalesce(nullif(btrim(p_fornecedor), ''), fornecedor) where id = p_item;
  end if;
  insert into public.estoque_movimentos (item_id, tipo, quantidade, saldo_apos, pessoa, obs, origem, por_email, nota_fiscal, valor_unit, fornecedor, card_id)
  values (p_item, p_tipo, v_delta, v_novo, left(p_pessoa, 120), left(p_obs, 300), p_origem, p_email,
          left(p_nf, 60), case when p_tipo = 'entrada' then p_valor_unit end, left(p_fornecedor, 120), p_card);

  if v_novo <= v_it.minimo then
    select (c.id is not null and not exists (
             select 1 from public.compras_fases f where f.id = c.status and (f.final or f.cancelada or f.label ilike '%cancel%')))
      into v_card_ok
      from public.compras_cards c where c.id = v_it.card_aberto_id;
    if not coalesce(v_card_ok, false) then
      select id into v_fase from public.compras_fases where quadro = 'vila_madalena' order by ordem limit 1;
      v_prot := 'EST-' || nextval('public.compras_estoque_seq')::text;
      insert into public.compras_cards (
        ppi_nome, mtr_id, nome, grupo, especificacao, unidade, qtd_necessaria, qtd_com_10, ultimo_valor,
        cotacoes, status, criado_por, origem, quadro, protocolo, estoque_item_id
      ) values (
        'Estoque', 'EST-' || v_prot, v_it.nome, v_it.categoria,
        'Reposição automática de estoque. Saldo atual: ' || v_novo || ' ' || v_it.unidade || ' (mínimo: ' || v_it.minimo || ').'
          || case when v_it.local_armazenamento is not null then ' Local: ' || v_it.local_armazenamento || '.' else '' end
          || case when v_it.fornecedor is not null then ' Fornecedor habitual: ' || v_it.fornecedor || '.' else '' end,
        v_it.unidade, 0, 0, v_it.preco_habitual,
        '[{},{},{}]'::jsonb, v_fase, 'estoque (automático)', 'estoque', 'vila_madalena', v_prot, p_item
      ) returning id into v_card;
      update public.estoque_itens set card_aberto_id = v_card where id = p_item;
      v_criou := true;
      insert into public.notificacoes (tipo, titulo, mensagem, destinatario)
      select 'compras', 'Estoque no mínimo: ' || v_it.nome,
             'Saldo ' || v_novo || ' ' || v_it.unidade || ' (mínimo ' || v_it.minimo || '). Card ' || v_prot || ' aberto em Compras Vila Madalena.', u.email
        from public.usuarios u
       where coalesce(u.ativo, true) = true and (u.permissoes->>'comprasVM' = 'true' or u.permissoes->>'admin' = 'true');
    end if;
  end if;
  return jsonb_build_object('saldo', v_novo, 'card_criado', v_criou, 'protocolo', v_prot);
end
$fn$;
revoke all on function public.estoque_aplicar(uuid, text, numeric, text, text, text, text, text, numeric, text, uuid) from public, anon, authenticated;

create or replace function public.estoque_movimentar(p_item uuid, p_tipo text, p_valor numeric, p_obs text,
  p_nf text default null, p_valor_unit numeric default null, p_fornecedor text default null, p_card uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare v_email text := lower(coalesce(auth.jwt()->>'email', '')); v_nome text;
begin
  if not (public.has_perm('comprasVM') or public.is_admin()) then raise exception 'Sem permissão'; end if;
  select coalesce(nullif(nome, ''), email) into v_nome from public.usuarios where lower(email) = v_email;
  return public.estoque_aplicar(p_item, p_tipo, p_valor, coalesce(v_nome, v_email), p_obs, 'interno', v_email, p_nf, p_valor_unit, p_fornecedor, p_card);
end
$fn$;
revoke all on function public.estoque_movimentar(uuid, text, numeric, text, text, numeric, text, uuid) from public, anon;
grant execute on function public.estoque_movimentar(uuid, text, numeric, text, text, numeric, text, uuid) to authenticated;
