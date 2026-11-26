-- Add modality column to courses with CHECK constraint
ALTER TABLE courses 
ADD COLUMN modality TEXT NOT NULL DEFAULT 'presencial'
CHECK (modality IN ('presencial','online','hibrido'));

-- Add modality column to enrollments with CHECK constraint
ALTER TABLE enrollments
ADD COLUMN modality TEXT
CHECK (modality IN ('presencial','online','hibrido'));

-- Index for reporting queries
CREATE INDEX idx_enrollments_modality ON enrollments(modality);