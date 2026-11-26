-- 1. Audit logs: block client-side inserts/updates/deletes
DROP POLICY IF EXISTS "Authenticated can insert audit logs" ON public.audit_logs;
REVOKE INSERT, UPDATE, DELETE ON public.audit_logs FROM authenticated;
REVOKE ALL ON public.audit_logs FROM anon;
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;

-- 2. Harden SECURITY DEFINER functions callable by signed-in users:
--    make the role checks unconditional (they were skipped when auth.uid() was NULL).
CREATE OR REPLACE FUNCTION public.approve_application(p_application_id uuid, p_admin_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_app RECORD;
  v_course RECORD;
  v_enrollment_id uuid;
  v_installment_value numeric;
  v_last_installment_value numeric;
  v_due date;
  v_ref_month date;
BEGIN
  IF auth.uid() IS NULL OR p_admin_id <> auth.uid() THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  IF NOT (has_role(p_admin_id, 'admin') OR has_role(p_admin_id, 'coordinator')) THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  SELECT * INTO v_app FROM applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found'; END IF;

  IF v_app.status = 'ENROLLED' THEN
    RAISE EXCEPTION 'Application já está matriculada';
  END IF;

  IF v_app.status = 'APPROVED_PENDING_PAYMENT' THEN
    RAISE EXCEPTION 'Application já foi aprovada e aguarda pagamento';
  END IF;

  IF v_app.status <> 'PENDING_REVIEW' THEN
    RAISE EXCEPTION 'Status inválido: %', v_app.status;
  END IF;

  IF EXISTS (
    SELECT 1 FROM enrollments
    WHERE user_id = v_app.user_id AND course_id = v_app.course_id AND status IN ('ativa', 'pendente_pagamento')
  ) THEN
    RAISE EXCEPTION 'Usuário já possui matrícula ativa ou pendente neste curso';
  END IF;

  SELECT * INTO v_course FROM courses WHERE id = v_app.course_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;

  IF v_course.total_installments <= 0 THEN
    RAISE EXCEPTION 'Curso com total_installments inválido';
  END IF;

  IF v_course.billing_day IS NULL OR v_course.billing_day < 1 THEN
    v_course.billing_day := 5;
  END IF;

  v_installment_value := round(v_course.total_value / v_course.total_installments, 2);
  v_last_installment_value := v_course.total_value - (v_installment_value * (v_course.total_installments - 1));

  INSERT INTO enrollments (user_id, course_id, course_name, modality, status, installment_value, total_installments, enrollment_date)
  VALUES (v_app.user_id, v_course.id, v_course.name, v_course.modality, 'pendente_pagamento', v_installment_value, v_course.total_installments, CURRENT_DATE)
  RETURNING id INTO v_enrollment_id;

  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE user_id = v_app.user_id AND ra IS NOT NULL
  ) THEN
    PERFORM generate_ra(v_app.user_id);
  END IF;

  FOR i IN 1..v_course.total_installments LOOP
    v_ref_month := date_trunc('month', CURRENT_DATE)::date + ((i - 1) * interval '1 month')::interval;
    v_due := LEAST(
      (date_trunc('month', v_ref_month) + ((v_course.billing_day - 1) * interval '1 day'))::date,
      (date_trunc('month', v_ref_month) + interval '1 month - 1 day')::date
    );

    INSERT INTO installments (enrollment_id, user_id, installment_number, due_date, amount, status, reference_month)
    VALUES (v_enrollment_id, v_app.user_id, i,
      CASE WHEN i = 1 THEN CURRENT_DATE ELSE v_due END,
      CASE WHEN i = v_course.total_installments THEN v_last_installment_value ELSE v_installment_value END,
      'pendente',
      v_ref_month);
  END LOOP;

  IF NOT EXISTS (
    SELECT 1 FROM installments WHERE enrollment_id = v_enrollment_id
  ) THEN
    RAISE EXCEPTION 'Falha ao criar parcelas';
  END IF;

  UPDATE applications SET status = 'APPROVED_PENDING_PAYMENT' WHERE id = p_application_id;

  INSERT INTO audit_logs (user_id, action, entity, entity_id, old_value, new_value)
  VALUES (p_admin_id, 'approve_application', 'applications', p_application_id::text,
    '{"status":"PENDING_REVIEW"}'::jsonb,
    jsonb_build_object('status', 'APPROVED_PENDING_PAYMENT', 'enrollment_id', v_enrollment_id));

  RETURN v_enrollment_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_installment_payment(p_installment_id uuid, p_payment_method text, p_payment_date date, p_notes text, p_admin_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_inst RECORD;
  v_payment_id uuid;
  v_enrollment RECORD;
BEGIN
  IF auth.uid() IS NULL OR p_admin_id <> auth.uid() THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  IF NOT (has_role(p_admin_id, 'admin') OR has_role(p_admin_id, 'finance')) THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  SELECT id, enrollment_id, user_id, amount, status, installment_number
    INTO v_inst
    FROM public.installments
   WHERE id = p_installment_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Installment not found';
  END IF;

  IF v_inst.status = 'pago' THEN
    RAISE EXCEPTION 'Parcela já paga';
  END IF;

  IF v_inst.status NOT IN ('pendente', 'atrasado') THEN
    RAISE EXCEPTION 'Parcela com status inválido para pagamento: %', v_inst.status;
  END IF;

  IF EXISTS (
    SELECT 1 FROM installments
    WHERE enrollment_id = v_inst.enrollment_id
      AND installment_number < v_inst.installment_number
      AND status NOT IN ('pago', 'cancelado', 'suspenso')
  ) THEN
    RAISE EXCEPTION 'Existem parcelas anteriores não pagas. Pague-as primeiro.';
  END IF;

  INSERT INTO public.payments (installment_id, user_id, amount, payment_method, payment_date, paid_by, notes)
  VALUES (p_installment_id, v_inst.user_id, v_inst.amount, p_payment_method, p_payment_date, p_admin_id, p_notes)
  RETURNING id INTO v_payment_id;

  UPDATE public.installments
     SET status = 'pago',
         paid_at = p_payment_date::timestamptz,
         updated_at = now()
   WHERE id = p_installment_id;

  IF v_inst.installment_number = 1 THEN
    SELECT id, status, course_id, user_id INTO v_enrollment
      FROM enrollments WHERE id = v_inst.enrollment_id FOR UPDATE;

    IF v_enrollment.status = 'pendente_pagamento' THEN
      UPDATE enrollments SET status = 'ativa', updated_at = now() WHERE id = v_inst.enrollment_id;

      UPDATE applications SET status = 'ENROLLED'
        WHERE user_id = v_enrollment.user_id
          AND course_id = v_enrollment.course_id
          AND status = 'APPROVED_PENDING_PAYMENT';

      INSERT INTO public.audit_logs (user_id, action, entity, entity_id, old_value, new_value)
      VALUES (p_admin_id, 'ACTIVATE_ENROLLMENT', 'enrollments', v_inst.enrollment_id::text,
        '{"status":"pendente_pagamento"}'::jsonb,
        '{"status":"ativa"}'::jsonb);
    END IF;
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity, entity_id, old_value, new_value)
  VALUES (
    p_admin_id,
    'CONFIRM_INSTALLMENT_PAYMENT',
    'installments',
    p_installment_id::text,
    jsonb_build_object('status', v_inst.status),
    jsonb_build_object('status', 'pago', 'payment_id', v_payment_id, 'payment_method', p_payment_method, 'payment_date', p_payment_date)
  );

  RETURN v_payment_id;
