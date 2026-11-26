
-- 1.1 billing_day em courses
ALTER TABLE courses ADD COLUMN billing_day integer NOT NULL DEFAULT 10;
ALTER TABLE courses ADD CONSTRAINT billing_day_check CHECK (billing_day BETWEEN 1 AND 28);

-- 1.2 reference_month em installments
ALTER TABLE installments ADD COLUMN reference_month date;
ALTER TABLE installments ADD CONSTRAINT reference_month_first_day
  CHECK (reference_month = date_trunc('month', reference_month)::date);
CREATE INDEX idx_installments_reference_month ON installments(reference_month);

-- 1.3 UNIQUE em enrollments
ALTER TABLE enrollments ADD CONSTRAINT unique_user_course UNIQUE (user_id, course_id);

-- 1.4 Tabela payments
CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  installment_id uuid NOT NULL REFERENCES installments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  amount numeric NOT NULL,
  payment_method text NOT NULL,
  payment_date date NOT NULL,
  paid_by uuid NOT NULL REFERENCES profiles(user_id),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT unique_payment_per_installment UNIQUE (installment_id),
  CONSTRAINT payment_method_check CHECK (payment_method IN ('PIX','TRANSFERENCIA','DINHEIRO','CARTAO'))
);
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_payments_payment_date ON payments(payment_date);
CREATE INDEX idx_payments_user_id ON payments(user_id);

CREATE POLICY "Admins can manage payments" ON public.payments
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'finance'))
  WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'finance'));
CREATE POLICY "Users can view own payments" ON public.payments
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Micro melhoria 2: índice composto para relatórios de inadimplência
CREATE INDEX idx_installments_status_due ON installments(status, due_date);

-- 1.5 RPC confirm_installment_payment
CREATE OR REPLACE FUNCTION public.confirm_installment_payment(
  p_installment_id uuid,
  p_payment_method text,
  p_payment_date date,
  p_notes text,
  p_admin_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_inst RECORD;
  v_payment_id uuid;
BEGIN
  -- Lock and fetch installment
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

  -- Insert payment (amount comes from installment, not external)
  INSERT INTO public.payments (installment_id, user_id, amount, payment_method, payment_date, paid_by, notes)
  VALUES (p_installment_id, v_inst.user_id, v_inst.amount, p_payment_method, p_payment_date, p_admin_id, p_notes)
  RETURNING id INTO v_payment_id;

  -- Update installment
  UPDATE public.installments
     SET status = 'pago',
         paid_at = p_payment_date::timestamptz,
         updated_at = now()
   WHERE id = p_installment_id;

  -- Audit log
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
$$;

-- 1.6 Update RPC confirm_payment (add payment_method, payment_date, billing_day logic)
CREATE OR REPLACE FUNCTION public.confirm_payment(
  p_application_id uuid,
  p_admin_id uuid,
  p_payment_method text DEFAULT 'DINHEIRO',
  p_payment_date date DEFAULT CURRENT_DATE
)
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

  -- 2. Fetch course (including billing_day)
  SELECT id, name, total_value, total_installments, billing_day
    INTO v_course
    FROM public.courses
   WHERE id = v_app.course_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Course not found';
  END IF;

  -- 3. Calculate installment values
  v_installment_value := round(v_course.total_value / v_course.total_installments, 2);
  v_last_installment_value := v_course.total_value - (v_installment_value * (v_course.total_installments - 1));

  -- 4. Create enrollment
  INSERT INTO public.enrollments (user_id, course_id, course_name, status, installment_value, total_installments, enrollment_date)
  VALUES (v_app.user_id, v_course.id, v_course.name, 'ativa', v_installment_value, v_course.total_installments, p_payment_date)
  RETURNING id INTO v_enrollment_id;

  -- 5. Generate installments using billing_day
  FOR i IN 1..v_course.total_installments LOOP
    -- Calculate reference_month and due_date
    v_ref_month := date_trunc('month', p_payment_date)::date + ((i - 1) * interval '1 month')::interval;
    v_due := (date_trunc('month', v_ref_month) + ((v_course.billing_day - 1) * interval '1 day'))::date;

    INSERT INTO public.installments (enrollment_id, user_id, installment_number, due_date, amount, status, paid_at, reference_month)
    VALUES (
      v_enrollment_id,
      v_app.user_id,
      i,
      CASE WHEN i = 1 THEN p_payment_date ELSE v_due END,
      CASE WHEN i = v_course.total_installments THEN v_last_installment_value ELSE v_installment_value END,
      CASE WHEN i = 1 THEN 'pago' ELSE 'pendente' END,
      CASE WHEN i = 1 THEN p_payment_date::timestamptz ELSE NULL END,
      v_ref_month
    )
    RETURNING id INTO v_first_installment_id;

    -- For installment 1, create payment record
    IF i = 1 THEN
      INSERT INTO public.payments (installment_id, user_id, amount, payment_method, payment_date, paid_by)
      VALUES (
        v_first_installment_id,
        v_app.user_id,
        CASE WHEN v_course.total_installments = 1 THEN v_last_installment_value ELSE v_installment_value END,
        p_payment_method,
        p_payment_date,
        p_admin_id
      );
    END IF;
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
    jsonb_build_object('status', 'ENROLLED', 'enrollment_id', v_enrollment_id, 'payment_method', p_payment_method, 'payment_date', p_payment_date)
  );

  RETURN v_enrollment_id;
END;
$$;
