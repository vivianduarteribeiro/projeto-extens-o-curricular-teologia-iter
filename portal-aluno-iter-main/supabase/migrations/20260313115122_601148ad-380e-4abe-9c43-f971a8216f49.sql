
CREATE OR REPLACE FUNCTION public.approve_application(p_application_id uuid, p_admin_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
  v_app RECORD;
  v_course RECORD;
  v_enrollment_id uuid;
  v_installment_value numeric;
  v_last_installment_value numeric;
  v_due date;
  v_ref_month date;
BEGIN
  -- Lock and fetch application
  SELECT * INTO v_app FROM applications WHERE id = p_application_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Application not found'; END IF;

  -- Proteção para aplicação já matriculada
  IF v_app.status = 'ENROLLED' THEN
    RAISE EXCEPTION 'Application já está matriculada';
  END IF;

  IF v_app.status <> 'PENDING_REVIEW' THEN
    RAISE EXCEPTION 'Status inválido: %', v_app.status;
  END IF;

  -- Verificar dupla matrícula ativa
  IF EXISTS (
    SELECT 1 FROM enrollments
    WHERE user_id = v_app.user_id AND course_id = v_app.course_id AND status = 'ativa'
  ) THEN
    RAISE EXCEPTION 'Usuário já possui matrícula ativa neste curso';
  END IF;

  SELECT * INTO v_course FROM courses WHERE id = v_app.course_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Course not found'; END IF;

  -- Validar total_installments
  IF v_course.total_installments <= 0 THEN
    RAISE EXCEPTION 'Curso com total_installments inválido';
  END IF;

  -- Validar billing_day
  IF v_course.billing_day IS NULL OR v_course.billing_day < 1 THEN
    v_course.billing_day := 5;
  END IF;

  v_installment_value := round(v_course.total_value / v_course.total_installments, 2);
  v_last_installment_value := v_course.total_value - (v_installment_value * (v_course.total_installments - 1));

  INSERT INTO enrollments (user_id, course_id, course_name, status, installment_value, total_installments, enrollment_date)
  VALUES (v_app.user_id, v_course.id, v_course.name, 'ativa', v_installment_value, v_course.total_installments, CURRENT_DATE)
  RETURNING id INTO v_enrollment_id;

  -- RA só se não existir
  IF NOT EXISTS (
    SELECT 1 FROM profiles WHERE user_id = v_app.user_id AND ra IS NOT NULL
  ) THEN
    PERFORM generate_ra(v_app.user_id);
  END IF;

  -- Todas as parcelas como 'pendente' (incluindo a 1a = matrícula)
  FOR i IN 1..v_course.total_installments LOOP
    v_ref_month := date_trunc('month', CURRENT_DATE)::date + ((i - 1) * interval '1 month')::interval;

    -- billing_day não ultrapassa último dia do mês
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

  -- Validar que parcelas foram criadas
  IF NOT EXISTS (
    SELECT 1 FROM installments WHERE enrollment_id = v_enrollment_id
  ) THEN
    RAISE EXCEPTION 'Falha ao criar parcelas';
  END IF;

  UPDATE applications SET status = 'ENROLLED' WHERE id = p_application_id;

  INSERT INTO audit_logs (user_id, action, entity, entity_id, old_value, new_value)
  VALUES (p_admin_id, 'approve_application', 'applications', p_application_id::text,
    '{"status":"PENDING_REVIEW"}'::jsonb,
    jsonb_build_object('status', 'ENROLLED', 'enrollment_id', v_enrollment_id));

  RETURN v_enrollment_id;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_installments_enrollment ON installments(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_installments_user ON installments(user_id);
