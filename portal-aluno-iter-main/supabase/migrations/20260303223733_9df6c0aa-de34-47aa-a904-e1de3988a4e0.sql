
-- Table to track individual student progress per discipline
CREATE TABLE public.student_disciplines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  enrollment_id uuid NOT NULL REFERENCES public.enrollments(id) ON DELETE CASCADE,
  discipline_id uuid NOT NULL REFERENCES public.disciplines(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'a cursar',
  grade numeric(4,2) NULL,
  completed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (enrollment_id, discipline_id)
);

-- RLS
ALTER TABLE public.student_disciplines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own progress"
  ON public.student_disciplines FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins and coordinators can manage progress"
  ON public.student_disciplines FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role) OR has_role(auth.uid(), 'coordinator'::app_role));

-- Trigger for updated_at
CREATE TRIGGER update_student_disciplines_updated_at
  BEFORE UPDATE ON public.student_disciplines
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
