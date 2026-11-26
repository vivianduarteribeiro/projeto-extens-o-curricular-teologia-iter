
-- =============================================================
-- P0: Fix RESTRICTIVE → PERMISSIVE RLS policies + Add missing FKs
-- =============================================================

-- ===================== APPLICATIONS =====================
DROP POLICY IF EXISTS "Admins can manage applications" ON public.applications;
DROP POLICY IF EXISTS "Users can insert their own applications" ON public.applications;
DROP POLICY IF EXISTS "Users can view their own applications" ON public.applications;

CREATE POLICY "Users can view their own applications" ON public.applications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own applications" ON public.applications FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can manage applications" ON public.applications FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role));

-- FK: applications → profiles, courses
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'applications_user_id_fkey') THEN
    ALTER TABLE public.applications ADD CONSTRAINT applications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'applications_course_id_fkey') THEN
    ALTER TABLE public.applications ADD CONSTRAINT applications_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id);
  END IF;
END $$;

-- ===================== ENROLLMENTS =====================
DROP POLICY IF EXISTS "Admins can manage enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Users can insert their own enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Users can update their own enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Users can view their own enrollments" ON public.enrollments;

CREATE POLICY "Users can view their own enrollments" ON public.enrollments FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own enrollments" ON public.enrollments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own enrollments" ON public.enrollments FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage enrollments" ON public.enrollments FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role) OR has_role(auth.uid(), 'finance'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role) OR has_role(auth.uid(), 'finance'::app_role));

-- FK: enrollments → profiles, courses
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'enrollments_user_id_fkey') THEN
    ALTER TABLE public.enrollments ADD CONSTRAINT enrollments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'enrollments_course_id_fkey') THEN
    ALTER TABLE public.enrollments ADD CONSTRAINT enrollments_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id);
  END IF;
END $$;

-- ===================== INSTALLMENTS =====================
DROP POLICY IF EXISTS "Admins can manage installments" ON public.installments;
DROP POLICY IF EXISTS "Users can update their own installments" ON public.installments;
DROP POLICY IF EXISTS "Users can view their own installments" ON public.installments;

CREATE POLICY "Users can view their own installments" ON public.installments FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update their own installments" ON public.installments FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage installments" ON public.installments FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'finance'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'finance'::app_role));

-- FK: installments → profiles, enrollments
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'installments_user_id_fkey') THEN
    ALTER TABLE public.installments ADD CONSTRAINT installments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'installments_enrollment_id_fkey') THEN
    ALTER TABLE public.installments ADD CONSTRAINT installments_enrollment_id_fkey FOREIGN KEY (enrollment_id) REFERENCES public.enrollments(id);
  END IF;
END $$;

-- ===================== PROFILES =====================
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;

CREATE POLICY "Users can view their own profile" ON public.profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role) OR has_role(auth.uid(), 'finance'::app_role));

-- ===================== AUDIT_LOGS =====================
DROP POLICY IF EXISTS "Admins can view audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Authenticated can insert audit logs" ON public.audit_logs;

CREATE POLICY "Admins can view audit logs" ON public.audit_logs FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Authenticated can insert audit logs" ON public.audit_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

-- ===================== STUDENT_DISCIPLINES =====================
DROP POLICY IF EXISTS "Admins and coordinators can manage progress" ON public.student_disciplines;
DROP POLICY IF EXISTS "Users can view their own progress" ON public.student_disciplines;

CREATE POLICY "Users can view their own progress" ON public.student_disciplines FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins and coordinators can manage progress" ON public.student_disciplines FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role));

-- FK: student_disciplines
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_disciplines_discipline_id_fkey') THEN
    ALTER TABLE public.student_disciplines ADD CONSTRAINT student_disciplines_discipline_id_fkey FOREIGN KEY (discipline_id) REFERENCES public.disciplines(id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_disciplines_enrollment_id_fkey') THEN
    ALTER TABLE public.student_disciplines ADD CONSTRAINT student_disciplines_enrollment_id_fkey FOREIGN KEY (enrollment_id) REFERENCES public.enrollments(id);
  END IF;
END $$;

-- ===================== USER_ROLES =====================
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can view all roles" ON public.user_roles;
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;

CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all roles" ON public.user_roles FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL USING (has_role(auth.uid(), 'admin'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- ===================== COURSE_DISCIPLINES =====================
DROP POLICY IF EXISTS "Anyone can view course_disciplines" ON public.course_disciplines;
DROP POLICY IF EXISTS "Admins can manage course_disciplines" ON public.course_disciplines;

CREATE POLICY "Anyone can view course_disciplines" ON public.course_disciplines FOR SELECT USING (true);
CREATE POLICY "Admins can manage course_disciplines" ON public.course_disciplines FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role));

-- FK: course_disciplines
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'course_disciplines_course_id_fkey') THEN
    ALTER TABLE public.course_disciplines ADD CONSTRAINT course_disciplines_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'course_disciplines_discipline_id_fkey') THEN
    ALTER TABLE public.course_disciplines ADD CONSTRAINT course_disciplines_discipline_id_fkey FOREIGN KEY (discipline_id) REFERENCES public.disciplines(id);
  END IF;
END $$;

-- ===================== TEACHER_DISCIPLINES =====================
DROP POLICY IF EXISTS "Anyone can view teacher_disciplines" ON public.teacher_disciplines;
DROP POLICY IF EXISTS "Admins can manage teacher_disciplines" ON public.teacher_disciplines;

CREATE POLICY "Anyone can view teacher_disciplines" ON public.teacher_disciplines FOR SELECT USING (true);
CREATE POLICY "Admins can manage teacher_disciplines" ON public.teacher_disciplines FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role));

-- FK: teacher_disciplines
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'teacher_disciplines_teacher_id_fkey') THEN
    ALTER TABLE public.teacher_disciplines ADD CONSTRAINT teacher_disciplines_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.teachers(id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'teacher_disciplines_discipline_id_fkey') THEN
    ALTER TABLE public.teacher_disciplines ADD CONSTRAINT teacher_disciplines_discipline_id_fkey FOREIGN KEY (discipline_id) REFERENCES public.disciplines(id);
  END IF;
END $$;

-- ===================== TEACHERS =====================
DROP POLICY IF EXISTS "Anyone can view teachers" ON public.teachers;
DROP POLICY IF EXISTS "Admins can manage teachers" ON public.teachers;

CREATE POLICY "Anyone can view teachers" ON public.teachers FOR SELECT USING (true);
CREATE POLICY "Admins can manage teachers" ON public.teachers FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role));

-- ===================== DISCIPLINES =====================
DROP POLICY IF EXISTS "Anyone can view disciplines" ON public.disciplines;
DROP POLICY IF EXISTS "Admins can manage disciplines" ON public.disciplines;

CREATE POLICY "Anyone can view disciplines" ON public.disciplines FOR SELECT USING (true);
CREATE POLICY "Admins can manage disciplines" ON public.disciplines FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role));

-- ===================== COURSES =====================
DROP POLICY IF EXISTS "Anyone can view courses" ON public.courses;
DROP POLICY IF EXISTS "Admins can manage courses" ON public.courses;

CREATE POLICY "Anyone can view courses" ON public.courses FOR SELECT USING (true);
CREATE POLICY "Admins can manage courses" ON public.courses FOR ALL USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role)) WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role));
