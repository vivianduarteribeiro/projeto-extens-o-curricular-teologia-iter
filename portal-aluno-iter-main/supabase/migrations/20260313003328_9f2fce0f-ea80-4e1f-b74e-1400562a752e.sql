
-- 1. Add RA column with unique constraint and format check
ALTER TABLE public.profiles ADD COLUMN ra TEXT UNIQUE;
CREATE INDEX idx_profiles_ra ON public.profiles(ra);
ALTER TABLE public.profiles ADD CONSTRAINT ra_format_check CHECK (ra ~ '^ITER[0-9]{4}[0-9]{4}$');

-- 2. Create generate_ra function (idempotent, with profile existence check)
CREATE OR REPLACE FUNCTION public.generate_ra(p_user_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_year text;
  v_last_seq int;
  v_new_ra text;
  v_existing text;
BEGIN
  -- Check profile exists
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'Profile not found for user %', p_user_id;
  END IF;

  -- Check if already has RA (idempotent)
  SELECT ra INTO v_existing FROM profiles WHERE user_id = p_user_id;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  -- Generate next RA
  v_year := extract(year from current_date)::text;
  SELECT COALESCE(MAX(RIGHT(ra, 4)::int), 0) INTO v_last_seq
    FROM profiles WHERE ra LIKE 'ITER' || v_year || '%';

  v_new_ra := 'ITER' || v_year || lpad((v_last_seq + 1)::text, 4, '0');
  UPDATE profiles SET ra = v_new_ra WHERE user_id = p_user_id;
  RETURN v_new_ra;
END;
$$;

GRANT EXECUTE ON FUNCTION public.generate_ra(uuid) TO authenticated;

-- 3. Update confirm_payment (2-arg version) to call generate_ra after enrollment creation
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
  SELECT id, user_id, course_id, status INTO v_app FROM public.applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found'; END IF;
  IF v_app.status = 'ENROLLED' THEN RAISE EXCEPTION 'Application already enrolled'; END IF;
  IF v_app.status <> 'APPROVED_PENDING_PAYMENT' THEN RAISE EXCEPTION 'Application is not in APPROVED_PENDING_PAYMENT status (current: %)', v_app.status; END IF;

  SELECT id, name, total_value, total_installments INTO v_course FROM public.courses WHERE id = v_app.course_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;

  v_installment_value := round(v_course.total_value / v_course.total_installments, 2);
  v_last_installment_value := v_course.total_value - (v_installment_value * (v_course.total_installments - 1));

  INSERT INTO public.enrollments (user_id, course_id, course_name, status, installment_value, total_installments, enrollment_date)
  VALUES (v_app.user_id, v_course.id, v_course.name, 'ativa', v_installment_value, v_course.total_installments, CURRENT_DATE)
  RETURNING id INTO v_enrollment_id;

  -- Generate RA for student
  PERFORM public.generate_ra(v_app.user_id);

  v_due := (date_trunc('month', CURRENT_DATE) + interval '1 month')::date;
  FOR i IN 1..v_course.total_installments LOOP
    INSERT INTO public.installments (enrollment_id, user_id, installment_number, due_date, amount, status)
    VALUES (v_enrollment_id, v_app.user_id, i, v_due + ((i - 1) * interval '1 month')::interval,
      CASE WHEN i = v_course.total_installments THEN v_last_installment_value ELSE v_installment_value END, 'pendente');
  END LOOP;

  UPDATE public.applications SET status = 'ENROLLED' WHERE id = p_application_id;

  INSERT INTO public.audit_logs (user_id, action, entity, entity_id, old_value, new_value)
  VALUES (p_admin_id, 'confirm_payment', 'applications', p_application_id::text,
    jsonb_build_object('status', 'APPROVED_PENDING_PAYMENT'),
    jsonb_build_object('status', 'ENROLLED', 'enrollment_id', v_enrollment_id));

  RETURN v_enrollment_id;
END;
$$;

-- 4. Update confirm_payment (4-arg version) to call generate_ra after enrollment creation
CREATE OR REPLACE FUNCTION public.confirm_payment(p_application_id uuid, p_admin_id uuid, p_payment_method text DEFAULT 'DINHEIRO', p_payment_date date DEFAULT CURRENT_DATE)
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
  v_first_installment_id uuid;
  v_ref_month date;
BEGIN
  SELECT id, user_id, course_id, status INTO v_app FROM public.applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found'; END IF;
  IF v_app.status = 'ENROLLED' THEN RAISE EXCEPTION 'Application already enrolled'; END IF;
  IF v_app.status <> 'APPROVED_PENDING_PAYMENT' THEN RAISE EXCEPTION 'Application is not in APPROVED_PENDING_PAYMENT status (current: %)', v_app.status; END IF;

  SELECT id, name, total_value, total_installments, billing_day INTO v_course FROM public.courses WHERE id = v_app.course_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;

  v_installment_value := round(v_course.total_value / v_course.total_installments, 2);
  v_last_installment_value := v_course.total_value - (v_installment_value * (v_course.total_installments - 1));

  INSERT INTO public.enrollments (user_id, course_id, course_name, status, installment_value, total_installments, enrollment_date)
  VALUES (v_app.user_id, v_course.id, v_course.name, 'ativa', v_installment_value, v_course.total_installments, p_payment_date)
  RETURNING id INTO v_enrollment_id;

  -- Generate RA for student
  PERFORM public.generate_ra(v_app.user_id);

  FOR i IN 1..v_course.total_installments LOOP
    v_ref_month := date_trunc('month', p_payment_date)::date + ((i - 1) * interval '1 month')::interval;
    v_due := (date_trunc('month', v_ref_month) + ((v_course.billing_day - 1) * interval '1 day'))::date;

    INSERT INTO public.installments (enrollment_id, user_id, installment_number, due_date, amount, status, paid_at, reference_month)
    VALUES (v_enrollment_id, v_app.user_id, i,
      CASE WHEN i = 1 THEN p_payment_date ELSE v_due END,
      CASE WHEN i = v_course.total_installments THEN v_last_installment_value ELSE v_installment_value END,
      CASE WHEN i = 1 THEN 'pago' ELSE 'pendente' END,
      CASE WHEN i = 1 THEN p_payment_date::timestamptz ELSE NULL END,
      v_ref_month)
    RETURNING id INTO v_first_installment_id;

    IF i = 1 THEN
      INSERT INTO public.payments (installment_id, user_id, amount, payment_method, payment_date, paid_by)
      VALUES (v_first_installment_id, v_app.user_id,
        CASE WHEN v_course.total_installments = 1 THEN v_last_installment_value ELSE v_installment_value END,
        p_payment_method, p_payment_date, p_admin_id);
    END IF;
  END LOOP;

  UPDATE public.applications SET status = 'ENROLLED' WHERE id = p_application_id;

  INSERT INTO public.audit_logs (user_id, action, entity, entity_id, old_value, new_value)
  VALUES (p_admin_id, 'confirm_payment', 'applications', p_application_id::text,
    jsonb_build_object('status', 'APPROVED_PENDING_PAYMENT'),
    jsonb_build_object('status', 'ENROLLED', 'enrollment_id', v_enrollment_id, 'payment_method', p_payment_method, 'payment_date', p_payment_date));

  RETURN v_enrollment_id;
END;
$$;