END;
$function$;

-- Bulk payment and revert: bind the acting admin to the JWT identity too
CREATE OR REPLACE FUNCTION public.confirm_bulk_payment(p_installment_ids uuid[], p_discount_percent numeric, p_payment_method text, p_payment_date date, p_notes text, p_admin_id uuid)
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
  IF auth.uid() IS NULL OR p_admin_id <> auth.uid() THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  IF NOT (has_role(p_admin_id, 'admin') OR has_role(p_admin_id, 'finance')) THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  IF p_discount_percent < 0 OR p_discount_percent > 100 THEN
    RAISE EXCEPTION 'Percentual de desconto inválido: %', p_discount_percent;
  END IF;

  IF array_length(p_installment_ids, 1) IS NULL OR array_length(p_installment_ids, 1) = 0 THEN
    RAISE EXCEPTION 'Nenhuma parcela selecionada';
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

    IF EXISTS (
      SELECT 1 FROM installments
      WHERE enrollment_id = v_inst.enrollment_id
        AND installment_number < v_inst.installment_number
        AND status NOT IN ('pago', 'cancelado', 'suspenso')
        AND id <> ALL(p_installment_ids)
    ) THEN
      RAISE EXCEPTION 'Parcela % possui parcelas anteriores não pagas. Pague-as primeiro.', v_inst.installment_number;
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

CREATE OR REPLACE FUNCTION public.revert_installment_payment(p_installment_id uuid, p_admin_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_inst RECORD;
  v_enrollment RECORD;
BEGIN
  IF auth.uid() IS NULL OR p_admin_id <> auth.uid() THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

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

  UPDATE installments
     SET status = 'pendente',
         paid_at = NULL,
         updated_at = now()
   WHERE id = p_installment_id;

  DELETE FROM payments WHERE installment_id = p_installment_id;
  DELETE FROM payment_receipts WHERE installment_id = p_installment_id;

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

-- Keep execution limited to signed-in staff paths only (no anon)
REVOKE ALL ON FUNCTION public.approve_application(uuid, uuid) FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.confirm_installment_payment(uuid, text, date, text, uuid) FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.confirm_bulk_payment(uuid[], numeric, text, date, text, uuid) FROM anon, PUBLIC;
REVOKE ALL ON FUNCTION public.revert_installment_payment(uuid, uuid, text) FROM anon, PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_application(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_installment_payment(uuid, text, date, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_bulk_payment(uuid[], numeric, text, date, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revert_installment_payment(uuid, uuid, text) TO authenticated, service_role;