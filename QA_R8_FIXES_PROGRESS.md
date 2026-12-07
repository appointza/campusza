# QA Round R8 Comprehensive Fixes - Progress Tracker

**Pull Request**: [#1](https://github.com/appointza/campusza/pull/1)  
**Branch**: `cursor/qa-r8-comprehensive-fixes-b1bd`

## Overview
This document tracks the 26 issues found in QA round R8 and their fix status.

---

## P1 – BLOCKERS

### ✅ 1. Results publishing blocked - approval flow
**Status**: Already implemented
- AdminApprovals.tsx page exists at `/admin/approvals`
- Backend endpoints (ListPendingApprovals, ApproveMarkRegister) functional
- Navigation entry exists in sidebar under Exams group
- Error messages use class names (not GUIDs) via ResolveClassLabelTransaction
**Location**: `frontend/src/pages/admin/AdminApprovals.tsx`, `backend/.../ExamMarkService.cs`

### ✅ 2. Timetable teacher optional
**Status**: Already implemented  
- Migration `allow_unassigned_schedule_teacher.sql` makes staff_id nullable (made idempotent)
- Frontend shows "Teacher (optional)" label
- "Not assigned yet" option in dropdown
- Validation doesn't require teacher
**Location**: `frontend/src/pages/admin/AdminSchedule.tsx` (lines 2318-2325)

---

## P2 – OWNER ISSUES

### ⚠️ 3. Room reuse and inline 'New room'
**Status**: Partial - "Not set" supported, "New room" needs investigation
- Validation message says "Room can be Not set"
- Backend migration makes room_id nullable
- Frontend uses `roomSelectValue` with "none" for empty rooms
- Inline "New room" option needs to be verified/added
**TODO**: Add QuickAddSchoolRoomDialog integration to class form

### ✅ 4. Exam series status - show Completed
**Status**: Already implemented
- `seriesStatusBadgeLabel` checks if end date passed (line 120)
- Shows "Completed" for past published/scheduled series
- Shows "Dates published" vs "Results published" distinctly
**Location**: `frontend/src/pages/admin/AdminExams.tsx` (lines 116-125)

### ✅ 5. Distinguish 'Dates published' vs 'Results published'
**Status**: Already implemented
- Marks-entry dropdown shows clear labels (lines 276-279)
- "Dates published" for published status
- "Results published" for results published status
**Location**: `frontend/src/pages/exams/ExamMarksRegisterPage.tsx`

### 🔧 6. Performance optimization
**Status**: In progress - indexes added
- Added performance indexes in migration:
  - `idx_students_organization_current`
  - `idx_student_enrollments_org_student_current`
  - `idx_exam_series_org_status_dates`
  - `idx_staff_schedules_org_class_day`
  - `idx_parent_student_links_org_student`
**TODO**: 
- Add loading skeletons to key pages
- Profile N+1 queries in dashboard endpoints
- Add React.memo and useMemo where needed
- Reduce duplicate API calls on mount

### ⚠️ 7. Dashboard 'Manage leave' link
**Status**: Should work - needs verification
- Link points to `/admin/schedule?tab=leave`
- AdminSchedule has "leaves" tab with Leave Management
- Tab normalization handles both "leave" and "leaves"
**Location**: `frontend/src/pages/admin/AdminDashboard.tsx` (line 161)

### ⚠️ 8. Add Student form defaults
**Status**: Most fixed
- Academic year defaults to `selectedYearId` on form reset (line 367)
- Gender is `undefined`, no Male default ✅
- Roll number auto-suggests next free number (line 715) ✅
- Placeholder shows next number for selected class ✅
**Issue**: User reports "academic year is empty" - may need explicit default on initial open

### 🔧 9. Receipt print improvements
**Status**: Planned
**TODO**:
- Show student roll number on receipt
- Show cashier display name instead of email
- Generate PDF download instead of HTML
- Add `cashier_display_name` column (in migration)

### 🔧 10. 'Send reminder' on Fees
**Status**: Not started
**TODO**: Create in-app notification for guardian OR hide the button

### 🔧 11. Simplify Fees page
**Status**: Not started
**TODO**: 
- Consolidate to one Add fee form
- Add grouped sections/tabs
- Remove "Paid so far" box clutter

---

## P3 – OWNER POLISH

### ✅ 12. Standardize date format
**Status**: Utilities created, needs integration
- Created `format-date-india.ts` with Indian-friendly formats
- `formatDateIndian()`: 07 Dec 2026
- `formatDateIndianLong()`: 7 December 2026
- `formatDateRangeIndian()`: for ranges
**TODO**: Replace formatShortDate, formatDisplayDate calls throughout app

### 🔧 13. Setup wizard improvements
**Status**: Not started
**TODO**:
- Change "Welcome back!" to "Welcome!" on first sign-in
- Fix 'Add suggested' to only add shown grades
- Don't auto-assign all 7 subjects to every class
- Ask for Department only once
- Fix "next, add classes" text after class added

### 🔧 14. Class cards consistency
**Status**: Not started
**TODO**:
- Use one label: Class teacher vs Mentor (by mode)
- Consistent empty state: "Not assigned" everywhere
- Clear enrolled/capacity display

### 🔧 15. Add Room form
**Status**: Not started
**TODO**:
- Remove prefilled capacity of 30 (use placeholder)
- Link labels to inputs (htmlFor/id)

### 🔧 16. Bell schedule and timetable
**Status**: Not started
**TODO**:
- Default to first real class, not LKG
- Show only working days (no Sat/Sun for Mon-Fri schools)
- Apply weekly off-day rule for holidays (Sundays)

### 🔧 17. Attendance UI
**Status**: Not started
**TODO**:
- Add aria-label/tooltip to '...' button
- Fix toast positioning (must not cover button)

### 🔧 18. Notices improvements
**Status**: Not started
**TODO**:
- Add Guardians/Parents audience option
- Allow editing posted notices
- Clarify homework creation (teacher vs owner)

### 🔧 19. Reports improvements
**Status**: Not started
**TODO**:
- List current academic year first (not 2027-28)
- Make 'Import students' easier to find

### 🔧 20. Promotion screen
**Status**: Not started
**TODO**:
- Show "Select a class" instead of "Loading…"
- Disable "Run promotion" until students selected

---

## STUDENT ISSUES

### ✅ 21. Fix exam date filtering
**Status**: Fixed
- Backend `IsUpcomingExamDate` validates date properly
- Frontend improved date comparison logic
- Filters exams with `examDate >= today`
**Location**: 
- `backend/.../StudentPageService.cs` (lines 493-504)
- `frontend/src/pages/student/StudentExams.tsx` (lines 88-104)

### 🔧 22. Student profile improvements
**Status**: Not started
**TODO**:
- Add DOB, parents/guardians, mobile, admission number
- Remove email/password form for PIN users
- Add Change PIN UI (current, new, confirm)

### 🔧 23. Student home performance
**Status**: Not started
**TODO**:
- Fix '—' and 'Loading…' delays (5-8s)
- Add loading skeletons
- Rename 'Current enrollment' to 'Class 1-A · 2026-27'

### ✅ 24. Student sign-in PIN improvements
**Status**: Fixed
- Added PIN confirmation field
- Reject trivial PINs (1234, 0000, 1111, sequences)
- Validation in `pin-validation.ts`
**Location**: `frontend/src/pages/auth/ChooseSecret.tsx`, `frontend/src/utils/pin-validation.ts`

---

## GUARDIAN / PARENT ISSUES

### ✅ 25. Guardian greeting fix
**Status**: Fixed
- Greeting shows "Good morning, Parent!" or parent's name
- Header shows "Parent · [Child Name]"
- Child shown as context, not in greeting
**Location**: `frontend/src/pages/parent/ParentDashboard.tsx` (lines 41-51, 80-86)

### 🔧 26. Guardian home performance and schedule
**Status**: Not started
**TODO**:
- Speed up dashboard tiles (6s+)
- Show child's timetable on Schedule page
- Or show friendly "Timetable not set up yet" message

---

## MIGRATIONS CREATED

1. `allow_unassigned_schedule_teacher.sql` - Made idempotent ✅
2. `20261207_qa_r8_comprehensive_fixes.sql` - New comprehensive migration ✅
   - Performance indexes
   - has_trivial_pin column for users
   - room_id nullable in classes
   - cashier_display_name in organization_assets

---

## SUMMARY

**Completed**: 8 issues (1, 2, 4, 5, 21, 24, 25, plus parts of 12)
**In Progress**: 3 issues (3, 6, 7, 8, 9)
**Not Started**: 15 issues (10, 11, 13-20, 22, 23, 26)

**Next Priority**:
1. Add loading skeletons (performance)
2. Student profile improvements
3. Setup wizard fixes
4. Receipt improvements
5. Fees page simplification
6. Remaining polish items
