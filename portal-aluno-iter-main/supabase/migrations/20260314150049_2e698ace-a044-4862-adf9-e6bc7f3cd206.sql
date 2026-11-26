
-- Add discount_percent column to payments
ALTER TABLE public.payments ADD COLUMN discount_percent numeric DEFAULT 0;

-- Create bulk payment RPC
CREATE OR REPLACE FUNCTION public.confirm_bulk_payment(
  p_installment_ids uuid[],
  p_discount_percent numeric,
  p_payment_method text,
  p_payment_date date,
  p_notes text,
  p_admin_id uuid
)
RETURNS uuid[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_inst RECORD;
  v_payment_id uuid;
  v_payment_ids uuid[] := '{}';
  v_discounted_amount numeric;
  v_enrollment RECORD;
BEGIN
  IF p_discount_percent < 0 OR p_discount_percent > 100 THEN
    RAISE EXCEPTION 'Percentual de desconto inválido: %', p_discount_percent;
  END IF;

  IF array_length(p_installment_ids, 1) IS NULL OR array_length(p_installment_ids, 1) = 0 THEN
    RAISE EXCEPTION 'Nenhuma parcela selecionada';
  END IF;

  -- Verify admin role
  IF NOT (has_role(p_admin_id, 'admin') OR has_role(p_admin_id, 'finance')) THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  FOR v_inst IN
    SELECT id, enrollment_id, user_id, amount, status, installment_number
      FROM installments
     WHERE id = ANY(p_installment_ids)
     ORDER BY installment_number
     FOR UPDATE
  LOOP
    IF v_inst.status = 'pago' THEN
      RAISE EXCEPTION 'Parcela % já está paga', v_inst.installment_number;
    END IF;

    IF v_inst.status NOT IN ('pendente', 'atrasado') THEN
      RAISE EXCEPTION 'Parcela % com status inválido: %', v_inst.installment_number, v_inst.status;
    END IF;

    v_discounted_amount := round(v_inst.amount * (1 - p_discount_percent / 100), 2);

    INSERT INTO payments (installment_id, user_id, amount, payment_method, payment_date, paid_by, notes, discount_percent)
    VALUES (v_inst.id, v_inst.user_id, v_discounted_amount, p_payment_method, p_payment_date, p_admin_id,
      COALESCE(p_notes, '') || CASE WHEN p_discount_percent > 0 THEN ' | Desconto: ' || p_discount_percent || '%' ELSE '' END,
      p_discount_percent)
    RETURNING id INTO v_payment_id;

    v_payment_ids := v_payment_ids || v_payment_id;

    UPDATE installments
       SET status = 'pago',
           paid_at = p_payment_date::timestamptz,
           updated_at = now()
     WHERE id = v_inst.id;

    -- If installment 1, activate enrollment
    IF v_inst.installment_number = 1 THEN
      SELECT id, status, course_id, user_id INTO v_enrollment
        FROM enrollments WHERE id = v_inst.enrollment_id FOR UPDATE;

      IF v_enrollment.status = 'pendente_pagamento' THEN
        UPDATE enrollments SET status = 'ativa', updated_at = now() WHERE id = v_inst.enrollment_id;

        UPDATE applications SET status = 'ENROLLED'
          WHERE user_id = v_enrollment.user_id
            AND course_id = v_enrollment.course_id
            AND status = 'APPROVED_PENDING_PAYMENT';

        INSERT INTO audit_logs (user_id, action, entity, entity_id, old_value, new_value)
        VALUES (p_admin_id, 'ACTIVATE_ENROLLMENT', 'enrollments', v_inst.enrollment_id::text,
          '{"status":"pendente_pagamento"}'::jsonb, '{"status":"ativa"}'::jsonb);
      END IF;
    END IF;
  END LOOP;

  -- Single audit log for the bulk operation
  INSERT INTO audit_logs (user_id, action, entity, entity_id, old_value, new_value)
  VALUES (
    p_admin_id,
    'CONFIRM_BULK_PAYMENT',
    'installments',
    array_to_string(p_installment_ids::text[], ','),
    jsonb_build_object('installment_count', array_length(p_installment_ids, 1)),
    jsonb_build_object(
      'status', 'pago',
      'discount_percent', p_discount_percent,
      'payment_method', p_payment_method,
      'payment_date', p_payment_date,
      'payment_ids', to_jsonb(v_payment_ids)
    )
  );

  RETURN v_payment_ids;
END;
$function$;
