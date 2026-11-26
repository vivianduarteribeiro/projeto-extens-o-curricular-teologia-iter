
-- Tabela payment_receipts
CREATE TABLE public.payment_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  installment_id uuid NOT NULL REFERENCES installments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES profiles(user_id),
  file_path text NOT NULL,
  payment_date date,
  payment_method text,
  status text NOT NULL DEFAULT 'pending_review'
    CHECK (status IN ('pending_review', 'approved', 'rejected')),
  reviewed_by uuid REFERENCES profiles(user_id),
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT receipt_payment_method_check
    CHECK (payment_method IN ('PIX','TRANSFERENCIA','DINHEIRO'))
);

-- Indexes
CREATE INDEX idx_receipts_status ON payment_receipts(status);
CREATE INDEX idx_receipts_installment ON payment_receipts(installment_id);
CREATE UNIQUE INDEX unique_pending_receipt_per_installment
  ON payment_receipts(installment_id) WHERE status = 'pending_review';
CREATE INDEX idx_receipts_pending_review
  ON payment_receipts(status) WHERE status = 'pending_review';

-- RLS
ALTER TABLE public.payment_receipts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own receipts" ON public.payment_receipts
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own receipts" ON public.payment_receipts
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM installments i
      WHERE i.id = installment_id AND i.user_id = auth.uid()
    )
  );

CREATE POLICY "Admins can manage receipts" ON public.payment_receipts
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'finance'))
  WITH CHECK (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'finance'));

-- Trigger: reviewed_at automático
CREATE OR REPLACE FUNCTION public.set_receipt_reviewed_at()
RETURNS trigger AS $$
BEGIN
  IF NEW.status IN ('approved','rejected') AND OLD.status = 'pending_review' THEN
    NEW.reviewed_at = now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER trg_set_receipt_reviewed_at
  BEFORE UPDATE ON public.payment_receipts
  FOR EACH ROW EXECUTE FUNCTION public.set_receipt_reviewed_at();

-- Storage policies for receipts folder
CREATE POLICY "Users can upload receipts" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'documents' AND (storage.foldername(name))[1] = 'receipts'
    AND (storage.foldername(name))[2] = auth.uid()::text);

CREATE POLICY "Users can view own receipt files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = 'receipts'
    AND (storage.foldername(name))[2] = auth.uid()::text);

CREATE POLICY "Admins can view all receipt files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'documents' AND (storage.foldername(name))[1] = 'receipts'
    AND (has_role(auth.uid(), 'admin') OR has_role(auth.uid(), 'finance')));
