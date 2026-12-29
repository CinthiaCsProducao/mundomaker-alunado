-- Estoque - PARTE 3: página pública de retirada (com código de acesso)
create or replace function public.estoque_publico_dados(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from public.estoque_config where id = 1 and codigo is not null and codigo = btrim(coalesce(p_codigo, ''))) then
    raise exception 'Código inválido';
  end if;
  return jsonb_build_object(
    'pessoas', coalesce((select jsonb_agg(nome order by nome) from public.estoque_pessoas where ativo), '[]'::jsonb),
    'itens', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', nome, 'categoria', categoria, 'unidade', unidade,
               'local', local_armazenamento, 'foto', foto_path, 'saldo', saldo) order by nome) from public.estoque_itens where ativo), '[]'::jsonb)
  );
end
$fn$;
revoke all on function public.estoque_publico_dados(text) from public;
grant execute on function public.estoque_publico_dados(text) to anon, authenticated;

create or replace function public.estoque_publico_retirar(p_codigo text, p_pessoa text, p_item uuid, p_qtd numeric, p_obs text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
begin
  if not exists (select 1 from public.estoque_config where id = 1 and codigo is not null and codigo = btrim(coalesce(p_codigo, ''))) then
    raise exception 'Código inválido';
  end if;
  if not exists (select 1 from public.estoque_pessoas where ativo and nome = p_pessoa) then
    raise exception 'Escolha seu nome na lista';
  end if;
  return public.estoque_aplicar(p_item, 'retirada', p_qtd, p_pessoa, p_obs, 'publico', null);
end
$fn$;
revoke all on function public.estoque_publico_retirar(text, text, uuid, numeric, text) from public;
grant execute on function public.estoque_publico_retirar(text, text, uuid, numeric, text) to anon, authenticated;
