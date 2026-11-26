
CREATE OR REPLACE FUNCTION public.revert_installment_payment(
  p_installment_id uuid,
  p_admin_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_inst RECORD;
  v_enrollment RECORD;
BEGIN
  IF NOT (has_role(p_admin_id, 'admin') OR has_role(p_admin_id, 'finance')) THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  SELECT id, enrollment_id, user_id, amount, status, installment_number
    INTO v_inst
    FROM installments
   WHERE id = p_installment_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Parcela não encontrada';
  END IF;

  IF v_inst.status <> 'pago' THEN
    RAISE EXCEPTION 'Somente parcelas com status "pago" podem ser revertidas (status atual: %)', v_inst.status;
  END IF;

  IF EXISTS (
    SELECT 1 FROM installments
    WHERE enrollment_id = v_inst.enrollment_id
      AND installment_number > v_inst.installment_number
      AND status = 'pago'
  ) THEN
    RAISE EXCEPTION 'Existem parcelas posteriores já pagas. Reverta-as primeiro.';
  END IF;

  -- Revert installment status
  UPDATE installments
     SET status = 'pendente',
         paid_at = NULL,
         updated_at = now()
   WHERE id = p_installment_id;

  -- Delete payment record
  DELETE FROM payments WHERE installment_id = p_installment_id;

  -- Delete associated payment receipts so student can re-submit
  DELETE FROM payment_receipts WHERE installment_id = p_installment_id;

  -- Handle first installment (enrollment activation revert)
  IF v_inst.installment_number = 1 THEN
    SELECT id, status, course_id, user_id INTO v_enrollment
      FROM enrollments WHERE id = v_inst.enrollment_id FOR UPDATE;

    IF v_enrollment.status = 'ativa' THEN
      IF NOT EXISTS (
        SELECT 1 FROM installments
        WHERE enrollment_id = v_inst.enrollment_id
          AND id <> p_installment_id
          AND status = 'pago'
      ) THEN
        UPDATE enrollments SET status = 'pendente_pagamento', updated_at = now()
          WHERE id = v_inst.enrollment_id;

        UPDATE applications SET status = 'APPROVED_PENDING_PAYMENT'
          WHERE user_id = v_enrollment.user_id
            AND course_id = v_enrollment.course_id
            AND status = 'ENROLLED';

        INSERT INTO audit_logs (user_id, action, entity, entity_id, old_value, new_value)
        VALUES (p_admin_id, 'REVERT_ENROLLMENT_ACTIVATION', 'enrollments', v_inst.enrollment_id::text,
          '{"status":"ativa"}'::jsonb,
          jsonb_build_object('status', 'pendente_pagamento', 'reason', p_reason));
      END IF;
    END IF;
  END IF;

  INSERT INTO audit_logs (user_id, action, entity, entity_id, old_value, new_value)
  VALUES (
    p_admin_id,
    'REVERT_INSTALLMENT_PAYMENT',
    'installments',
    p_installment_id::text,
    jsonb_build_object('status', 'pago'),
    jsonb_build_object('status', 'pendente', 'reason', p_reason)
  );
END;
$function$;
