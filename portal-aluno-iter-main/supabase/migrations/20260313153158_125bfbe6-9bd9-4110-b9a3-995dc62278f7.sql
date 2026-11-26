
CREATE TABLE public.read_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  announcement_id uuid NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
  read_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE (user_id, announcement_id)
);

ALTER TABLE public.read_announcements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own reads"
  ON public.read_announcements FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own reads"
  ON public.read_announcements FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins can view all reads"
  ON public.read_announcements FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));
