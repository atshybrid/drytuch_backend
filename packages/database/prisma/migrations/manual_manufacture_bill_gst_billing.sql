-- GST treatment on supply bill (set once at sale — used on print, not re-asked)
ALTER TABLE manufacture.supply_bills
  ADD COLUMN IF NOT EXISTS gst_treatment VARCHAR(12) NOT NULL DEFAULT 'EXCLUSIVE';
