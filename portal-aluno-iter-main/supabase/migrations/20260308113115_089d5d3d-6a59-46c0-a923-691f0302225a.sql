
-- Convert ALL RLS policies from RESTRICTIVE to PERMISSIVE

-- PROFILES
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
DROP POLICY IF EXISTS "Admins can view all profiles" ON public.profiles;
CREATE POLICY "Users can view their own profile" ON public.profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all profiles" ON public.profiles FOR SELECT USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator') OR has_role(auth.uid(), 'finance'));

-- USER_ROLES
DROP POLICY IF EXISTS "Users can view their own roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can view all roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can manage roles" ON public.user_roles;
CREATE POLICY "Users can view their own roles" ON public.user_roles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all roles" ON public.user_roles FOR SELECT USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can manage roles" ON public.user_roles FOR ALL USING (has_role(auth.uid(), 'admin')) WITH CHECK (has_role(auth.uid(), 'admin'));

-- APPLICATIONS
DROP POLICY IF EXISTS "Users can view their own applications" ON public.applications;
DROP POLICY IF EXISTS "Users can insert their own applications" ON public.applications;
DROP POLICY IF EXISTS "Admins can manage applications" ON public.applications;
CREATE POLICY "Users can view their own applications" ON public.applications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own applications" ON public.applications FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can manage applications" ON public.applications FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));

-- ENROLLMENTS
DROP POLICY IF EXISTS "Users can view their own enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Users can insert their own enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Users can update their own enrollments" ON public.enrollments;
DROP POLICY IF EXISTS "Admins can manage enrollments" ON public.enrollments;
CREATE POLICY "Users can view their own enrollments" ON public.enrollments FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert their own enrollments" ON public.enrollments FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own enrollments" ON public.enrollments FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage enrollments" ON public.enrollments FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator') OR has_role(auth.uid(), 'finance')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator') OR has_role(auth.uid(), 'finance'));

-- INSTALLMENTS
DROP POLICY IF EXISTS "Users can view their own installments" ON public.installments;
DROP POLICY IF EXISTS "Users can update their own installments" ON public.installments;
DROP POLICY IF EXISTS "Admins can manage installments" ON public.installments;
CREATE POLICY "Users can view their own installments" ON public.installments FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update their own installments" ON public.installments FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage installments" ON public.installments FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'finance')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'finance'));

-- AUDIT_LOGS
DROP POLICY IF EXISTS "Admins can view audit logs" ON public.audit_logs;
DROP POLICY IF EXISTS "Authenticated can insert audit logs" ON public.audit_logs;
CREATE POLICY "Admins can view audit logs" ON public.audit_logs FOR SELECT USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Authenticated can insert audit logs" ON public.audit_logs FOR INSERT WITH CHECK (auth.uid() = user_id);

-- STUDENT_DISCIPLINES
DROP POLICY IF EXISTS "Users can view their own progress" ON public.student_disciplines;
DROP POLICY IF EXISTS "Admins and coordinators can manage progress" ON public.student_disciplines;
CREATE POLICY "Users can view their own progress" ON public.student_disciplines FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins and coordinators can manage progress" ON public.student_disciplines FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));

-- DOCUMENTS
DROP POLICY IF EXISTS "Students can view their own documents" ON public.documents;
DROP POLICY IF EXISTS "Admins can manage documents" ON public.documents;
CREATE POLICY "Students can view their own documents" ON public.documents FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Admins can manage documents" ON public.documents FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));

-- ANNOUNCEMENTS
DROP POLICY IF EXISTS "Anyone can view active announcements" ON public.announcements;
DROP POLICY IF EXISTS "Admins can manage announcements" ON public.announcements;
CREATE POLICY "Anyone can view active announcements" ON public.announcements FOR SELECT USING (active = true);
CREATE POLICY "Admins can manage announcements" ON public.announcements FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));

-- COURSES
DROP POLICY IF EXISTS "Anyone can view courses" ON public.courses;
DROP POLICY IF EXISTS "Admins can manage courses" ON public.courses;
CREATE POLICY "Anyone can view courses" ON public.courses FOR SELECT USING (true);
CREATE POLICY "Admins can manage courses" ON public.courses FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));

-- DISCIPLINES
DROP POLICY IF EXISTS "Anyone can view disciplines" ON public.disciplines;
DROP POLICY IF EXISTS "Admins can manage disciplines" ON public.disciplines;
CREATE POLICY "Anyone can view disciplines" ON public.disciplines FOR SELECT USING (true);
CREATE POLICY "Admins can manage disciplines" ON public.disciplines FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));

-- TEACHERS
DROP POLICY IF EXISTS "Anyone can view teachers" ON public.teachers;
DROP POLICY IF EXISTS "Admins can manage teachers" ON public.teachers;
CREATE POLICY "Anyone can view teachers" ON public.teachers FOR SELECT USING (true);
CREATE POLICY "Admins can manage teachers" ON public.teachers FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));

-- COURSE_DISCIPLINES
DROP POLICY IF EXISTS "Anyone can view course_disciplines" ON public.course_disciplines;
DROP POLICY IF EXISTS "Admins can manage course_disciplines" ON public.course_disciplines;
CREATE POLICY "Anyone can view course_disciplines" ON public.course_disciplines FOR SELECT USING (true);
CREATE POLICY "Admins can manage course_disciplines" ON public.course_disciplines FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));

-- TEACHER_DISCIPLINES
DROP POLICY IF EXISTS "Anyone can view teacher_disciplines" ON public.teacher_disciplines;
DROP POLICY IF EXISTS "Admins can manage teacher_disciplines" ON public.teacher_disciplines;
CREATE POLICY "Anyone can view teacher_disciplines" ON public.teacher_disciplines FOR SELECT USING (true);
CREATE POLICY "Admins can manage teacher_disciplines" ON public.teacher_disciplines FOR ALL USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator')) WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'coordinator'));
