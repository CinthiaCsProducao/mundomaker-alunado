-- Encerrar o ciclo de Compras Produção (arquiva finalizados e cancelados; em andamento continuam)
create or replace function public.compras_encerrar_ciclo(p_nome text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare
  v_nome text := btrim(coalesce(p_nome, ''));
  v_ini timestamptz;
  v_cards jsonb; v_mov jsonb; v_fases jsonb;
  v_total int; v_fin int; v_canc int; v_arq int;
  v_id uuid;
  v_fim_ids text[];
begin
  if not ((public.has_perm('comprasAprovar') and public.has_perm('compras')) or public.is_admin()) then
    raise exception 'Só o gestor pode encerrar o ciclo de compras';
  end if;
  if length(v_nome) < 2 or length(v_nome) > 80 then raise exception 'Dê um nome ao ciclo'; end if;

  select jsonb_agg(to_jsonb(c) order by c.criado_em), count(*) into v_cards, v_total
    from public.compras_cards c where c.quadro = 'producao' and c.ciclo_hist_id is null;
  if v_total = 0 then raise exception 'Não há cards no quadro para encerrar'; end if;

  select jsonb_agg(to_jsonb(m) order by m.em) into v_mov from public.compras_movimentos m
   where m.card_id in (select id from public.compras_cards where quadro = 'producao' and ciclo_hist_id is null);
  select jsonb_agg(to_jsonb(f) order by f.ordem) into v_fases from public.compras_fases f where f.quadro = 'producao';
  select array_agg(id) into v_fim_ids from public.compras_fases where quadro = 'producao' and (final or cancelada or label ilike '%cancel%');
  select count(*) filter (where c.status in (select id from public.compras_fases where quadro = 'producao' and final)),
         count(*) filter (where c.status in (select id from public.compras_fases where quadro = 'producao' and (cancelada or label ilike '%cancel%')))
    into v_fin, v_canc
    from public.compras_cards c where c.quadro = 'producao' and c.ciclo_hist_id is null;
  v_arq := v_fin + v_canc;

  select coalesce((select max(periodo_fim) from public.compras_ciclos_hist where quadro = 'producao' and tipo = 'ciclo'),
                  (select min(criado_em) from public.compras_cards where quadro = 'producao' and ciclo_hist_id is null), now()) into v_ini;

  insert into public.compras_ciclos_hist (quadro, tipo, nome, periodo_inicio, periodo_fim, encerrado_por, resumo, snapshot)
  values ('producao', 'ciclo', v_nome, v_ini, now(), lower(coalesce(auth.jwt()->>'email', '')),
          jsonb_build_object('total', v_total, 'finalizados', v_fin, 'cancelados', v_canc, 'em_andamento', v_total - v_arq),
          jsonb_build_object('cards', coalesce(v_cards, '[]'::jsonb), 'movimentos', coalesce(v_mov, '[]'::jsonb), 'fases', coalesce(v_fases, '[]'::jsonb)))
  returning id into v_id;

  update public.compras_cards set ciclo_hist_id = v_id
   where quadro = 'producao' and ciclo_hist_id is null and status = any (coalesce(v_fim_ids, array[]::text[]));

  return jsonb_build_object('id', v_id, 'arquivados', v_arq, 'em_andamento', v_total - v_arq);
end
$fn$;
revoke all on function public.compras_encerrar_ciclo(text) from public, anon;
grant execute on function public.compras_encerrar_ciclo(text) to authenticated;
