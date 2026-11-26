-- 1. Fix mutable search_path on email queue helper functions
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public;
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public;

-- 2. Lock down SECURITY DEFINER / internal functions from anon and authenticated
REVOKE ALL ON FUNCTION public.delete_email(text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enqueue_email(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.read_email_batch(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.email_queue_dispatch() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.email_queue_wake() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.generate_ra(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_enrollment_activated() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_new_application() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_payment_received() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.notify_receipt_uploaded() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_receipt_reviewed_at() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_payment(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.confirm_payment(uuid, uuid, text, date) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.delete_email(text, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.email_queue_dispatch() TO service_role;
GRANT EXECUTE ON FUNCTION public.generate_ra(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_payment(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.confirm_payment(uuid, uuid, text, date) TO service_role;

-- has_role must stay callable by signed-in users (used in RLS policies and client role checks)
REVOKE ALL ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated, service_role;

-- Admin RPCs: only signed-in users, and they now enforce role checks internally
REVOKE ALL ON FUNCTION public.approve_application(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_installment_payment(uuid, text, date, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.confirm_bulk_payment(uuid[], numeric, text, date, text, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revert_installment_payment(uuid, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_application(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_installment_payment(uuid, text, date, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.confirm_bulk_payment(uuid[], numeric, text, date, text, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revert_installment_payment(uuid, uuid, text) TO authenticated, service_role;

-- 3. Enforce server-side authorization inside admin RPCs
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
  IF auth.uid() IS NOT NULL AND p_admin_id <> auth.uid() THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  IF auth.uid() IS NOT NULL AND NOT (has_role(p_admin_id, 'admin') OR has_role(p_admin_id, 'coordinator')) THEN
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
  IF auth.uid() IS NOT NULL AND p_admin_id <> auth.uid() THEN
    RAISE EXCEPTION 'Usuário não autorizado';
  END IF;

  IF auth.uid() IS NOT NULL AND NOT (has_role(p_admin_id, 'admin') OR has_role(p_admin_id, 'finance')) THEN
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

-- 4. Protect online_class_url: no longer readable through the Data API
REVOKE SELECT ON public.courses FROM anon, authenticated;
GRANT SELECT (id, name, description, total_workload, total_value, total_installments,
              billing_day, modality, created_at, updated_at) ON public.courses TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.courses TO authenticated;
GRANT ALL ON public.courses TO service_role;

CREATE OR REPLACE FUNCTION public.get_course_class_url(p_course_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_url text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN NULL;
  END IF;

  IF NOT (
    has_role(auth.uid(), 'admin')
    OR has_role(auth.uid(), 'coordinator')
    OR EXISTS (
      SELECT 1 FROM enrollments e
      WHERE e.course_id = p_course_id
        AND e.user_id = auth.uid()
        AND e.status IN ('ativa', 'pendente_pagamento')
    )
  ) THEN
    RETURN NULL;
  END IF;

  SELECT online_class_url INTO v_url FROM courses WHERE id = p_course_id;
  RETURN v_url;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_course_class_url(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_course_class_url(uuid) TO authenticated, service_role;