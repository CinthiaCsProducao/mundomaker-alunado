-- Acompanhamento público da solicitação (protocolo + e-mail do solicitante)
create or replace function public.acompanhar_solicitacao(p_protocolo text, p_email text)
returns jsonb language plpgsql security definer set search_path = public as $fn$
declare v_prot text := upper(btrim(coalesce(p_protocolo, ''))); v_email text := lower(btrim(coalesce(p_email, ''))); v_res jsonb;
begin
  if v_prot = '' or v_email = '' then raise exception 'Informe o protocolo e o e-mail'; end if;
  select jsonb_build_object(
    'protocolo', v_prot,
    'solicitante', min(c.solicitante_nome),
    'area', min(c.area),
    'finalidade', min(c.finalidade),
    'categoria', min(c.categoria),
    'pedido', min(c.pedido_original),
    'prazo_ideal', min(c.prazo_ideal),
    'criado_em', min(c.criado_em),
    'itens', jsonb_agg(jsonb_build_object(
      'nome', coalesce(nullif(c.nome_fantasia, ''), c.nome),
      'fase', (select f.label from public.compras_fases f where f.id = c.status),
      'cancelada', coalesce((select f.cancelada or f.label ilike '%cancel%' from public.compras_fases f where f.id = c.status), false),
      'final', coalesce((select f.final from public.compras_fases f where f.id = c.status), false),
      'responsavel', c.responsavel_nome,
      'historico', coalesce((select jsonb_agg(jsonb_build_object('fase', f2.label, 'em', m.em) order by m.em)
                               from public.compras_movimentos m join public.compras_fases f2 on f2.id = m.para where m.card_id = c.id), '[]'::jsonb)
    ) order by c.criado_em)
  ) into v_res
  from public.compras_cards c
  where c.origem = 'formulario' and c.protocolo = v_prot and lower(c.solicitante_email) = v_email;
  if v_res is null or v_res->'itens' is null or jsonb_typeof(v_res->'itens') <> 'array' then
    raise exception 'Solicitação não encontrada. Confira o protocolo e o e-mail usado no pedido.';
  end if;
  return v_res;
end
$fn$;
revoke all on function public.acompanhar_solicitacao(text, text) from public;
grant execute on function public.acompanhar_solicitacao(text, text) to anon, authenticated;
