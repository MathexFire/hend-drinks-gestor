CREATE OR REPLACE FUNCTION public.hend_delete_sale(p_sale_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_profile_id uuid;
  v_sale public.vendas%rowtype;
  v_item jsonb;
  v_product_id uuid;
  v_quantity integer;
BEGIN
  SELECT p.id INTO v_profile_id
  FROM public.perfis_usuarios AS p
  WHERE p.auth_user_id = auth.uid()
    AND lower(p.status) = 'ativo'
    AND upper(p.cargo) = 'ADM'
  LIMIT 1;

  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'Apenas administradores ativos podem estornar uma venda.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_sale
  FROM public.vendas
  WHERE id = p_sale_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venda não encontrada.';
  END IF;

  IF jsonb_typeof(v_sale.itens) IS DISTINCT FROM 'array'
     OR jsonb_array_length(v_sale.itens) = 0 THEN
    RAISE EXCEPTION 'Esta venda não possui itens detalhados para estornar o estoque.';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_sale.itens)
  LOOP
    BEGIN
      v_product_id := (v_item->>'produto_id')::uuid;
      v_quantity := (v_item->>'quantidade')::integer;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'O histórico desta venda possui um item inválido; nenhum dado foi alterado.';
    END;

    IF v_product_id IS NULL OR v_quantity IS NULL OR v_quantity < 1 THEN
      RAISE EXCEPTION 'O histórico desta venda possui quantidade inválida; nenhum dado foi alterado.';
    END IF;

    UPDATE public.produtos SET estoque = estoque + v_quantity WHERE id = v_product_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Um produto desta venda não existe mais no estoque; nenhum dado foi alterado.';
    END IF;
  END LOOP;

  DELETE FROM public.vendas WHERE id = p_sale_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.hend_delete_sale(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.hend_delete_sale(uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.hend_delete_sale(uuid) TO authenticated, service_role;
