-- Performance indexes for dashboard queries
-- Improves student, parent, and admin dashboard load times

-- Students table - frequently filtered by organization_id and is_active
CREATE INDEX IF NOT EXISTS idx_students_org_active 
ON students(organization_id, is_active) 
WHERE is_active = true;

-- Student enrollments - critical for dashboard queries
CREATE INDEX IF NOT EXISTS idx_student_enrollments_student_org 
ON student_enrollments(student_id, organization_id, is_active) 
WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_student_enrollments_class_org 
ON student_enrollments(class_id, organization_id, is_active) 
WHERE is_active = true;

-- Attendance - heavily queried with date ranges
CREATE INDEX IF NOT EXISTS idx_attendance_student_date 
ON attendance(organization_id, student_id, date, type) 
WHERE type = 'student';

CREATE INDEX IF NOT EXISTS idx_attendance_staff_date 
ON attendance(organization_id, staff_id, date, type) 
WHERE type = 'staff';

-- Homework assignments - filtered by class, status, and dates
CREATE INDEX IF NOT EXISTS idx_homework_class_status 
ON homework_assignments(organization_id, class_id, status, due_date) 
WHERE is_active = true;

-- Staff table - filtered by organization and active status
CREATE INDEX IF NOT EXISTS idx_staff_org_active 
ON staff(organization_id, is_active) 
WHERE is_active = true;

-- Staff schedules - queried by staff_id and day
CREATE INDEX IF NOT EXISTS idx_staff_schedules_staff_day 
ON staff_schedules(organization_id, staff_id, day, is_active) 
WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_staff_schedules_class_day 
ON staff_schedules(organization_id, class_id, day, is_active) 
WHERE is_active = true;

-- Exam marks - frequently queried by student
CREATE INDEX IF NOT EXISTS idx_exam_marks_student 
ON exam_marks(organization_id, student_id, exam_series_id);

-- Staff leave - queried by staff_id and date range
CREATE INDEX IF NOT EXISTS idx_staff_leave_dates 
ON staff_leave(organization_id, staff_id, start_date, end_date, status) 
WHERE status IN ('approved', 'pending');

-- Student guardians - loaded for profile pages
CREATE INDEX IF NOT EXISTS idx_student_guardians_student 
ON student_guardians(student_id, organization_id, is_active) 
WHERE is_active = true;

-- Users - frequently joined and filtered by role
CREATE INDEX IF NOT EXISTS idx_users_profile_role 
ON users(profile_id, role, organization_id, is_active) 
WHERE is_active = true;
