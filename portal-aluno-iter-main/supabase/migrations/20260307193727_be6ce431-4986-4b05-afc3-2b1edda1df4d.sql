
-- 1. UNIQUE constraint on enrollments to prevent duplicate enrollments
ALTER TABLE public.enrollments ADD CONSTRAINT enrollments_user_id_course_id_key UNIQUE (user_id, course_id);

-- 2. Atomic RPC for payment confirmation
CREATE OR REPLACE FUNCTION public.confirm_payment(p_application_id uuid, p_admin_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_app RECORD;
  v_course RECORD;
  v_enrollment_id uuid;
  v_installment_value numeric;
  v_last_installment_value numeric;
  v_due date;
BEGIN
  -- 1. Fetch and validate application
  SELECT id, user_id, course_id, status
    INTO v_app
    FROM public.applications
   WHERE id = p_application_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Application not found';
  END IF;

  IF v_app.status = 'ENROLLED' THEN
    RAISE EXCEPTION 'Application already enrolled';
  END IF;

  IF v_app.status <> 'APPROVED_PENDING_PAYMENT' THEN
    RAISE EXCEPTION 'Application is not in APPROVED_PENDING_PAYMENT status (current: %)', v_app.status;
  END IF;

  -- 2. Fetch course
  SELECT id, name, total_value, total_installments
    INTO v_course
    FROM public.courses
   WHERE id = v_app.course_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Course not found';
  END IF;

  -- 3. Calculate installment values with correct rounding
  v_installment_value := round(v_course.total_value / v_course.total_installments, 2);
  v_last_installment_value := v_course.total_value - (v_installment_value * (v_course.total_installments - 1));

  -- 4. Create enrollment
  INSERT INTO public.enrollments (user_id, course_id, course_name, status, installment_value, total_installments, enrollment_date)
  VALUES (v_app.user_id, v_course.id, v_course.name, 'ativa', v_installment_value, v_course.total_installments, CURRENT_DATE)
  RETURNING id INTO v_enrollment_id;

  -- 5. Generate installments (first due next month)
  v_due := (date_trunc('month', CURRENT_DATE) + interval '1 month')::date;

  FOR i IN 1..v_course.total_installments LOOP
    INSERT INTO public.installments (enrollment_id, user_id, installment_number, due_date, amount, status)
    VALUES (
      v_enrollment_id,
      v_app.user_id,
      i,
      v_due + ((i - 1) * interval '1 month')::interval,
      CASE WHEN i = v_course.total_installments THEN v_last_installment_value ELSE v_installment_value END,
      'pendente'
    );
  END LOOP;

  -- 6. Update application status
  UPDATE public.applications SET status = 'ENROLLED' WHERE id = p_application_id;

  -- 7. Audit log
  INSERT INTO public.audit_logs (user_id, action, entity, entity_id, old_value, new_value)
  VALUES (
    p_admin_id,
    'confirm_payment',
    'applications',
    p_application_id::text,
    jsonb_build_object('status', 'APPROVED_PENDING_PAYMENT'),
    jsonb_build_object('status', 'ENROLLED', 'enrollment_id', v_enrollment_id)
  );

  RETURN v_enrollment_id;
END;
$$;
