-- Drop rigid role check constraint on staff table so college roles (Faculty, HOD, Section advisor)
-- and custom roles created via Settings / Wizard are supported.
ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_role_check;
