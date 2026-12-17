-- =====================================================================
-- ORYON Studio — excluir um lançamento (parcela) individual (16/12/2026)
--  • Se for a única parcela da cobrança → mesma regra de delete_invoice
--  • Se houver outras → remove só esta parcela e reduz o total da cobrança
--    (via adjustment), mantendo faturamento e totais coerentes
--  • Nunca exclui lançamento com pagamento registrado
-- =====================================================================
create or replace function public.delete_installment(p_installment uuid)
returns text language plpgsql security definer set search_path = public as $$
declare ins installments%rowtype; v_count int;
begin
  select * into ins from installments where id = p_installment and user_id = auth.uid();
  if not found then raise exception 'Lançamento não encontrado'; end if;
  if exists (select 1 from payments where installment_id = p_installment) then
    raise exception 'Este lançamento já tem pagamento registrado. Exclua o pagamento antes.';
  end if;
  select count(*) into v_count from installments where invoice_id = ins.invoice_id;
  if v_count <= 1 then
    return delete_invoice(ins.invoice_id);
  end if;
  delete from installments where id = p_installment;
  update invoices
     set adjustment = adjustment - ins.amount,
         adjustment_note = trim(both ' ' from coalesce(adjustment_note || ' · ', '') || 'Lançamento excluído (' || coalesce(ins.label, 'parcela ' || ins.number) || ')')
   where id = ins.invoice_id;
  return 'parcela';
end $$;
revoke execute on function public.delete_installment(uuid) from public, anon;
grant execute on function public.delete_installment(uuid) to authenticated;
