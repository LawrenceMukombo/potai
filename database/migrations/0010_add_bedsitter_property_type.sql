-- Migration 0010: Add 'bedsitter' to properties.property_type (Additive, Non-Destructive)

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  SELECT conname INTO constraint_name
  FROM pg_constraint
  WHERE conrelid = 'properties'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%property_type%';

  IF constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE properties DROP CONSTRAINT %I', constraint_name);
  END IF;
END $$;

ALTER TABLE properties
  ADD CONSTRAINT chk_properties_property_type CHECK (property_type IN (
    'bedsitter',
    'house',
    'apartment',
    'residential_plot',
    'commercial_land',
    'farm_smallholding',
    'commercial_building',
    'boarding_house'
  ));
