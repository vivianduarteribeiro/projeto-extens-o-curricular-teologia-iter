-- Receipt files: enforce database ownership, not just folder naming
DROP POLICY IF EXISTS "Users can view own receipt files" ON storage.objects;
CREATE POLICY "Users can view own receipt files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'documents'
  AND (storage.foldername(name))[1] = 'receipts'
  AND (storage.foldername(name))[2] = (auth.uid())::text
  AND EXISTS (
    SELECT 1 FROM public.payment_receipts pr
    WHERE pr.file_path = storage.objects.name
      AND pr.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Admins can view all receipt files" ON storage.objects;
CREATE POLICY "Admins can view all receipt files"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'documents'
  AND (storage.foldername(name))[1] = 'receipts'
  AND (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'finance'))
  AND EXISTS (
    SELECT 1 FROM public.payment_receipts pr
    WHERE pr.file_path = storage.objects.name
  )
);

-- Admin notifications: explicit staff-only read policy (Realtime delivery)
CREATE POLICY "Staff can view notifications"
ON public.admin_notifications FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin')
  OR public.has_role(auth.uid(), 'coordinator')
  OR public.has_role(auth.uid(), 'finance')
);