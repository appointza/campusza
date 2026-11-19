-- Empty string is not in the check list and fails student insert/update.
-- Prefer NULL when the semester type is not set.
UPDATE students
SET current_semester_type = NULL
WHERE current_semester_type IS NOT NULL
  AND TRIM(current_semester_type) = '';
