
-- 1. Create admin_notifications table
CREATE TABLE public.admin_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  entity_id text,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can manage notifications" ON public.admin_notifications
  FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin') 
    OR public.has_role(auth.uid(), 'coordinator') 
    OR public.has_role(auth.uid(), 'finance')
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin') 
    OR public.has_role(auth.uid(), 'coordinator') 
    OR public.has_role(auth.uid(), 'finance')
  );

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notifications;

-- 2. Trigger: new application (PENDING_REVIEW)
CREATE OR REPLACE FUNCTION public.notify_new_application()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $fn$
DECLARE
  v_student_name text;
  v_course_name text;
BEGIN
  IF NEW.status = 'PENDING_REVIEW' THEN
    SELECT full_name INTO v_student_name FROM profiles WHERE user_id = NEW.user_id;
    SELECT name INTO v_course_name FROM courses WHERE id = NEW.course_id;
    INSERT INTO admin_notifications (type, title, message, entity_id)
    VALUES (
      'new_application',
      'Nova Pré-Matrícula',
      COALESCE(v_student_name, 'Aluno') || ' solicitou matrícula em ' || COALESCE(v_course_name, 'curso'),
      NEW.id::text
    );
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER trg_notify_new_application
  AFTER INSERT ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.notify_new_application();

-- 3. Trigger: enrollment activated
CREATE OR REPLACE FUNCTION public.notify_enrollment_activated()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $fn$
DECLARE
  v_student_name text;
BEGIN
  IF NEW.status = 'ativa' AND (OLD IS NULL OR OLD.status <> 'ativa') THEN
    SELECT full_name INTO v_student_name FROM profiles WHERE user_id = NEW.user_id;
    INSERT INTO admin_notifications (type, title, message, entity_id)
    VALUES (
      'new_enrollment',
      'Matrícula Ativada',
      COALESCE(v_student_name, 'Aluno') || ' em ' || NEW.course_name,
      NEW.id::text
    );
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER trg_notify_enrollment_activated
  AFTER INSERT OR UPDATE ON public.enrollments
  FOR EACH ROW EXECUTE FUNCTION public.notify_enrollment_activated();

-- 4. Trigger: payment received (installment marked pago)
CREATE OR REPLACE FUNCTION public.notify_payment_received()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $fn$
DECLARE
  v_student_name text;
  v_course_name text;
BEGIN
  IF NEW.status = 'pago' AND OLD.status <> 'pago' THEN
    SELECT full_name INTO v_student_name FROM profiles WHERE user_id = NEW.user_id;
    SELECT e.course_name INTO v_course_name FROM enrollments e WHERE e.id = NEW.enrollment_id;
    INSERT INTO admin_notifications (type, title, message, entity_id)
    VALUES (
      'payment_received',
      'Pagamento Recebido',
      'Parcela #' || NEW.installment_number || ' de ' || COALESCE(v_student_name, 'Aluno') || ' (' || COALESCE(v_course_name, '') || ')',
      NEW.id::text
    );
  END IF;
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER trg_notify_payment_received
  AFTER UPDATE ON public.installments
  FOR EACH ROW EXECUTE FUNCTION public.notify_payment_received();

-- 5. Trigger: payment receipt uploaded
CREATE OR REPLACE FUNCTION public.notify_receipt_uploaded()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $fn$
DECLARE
  v_student_name text;
BEGIN
  SELECT full_name INTO v_student_name FROM profiles WHERE user_id = NEW.user_id;
  INSERT INTO admin_notifications (type, title, message, entity_id)
  VALUES (
    'payment_receipt',
    'Comprovante Enviado',
    COALESCE(v_student_name, 'Aluno') || ' enviou comprovante para revisão',
    NEW.installment_id::text
  );
  RETURN NEW;
END;
$fn$;

CREATE TRIGGER trg_notify_receipt_uploaded
  AFTER INSERT ON public.payment_receipts
  FOR EACH ROW EXECUTE FUNCTION public.notify_receipt_uploaded();
