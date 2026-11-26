
-- 1. Add missing foreign keys (skip existing ones)
ALTER TABLE public.applications
  ADD CONSTRAINT applications_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);

-- enrollments already has enrollments_course_id_fkey per types.ts
ALTER TABLE public.enrollments
  ADD CONSTRAINT enrollments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);

ALTER TABLE public.installments
  ADD CONSTRAINT installments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);

-- 2. Drop all RESTRICTIVE policies and recreate as PERMISSIVE

-- === applications ===
DROP POLICY IF EXISTS "Admins can manage applications" ON public.applications;
DROP POLICY IF EXISTS "Users can insert their own applications" ON public.applications;
DROP POLICY IF EXISTS "Users can view their own applications" ON public.applications;

CREATE POLICY "Admins can manage applications" ON public.applications FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'))
  WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));
CREATE POLICY "Users can insert their own applications" ON public.applications FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can view their own applications" ON public.applications FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- === enrollments ===
DROP POLICY IF EXISTS "Admins can manage enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Users can insert their own enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Users can update their own enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Users can view their own enrollments" ON public.enrollments;

CREATE POLICY "Admins can manage enrollments" ON public.enrollments FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator') OR has_role(auth.uid(), 'finance'))
  WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator') OR has_role(auth.uid(), 'finance'));
CREATE POLICY "Users can insert their own enrollments" ON public.enrollments FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own enrollments" ON public.enrollments FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own enrollments" ON public.enrollments FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- === installments ===
DROP POLICY IF EXISTS "Admins can manage installments" ON public.installments;
DROP POLICY IF EXISTS "Users can update their own installments" ON public.installments;
DROP POLICY IF EXISTS "Users can view their own installments" ON public.installments;

CREATE POLICY "Admins can manage installments" ON public.installments FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'finance'))
  WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'finance'));
CREATE POLICY "Users can update their own installments" ON public.installments FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own installments" ON public.installments FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- === profiles ===
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;

CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);
CREATE POLICY "Users can view their own profile" ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- === audit_logs ===
DROP POLICY IF EXISTS "Admins can view audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Authenticated can insert audit logs" ON public.audit_logs;

CREATE POLICY "Admins can view audit logs" ON public.audit_logs FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Authenticated can insert audit logs" ON public.audit_logs FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- === student_disciplines ===
DROP POLICY IF EXISTS "Admins and coordinators can manage progress" ON public.student_disciplines;
DROP POLICY IF EXISTS "Users can view their own progress" ON public.student_disciplines;

CREATE POLICY "Admins and coordinators can manage progress" ON public.student_disciplines FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'))
  WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));
CREATE POLICY "Users can view their own progress" ON public.student_disciplines FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- === user_roles ===
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can view all roles" ON public.user_roles;
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;

CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'))
  WITH CHECK (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can view all roles" ON public.user_roles FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
