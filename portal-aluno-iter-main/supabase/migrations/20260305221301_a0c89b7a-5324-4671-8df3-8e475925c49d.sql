-- Migrate old statuses to new model
UPDATE public.applications SET status = 'PENDING_REVIEW' WHERE status = 'PENDING_PAYMENT';
UPDATE public.applications SET status = 'ENROLLED' WHERE status = 'CONVERTED';
UPDATE public.applications SET status = 'REJECTED' WHERE status = 'EXPIRED';

-- Change default
ALTER TABLE public.applications ALTER COLUMN status SET DEFAULT 'PENDING_REVIEW';