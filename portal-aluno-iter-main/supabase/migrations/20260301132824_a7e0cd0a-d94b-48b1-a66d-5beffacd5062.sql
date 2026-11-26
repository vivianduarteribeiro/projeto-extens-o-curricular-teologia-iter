
-- 1. Create courses table
CREATE TABLE public.courses (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  total_workload integer NOT NULL DEFAULT 0,
  total_value numeric NOT NULL,
  total_installments integer NOT NULL DEFAULT 12,
  description text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view courses" ON public.courses FOR SELECT USING (true);

-- 2. Create disciplines table
CREATE TABLE public.disciplines (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  workload integer NOT NULL DEFAULT 0,
  syllabus text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.disciplines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view disciplines" ON public.disciplines FOR SELECT USING (true);

-- 3. Create teachers table
CREATE TABLE public.teachers (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  degree text,
  bio text,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view teachers" ON public.teachers FOR SELECT USING (true);

-- 4. Create course_disciplines (join table with period)
CREATE TABLE public.course_disciplines (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  discipline_id uuid NOT NULL REFERENCES public.disciplines(id) ON DELETE CASCADE,
  period integer NOT NULL DEFAULT 1,
  UNIQUE(course_id, discipline_id)
);

ALTER TABLE public.course_disciplines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view course_disciplines" ON public.course_disciplines FOR SELECT USING (true);

-- 5. Create teacher_disciplines (join table)
CREATE TABLE public.teacher_disciplines (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  discipline_id uuid NOT NULL REFERENCES public.disciplines(id) ON DELETE CASCADE,
  UNIQUE(teacher_id, discipline_id)
);

ALTER TABLE public.teacher_disciplines ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view teacher_disciplines" ON public.teacher_disciplines FOR SELECT USING (true);

-- 6. Create applications table (pré-matrícula)
CREATE TABLE public.applications (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  course_id uuid NOT NULL REFERENCES public.courses(id),
  status text NOT NULL DEFAULT 'PENDING_PAYMENT',
  first_payment_transaction_id text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone
);

ALTER TABLE public.applications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view their own applications" ON public.applications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own applications" ON public.applications FOR INSERT WITH CHECK (auth.uid() = user_id);

-- 7. Alter enrollments: add course_id, cancel/lock fields
ALTER TABLE public.enrollments
  ADD COLUMN course_id uuid REFERENCES public.courses(id),
  ADD COLUMN canceled_at timestamp with time zone,
  ADD COLUMN canceled_by uuid,
  ADD COLUMN cancel_reason text,
  ADD COLUMN locked_at timestamp with time zone;

-- 8. Alter installments: add suspended_at
ALTER TABLE public.installments
  ADD COLUMN suspended_at timestamp with time zone;

-- 9. Add updated_at triggers for new tables
CREATE TRIGGER update_courses_updated_at BEFORE UPDATE ON public.courses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
