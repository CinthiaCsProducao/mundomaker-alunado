-- Estoque - PARTE 4: ficha do item (NF, valor, fornecedor e vínculo com os cards de compra)
alter table public.estoque_movimentos
  add column if not exists nota_fiscal text,
  add column if not exists valor_unit numeric,
  add column if not exists fornecedor text,
  add column if not exists card_id uuid;
alter table public.compras_cards add column if not exists estoque_item_id uuid;
update public.compras_cards c set estoque_item_id = i.id from public.estoque_itens i where i.card_aberto_id = c.id and c.estoque_item_id is null;
create index if not exists compras_cards_estoque_item_idx on public.compras_cards (estoque_item_id);
