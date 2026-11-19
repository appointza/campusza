"""Two demo organizations with data on every admin screen.

School:  school.admin@campusza.demo
College: college.admin@campusza.demo
Password for both: Demo@12345

Safe to run again. It deletes only these two organizations and their rows.
"""
import hashlib
import json
from pathlib import Path

import psycopg2
from psycopg2.extras import Json

PASSWORD = "Demo@12345"
TODAY = "2026-11-13"
ACTOR = "demo"

SCHOOL = {
    "id": "demo-school-greenfield",
    "name": "Greenfield High School",
    "slug": "greenfield-demo-school",
    "email": "school.admin@campusza.demo",
    "type": "school",
    "phone": "9800000001",
}
COLLEGE = {
    "id": "demo-college-riverside",
    "name": "Riverside College",
    "slug": "riverside-demo-college",
    "email": "college.admin@campusza.demo",
    "type": "college",
    "phone": "9800000002",
}

CHILD_TABLES = [
    "exam_marks",
    "exam_seat_allocations",
    "exam_invigilators",
    "exam_session_rooms",
    "exam_session_classes",
    "exam_class_mark_registers",
    "exam_result_publications",
    "exam_audit_log",
    "exam_sessions",
    "exam_series",
    "document_requirement_students",
    "document_requirements",
    "student_grades",
    "student_fees",
    "student_promotions",
    "student_transfers",
    "student_academic_history",
    "attendance",
    "homework_assignments",
    "staff_replacements",
    "staff_schedules",
    "staff_leaves",
    "college_teaching_assignments",
    "student_course_enrollments",
    "student_enrollments",
    "batch_semester_progress",
    "classes",
    "admission_batches",
    "course_subjects",
    "course_semesters",
    "course_versions",
    "college_courses",
    "grade_periods",
    "school_calendar_day_overrides",
    "school_calendar_weekly_rules",
    "school_notices",
    "school_rooms",
    "class_fee_configurations",
    "terms",
    "staff",
    "students",
    "reference_values",
    "organization_admission_number_series",
    "users",
]


def connect():
    root = Path(__file__).resolve().parents[2]
    settings = json.loads((root / "appsettings.json").read_text(encoding="utf-8"))
    raw = settings["ApplicationSettings"]["postgresqlconnection"]
    parts = dict(item.split("=", 1) for item in raw.split(";") if "=" in item)
    return psycopg2.connect(
        host=parts["Host"],
        port=parts.get("Port", "5432"),
        dbname=parts["Database"],
        user=parts["Username"],
        password=parts["Password"],
    )


def password_hash():
    return hashlib.sha256(PASSWORD.encode("utf-8")).hexdigest()


def wipe(cur, org_id):
    for table in CHILD_TABLES:
        cur.execute("SAVEPOINT demo_wipe")
        try:
            cur.execute(f"DELETE FROM {table} WHERE organization_id = %s", (org_id,))
            cur.execute("RELEASE SAVEPOINT demo_wipe")
        except psycopg2.Error:
            cur.execute("ROLLBACK TO SAVEPOINT demo_wipe")
    cur.execute("DELETE FROM organizations WHERE id = %s", (org_id,))


def org(cur, spec):
    cur.execute(
        """
        INSERT INTO organizations (
            id, name, slug, email, phone, address_street, address_city, address_state,
            address_zip_code, address_country, website, type, status, subscription_plan,
            subscription_start_date, max_users, max_students, current_users, current_students,
            settings, is_active, created_by, updated_by, brand_primary_color
        ) VALUES (
            %s, %s, %s, %s, %s, '12 Lake Road', 'Chennai', 'Tamil Nadu',
            '600001', 'India', 'https://campusza.demo', %s, 'active', 'free',
            '2026-06-01', 50, 2000, 1, 12,
            %s, true, %s, %s, '#e85d04'
        )
        """,
        (
            spec["id"], spec["name"], spec["slug"], spec["email"], spec["phone"], spec["type"],
            Json({"onboardingComplete": True}), spec["email"], spec["email"],
        ),
    )
    cur.execute(
        """
        INSERT INTO users (
            id, email, username, password_hash, role, status, organization_id, profile_id,
            email_verified, two_factor_enabled, is_active, created_by, password_setup_required, isfactory
        ) VALUES (
            %s, %s, %s, %s, 'admin', 'active', %s, %s,
            true, false, true, %s, false, false
        )
        """,
        (
            spec["id"] + "-admin", spec["email"], spec["email"].split("@")[0],
            password_hash(), spec["id"], spec["id"] + "-admin", spec["email"],
        ),
    )
    cur.execute(
        """
        INSERT INTO organization_admission_number_series
            (organization_id, prefix, suffix, next_number, padding, auto_generate)
        VALUES (%s, %s, '', 20, 4, true)
        """,
        (spec["id"], "SCH" if spec["type"] == "school" else "COL"),
    )


def add_ref(cur, org_id, category, code, name, order):
    cur.execute(
        """
        INSERT INTO reference_values (
            category, code, name, short_name, description, value, display_order,
            metadata, is_system, is_default, status, organization_id, isfactory, is_active, created_by
        ) VALUES (
            %s, %s, %s, %s, '', %s, %s, '{}'::jsonb, false, %s, 'active', %s, false, true, %s
        ) RETURNING id
        """,
        (category, code, name, name, name, order, order == 0, org_id, ACTOR),
    )
    return str(cur.fetchone()[0])


def seed_refs(cur, org_id, college):
    years = {
        "2024-2025": add_ref(cur, org_id, "academic_year", "2024_2025", "2024-2025", 2),
        "2025-2026": add_ref(cur, org_id, "academic_year", "2025_2026", "2025-2026", 1),
        "2026-2027": add_ref(cur, org_id, "academic_year", "2026_2027", "2026-2027", 0),
        "2027-2028": add_ref(cur, org_id, "academic_year", "2027_2028", "2027-2028", 3),
    }
    grades = {}
    labels = ["Semester 1", "Semester 3", "Semester 5"] if college else ["8", "9", "10"]
    codes = ["SEM1", "SEM3", "SEM5"] if college else ["G8", "G9", "G10"]
    for i, (code, name) in enumerate(zip(codes, labels)):
        grades[name] = add_ref(cur, org_id, "grade", code, name, i)
    sections = {
        "A": add_ref(cur, org_id, "class_section", "A", "A", 0),
        "B": add_ref(cur, org_id, "class_section", "B", "B", 1),
    }
    subjects = {}
    for i, (code, name) in enumerate([
        ("ENG", "English"), ("MATH", "Mathematics"), ("SCI", "Science"),
        ("CS", "Computer Science"), ("JAVA", "Java Programming"),
    ]):
        subjects[name] = add_ref(cur, org_id, "subject", code, name, i)
    add_ref(cur, org_id, "department", "ACAD", "Academic", 0)
    add_ref(cur, org_id, "department", "ADMIN", "Administration", 1)
    exams = {
        "Midterm": add_ref(cur, org_id, "assessment", "MID", "Midterm", 0),
        "Final": add_ref(cur, org_id, "assessment", "FIN", "Final", 1),
    }
    add_ref(cur, org_id, "assessment_component", "THEORY", "Theory", 0)
    add_ref(cur, org_id, "assessment_component", "PRACTICAL", "Practical", 1)
    add_ref(cur, org_id, "staff_role", "TEACHER", "Teacher", 0)
    add_ref(cur, org_id, "staff_role", "PRINCIPAL", "Principal", 1)
    add_ref(cur, org_id, "leave_type", "SICK", "Sick Leave", 0)
    add_ref(cur, org_id, "leave_type", "CASUAL", "Casual Leave", 1)
    return years, grades, sections, subjects, exams


def add_term(cur, org_id, term_id, name, start, end, year_id):
    cur.execute(
        """
        INSERT INTO terms (
            id, name, start_date, end_date, status, academic_year, organization_id,
            description, is_active, created_by, updated_by
        ) VALUES (%s, %s, %s, %s, 'active', %s, %s, %s, true, %s, %s)
        """,
        (term_id, name, start, end, year_id, org_id, name, ACTOR, ACTOR),
    )


def add_staff(cur, org_id, staff_id, first, last, email, role, department, gender):
    full = f"{first} {last}"
    cur.execute(
        """
        INSERT INTO staff (
            id, staff_id, first_name, last_name, full_name, email, phone, gender,
            department, role, subjects, qualification, experience, joining_date, status,
            organization_id, is_active, created_by, updated_by
        ) VALUES (
            %s, %s, %s, %s, %s, %s, '9800011122', %s,
            %s, %s, %s, 'M.Sc', 8, '2020-06-01', 'active',
            %s, true, %s, %s
        )
        """,
        (staff_id, staff_id, first, last, full, email, gender, department, role, Json(["Mathematics", "Computer Science"]), org_id, ACTOR, ACTOR),
    )
    return full


def add_student(cur, org_id, sid, first, last, grade, section, roll, year_id, class_id, class_name, term_id, term_name, parent):
    full = f"{first} {last}"
    cur.execute(
        """
        INSERT INTO students (
            id, student_id, first_name, last_name, full_name, email, phone, date_of_birth, gender,
            address_city, address_state, address_country,
            parent_guardian_name, parent_guardian_relationship, parent_guardian_phone,
            class_id, class_name, grade, section, roll_number, admission_date, current_academic_year,
            current_term_id, current_term_name, status, organization_id, is_active, created_by, updated_by,
            extended_profile
        ) VALUES (
            %s, %s, %s, %s, %s, %s, '9800099000', '2010-04-12', %s,
            'Chennai', 'Tamil Nadu', 'India',
            %s, 'mother', '9800088000',
            %s, %s, %s, %s, %s, '2024-06-01', %s,
            %s, %s, 'active', %s, true, %s, %s, '{}'::jsonb
        )
        """,
        (
            sid, sid, first, last, full, f"{first}.{last}@student.demo".lower(),
            "female" if first in ("Meera", "Ananya", "Sara", "Diya") else "male",
            parent, class_id, class_name, grade, section, roll, year_id, term_id, term_name,
            org_id, ACTOR, ACTOR,
        ),
    )
    return full


def add_enrollment(cur, org_id, eid, student_id, year_id, class_id, class_name, grade, section, roll, term_id, term_name, current=True, joined="2026-06-01", left_date=None):
    cur.execute(
        """
        INSERT INTO student_enrollments (
            id, organization_id, student_id, academic_year, class_id, class_name, grade, section,
            roll_number, enrollment_status, joined_date, left_date, status, is_current, term_id, term_name, is_active, created_by
        ) VALUES (
            %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, true, %s
        )
        """,
        (eid, org_id, student_id, year_id, class_id, class_name, grade, section, roll,
         "enrolled" if current else "completed", joined, left_date,
         "current" if current else "completed", current, term_id, term_name, ACTOR),
    )


def add_class(cur, org_id, cid, name, grade, section, year_id, term_id, teacher_id, teacher_name, subject_id, subject_name, extra=None):
    extra = extra or {}
    subjects = [{
        "id": cid + "-sub",
        "subjectId": subject_id,
        "subjectName": subject_name,
        "teacherId": teacher_id,
        "teacherName": teacher_name,
        "weeklyHours": 5,
        "isOptional": False,
        "organizationId": org_id,
        "isActive": True,
    }]
    schedule = [{
        "id": cid + "-sch",
        "day": "monday",
        "startTime": "09:00",
        "endTime": "09:45",
        "subjectId": subject_id,
        "subjectName": subject_name,
        "teacherId": teacher_id,
        "teacherName": teacher_name,
        "room": "Room 12",
    }]
    cur.execute(
        """
        INSERT INTO classes (
            id, name, grade, section, academic_year, term_id, capacity, current_enrollment,
            room, school_room_id, class_teacher_id, class_teacher_name, subjects, schedule, status,
            organization_id, is_active, created_by, updated_by,
            course_id, admission_batch_id, course_semester_id, batch_semester_progress_id
        ) VALUES (
            %s, %s, %s, %s, %s, %s, 40, 3,
            'Room 12', %s, %s, %s, %s, %s, 'active',
            %s, true, %s, %s,
            %s, %s, %s, %s
        )
        """,
        (
            cid, name, grade, section, year_id, term_id,
            extra.get("room_id"), teacher_id, teacher_name, Json(subjects), Json(schedule),
            org_id, ACTOR, ACTOR,
            extra.get("course_id"), extra.get("batch_id"), extra.get("semester_id"), extra.get("progress_id"),
        ),
    )


def common_activity(cur, org_id, year_id, term_id, term_name, class_id, class_name, grade, teacher_id, teacher_name, subject_id, subject_name, students, room_id, exam_name):
    cur.execute(
        """
        INSERT INTO school_rooms (
            id, organization_id, name, building, floor, capacity, rows_count, columns_count,
            linked_class_id, is_active, created_by, updated_by
        ) VALUES (%s, %s, 'Room 12', 'Main block', '1', 40, 5, 6, %s, true, %s, %s)
        """,
        (room_id, org_id, class_id, ACTOR, ACTOR),
    )
    for idx, (sid, sname) in enumerate(students):
        status = "present" if idx < 2 else "absent"
        cur.execute(
            """
            INSERT INTO attendance (
                id, type, date, class_id, class_name, student_id, student_name, status,
                remarks, marked_by, organization_id, isactive, academic_year
            ) VALUES (%s, 'student', %s, %s, %s, %s, %s, %s, '', %s, %s, true, %s)
            """,
            (f"{class_id}-att-{idx}", TODAY, class_id, class_name, sid, sname, status, teacher_id, org_id, year_id),
        )
    cur.execute(
        """
        INSERT INTO attendance (
            id, type, date, class_id, class_name, staff_id, staff_name, status,
            remarks, marked_by, organization_id, isactive, academic_year
        ) VALUES (%s, 'staff', %s, %s, %s, %s, %s, 'present', '', %s, %s, true, %s)
        """,
        (class_id + "-att-staff", TODAY, class_id, class_name, teacher_id, teacher_name, ACTOR, org_id, year_id),
    )
    cur.execute(
        """
        INSERT INTO homework_assignments (
            id, organization_id, staff_id, staff_name, class_id, class_name, subject,
            title, description, assigned_date, due_date, status, is_active, created_by, academic_year
        ) VALUES (
            %s, %s, %s, %s, %s, %s, %s,
            'Read chapter 4', 'Answer the questions at the end of the chapter.', %s, '2026-11-18', 'assigned', true, %s, %s
        )
        """,
        (class_id + "-hw", org_id, teacher_id, teacher_name, class_id, class_name, subject_name, TODAY, ACTOR, year_id),
    )
    cur.execute(
        """
        INSERT INTO school_notices (
            id, organization_id, title, body, audience, publish_from, publish_to, academic_year, created_by, updated_by
        ) VALUES (%s, %s, 'Sports day', 'Sports day is on 20 Nov 2026. Regular classes end at noon.', 'all', '2026-11-01', '2026-11-20', %s, %s, %s)
        """,
        (org_id + "-notice", org_id, year_id, ACTOR, ACTOR),
    )
    for weekday, day_type, reason in ((0, "closed", "Sunday"), (6, "half_day", "Saturday half day")):
        cur.execute(
            """
            INSERT INTO school_calendar_weekly_rules (
                id, organization_id, term_id, weekday, day_type, reason, academic_year
            ) VALUES (%s, %s, %s, %s, %s, %s, %s)
            """,
            (f"{term_id}-w{weekday}", org_id, term_id, weekday, day_type, reason, year_id),
        )
    cur.execute(
        """
        INSERT INTO school_calendar_day_overrides (
            id, organization_id, term_id, calendar_date, day_type, reason, academic_year
        ) VALUES (%s, %s, %s, '2026-11-20', 'closed', 'Sports day', %s)
        """,
        (term_id + "-holiday", org_id, term_id, year_id),
    )
    cur.execute("SELECT name FROM reference_values WHERE id::text = %s", (year_id,))
    year_row = cur.fetchone()
    year_name = year_row[0] if year_row else ""
    cur.execute(
        """
        INSERT INTO grade_periods (
            id, organization_id, grade_id, grade_name, period_code, period_name, start_time, end_time, display_order, created_by,
            academic_year_id, academic_year_name, term_id, term_name
        ) VALUES
            (%s, %s, %s, %s, 'P1', 'Period 1', '09:00', '09:45', 1, %s, %s, %s, %s, %s),
            (%s, %s, %s, %s, 'P2', 'Period 2', '09:45', '10:30', 2, %s, %s, %s, %s, %s)
        """,
        (
            org_id + "-p1", org_id, grade, grade, ACTOR, year_id, year_name, term_id, term_name,
            org_id + "-p2", org_id, grade, grade, ACTOR, year_id, year_name, term_id, term_name,
        ),
    )
    cur.execute(
        """
        INSERT INTO staff_schedules (
            id, staff_id, staff_name, day, start_time, end_time, subject, subject_id,
            class_id, class_name, room, organization_id, academic_year
        ) VALUES (%s, %s, %s, 'monday', '09:00', '09:45', %s, %s, %s, %s, 'Room 12', %s, %s)
        """,
        (class_id + "-slot", teacher_id, teacher_name, subject_name, subject_id, class_id, class_name, org_id, year_id),
    )
    cur.execute(
        """
        INSERT INTO staff_leaves (
            id, staff_id, staff_name, leave_type, start_date, end_date, reason, status,
            applied_date, total_days, organization_id, academic_year
        ) VALUES (%s, %s, %s, 'sick', '2026-11-20', '2026-11-21', 'Fever', 'pending', '2026-11-13', 2, %s, %s)
        """,
        (org_id + "-leave", teacher_id, teacher_name, org_id, year_id),
    )
    series = org_id + "-series"
    session = org_id + "-session"
    cur.execute(
        """
        INSERT INTO exam_series (
            id, organization_id, term_id, academic_year, name, exam_type_ref_id, start_date, end_date,
            status, instructions, created_by, updated_by
        ) VALUES (%s, %s, %s, %s, %s, %s, '2026-11-16', '2026-11-18', 'Scheduled', 'Bring the hall ticket.', %s, %s)
        """,
        (series, org_id, term_id, year_id, exam_name, subject_id, ACTOR, ACTOR),
    )
    cur.execute(
        """
        INSERT INTO exam_sessions (
            id, organization_id, exam_series_id, subject_id, exam_date, start_time, end_time,
            duration_minutes, max_marks, passing_marks, status, marks_status, created_by, updated_by
        ) VALUES (%s, %s, %s, %s, '2026-11-16', '09:30', '12:30', 180, 100, 35, 'Scheduled', 'Draft', %s, %s)
        """,
        (session, org_id, series, subject_id, ACTOR, ACTOR),
    )
    cur.execute(
        """
        INSERT INTO exam_session_classes (id, organization_id, exam_session_id, class_id)
        VALUES (%s, %s, %s, %s)
        """,
        (session + "-class", org_id, session, class_id),
    )
    cur.execute(
        """
        INSERT INTO exam_class_mark_registers (
            id, organization_id, exam_series_id, class_id, marks_status, updated_by
        ) VALUES (%s, %s, %s, %s, 'Draft', %s)
        """,
        (series + "-reg", org_id, series, class_id, ACTOR),
    )
    for idx, (sid, _name) in enumerate(students):
        eid = sid + "-enr"
        cur.execute(
            """
            INSERT INTO exam_marks (
                id, organization_id, exam_session_id, student_enrollment_id, marks_obtained,
                attendance_status, entered_by, updated_by
            ) VALUES (%s, %s, %s, %s, %s, 'Present', %s, %s)
            """,
            (session + f"-m{idx}", org_id, session, eid, 78 - idx * 6, ACTOR, ACTOR),
        )
        cur.execute(
            """
            INSERT INTO student_fees (
                id, organization_id, student_id, student_name, enrollment_id, academic_year, term_id, term_name,
                class_id, class_name, fee_type, title, currency, total_amount, paid_amount, status, due_date, source
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'tuition', 'Term tuition', 'INR', 20000, %s, %s, '2026-11-30', 'manual')
            """,
            (
                sid + "-fee", org_id, sid, _name, eid, year_id, term_id, term_name, class_id, class_name,
                20000 if idx == 0 else (10000 if idx == 1 else 0),
                "paid" if idx == 0 else ("partial" if idx == 1 else "unpaid"),
            ),
        )
    cur.execute(
        """
        INSERT INTO class_fee_configurations (
            id, grade, class_id, class_name, semester_type, term_id, term_name, fee_structures,
            total_amount, currency, due_date, payment_schedule, number_of_installments, organization_id, created_by
        ) VALUES (%s, %s, %s, %s, 'term_based', %s, %s, %s, 20000, 'INR', '2026-11-30', 'one_time', 1, %s, %s)
        """,
        (org_id + "-feecfg", grade, class_id, class_name, term_id, term_name, Json([{"title": "Tuition", "amount": 20000}]), org_id, ACTOR),
    )
    doc = org_id + "-doc"
    cur.execute(
        """
        INSERT INTO document_requirements (
            id, grade, class_id, class_name, semester_type, term_id, term_name, document_type, action,
            is_required, required_at, assigned_staff_id, assigned_staff_name, description, organization_id, created_by, status
        ) VALUES (
            %s, %s, %s, %s, 'term_based', %s, %s, 'Birth certificate', 'collect',
            true, 'admission', %s, %s, 'Collect a copy for the file.', %s, %s, 'pending'
        )
        """,
        (doc, grade, class_id, class_name, term_id, term_name, teacher_id, teacher_name, org_id, ACTOR),
    )
    sid, sname = students[0]
    cur.execute(
        """
        INSERT INTO document_requirement_students (
            id, organization_id, document_requirement_id, student_id, status, notes, is_active, created_by, updated_by
        ) VALUES (%s, %s, %s, %s, 'submitted', 'Copy received.', true, %s, %s)
        """,
        (doc + "-row", org_id, doc, sid, ACTOR, ACTOR),
    )
    cur.execute(
        """
        INSERT INTO student_grades (
            id, organization_id, class_id, term_id, assessment_ref_id, student_id,
            components_json, final_weighted_score, final_percentage, letter_grade, is_active, created_by, updated_by
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, 78, 78, 'B', true, %s, %s)
        """,
        (sid + "-grade", org_id, class_id, term_id, subject_id, sid, Json([{"name": "Theory", "score": 78}]), ACTOR, ACTOR),
    )


def seed_school(cur):
    spec = SCHOOL
    org(cur, spec)
    org_id = spec["id"]
    years, grades, _sections, subjects, _exams = seed_refs(cur, org_id, False)
    y = years["2026-2027"]
    y_prev = years["2025-2026"]
    term = org_id + "-term1"
    term2 = org_id + "-term2"
    add_term(cur, org_id, term, "Term 1", "2026-06-01", "2026-11-30", y)
    add_term(cur, org_id, term2, "Term 2", "2026-12-01", "2027-02-28", y)
    add_term(cur, org_id, org_id + "-term3", "Term 3", "2027-03-01", "2027-04-30", y)
    add_term(cur, org_id, org_id + "-prev-term", "Term 2", "2025-12-01", "2026-04-30", y_prev)
    teacher = org_id + "-priya"
    other = org_id + "-ravi"
    teacher_name = add_staff(cur, org_id, teacher, "Priya", "Nair", "priya.nair@greenfield.demo", "teacher", "Academic", "female")
    other_name = add_staff(cur, org_id, other, "Ravi", "Menon", "ravi.menon@greenfield.demo", "teacher", "Academic", "male")
    room = org_id + "-room"
    classes = {}
    for grade, section in (("8", "A"), ("9", "A"), ("10", "A"), ("9", "B")):
        cid = f"{org_id}-g{grade}{section}".lower()
        name = f"Grade {grade} · {section}"
        add_class(cur, org_id, cid, name, grade, section, y, term, teacher, teacher_name, subjects["Mathematics"], "Mathematics", {"room_id": room})
        classes[(grade, section)] = (cid, name)
    people = {
        ("8", "A"): [("Aarav", "Shah", "Lakshmi Shah"), ("Diya", "Rao", "Anita Rao"), ("Kabir", "Khan", "Farah Khan")],
        ("9", "A"): [("Meera", "Iyer", "Sita Iyer"), ("Arjun", "Das", "Rekha Das"), ("Sara", "Ali", "Noor Ali")],
        ("10", "A"): [("Vikram", "Jain", "Pooja Jain"), ("Ananya", "Rao", "Kavita Rao"), ("Dev", "Patel", "Nita Patel")],
    }
    focus = []
    for (grade, section), kids in people.items():
        cid, cname = classes[(grade, section)]
        for i, (first, last, parent) in enumerate(kids, start=1):
            sid = f"{org_id}-{first}-{last}".lower()
            full = add_student(cur, org_id, sid, first, last, grade, section, i, y, cid, cname, term, "Term 1", parent)
            add_enrollment(cur, org_id, sid + "-enr", sid, y, cid, cname, grade, section, i, term, "Term 1", True)
            if (grade, section) == ("9", "A"):
                focus.append((sid, full))
    cid, cname = classes[("9", "A")]
    common_activity(
        cur, org_id, y, term, "Term 1", cid, cname, grades["9"], teacher, teacher_name,
        subjects["Mathematics"], "Mathematics", focus, room, "Grade 9 midterm",
    )
    cur.execute(
        """
        INSERT INTO staff_replacements (
            id, schedule_id, original_teacher_id, original_teacher_name, replacement_teacher_id, replacement_teacher_name,
            date, reason, assigned_by, assigned_date, status, organization_id, subject, academic_year
        ) VALUES (%s, %s, %s, %s, %s, %s, '2026-11-20', 'Priya is on leave', %s, '2026-11-13', 'active', %s, 'Mathematics', %s)
        """,
        (org_id + "-repl", cid + "-slot", teacher, teacher_name, other, other_name, ACTOR, org_id, y),
    )
    meera = f"{org_id}-meera-iyer"
    cur.execute(
        """
        INSERT INTO student_transfers (
            id, organization_id, student_id, enrollment_id, from_class_id, from_class_name, from_section,
            to_class_id, to_class_name, to_section, reason, effective_date, created_by
        ) VALUES (%s, %s, %s, %s, %s, %s, 'B', %s, %s, 'A', 'Moved to section A with friends', '2026-07-01', %s)
        """,
        (org_id + "-xfer", org_id, meera, meera + "-enr", classes[("9", "B")][0], classes[("9", "B")][1], cid, cname, ACTOR),
    )
    cur.execute(
        """
        INSERT INTO student_promotions (
            id, organization_id, student_id, student_name, from_grade, to_grade,
            academic_year_from, academic_year_to, promotion_type, promoted_by, notes, created_by
        ) VALUES (%s, %s, %s, 'Meera Iyer', '8', '9', %s, %s, 'promoted', %s, 'Promoted at the end of 2025-2026.', %s)
        """,
        (org_id + "-promo", org_id, meera, y_prev, y, ACTOR, ACTOR),
    )


def term_bounds(year_key, half):
    if half == "odd":
        return f"{year_key}-06-01", f"{year_key}-11-30"
    return f"{year_key}-12-01", f"{int(year_key) + 1}-04-30"


def seed_college(cur):
    spec = COLLEGE
    org(cur, spec)
    org_id = spec["id"]
    years, grades, _sections, subjects, _exams = seed_refs(cur, org_id, True)
    y24, y25, y26 = years["2024-2025"], years["2025-2026"], years["2026-2027"]
    terms = {}
    for year_id, prefix, start_year in ((y24, "2024", 2024), (y25, "2025", 2025), (y26, "2026", 2026)):
        odd = f"{org_id}-{prefix}-odd"
        even = f"{org_id}-{prefix}-even"
        add_term(cur, org_id, odd, "Odd", f"{start_year}-06-01", f"{start_year}-11-30", year_id)
        add_term(cur, org_id, even, "Even", f"{start_year}-12-01", f"{start_year + 1}-04-30", year_id)
        terms[(prefix, "odd")] = (odd, "Odd", year_id)
        terms[(prefix, "even")] = (even, "Even", year_id)

    teacher = org_id + "-ravi"
    other = org_id + "-lakshmi"
    teacher_name = add_staff(cur, org_id, teacher, "Ravi", "Kumar", "ravi.kumar@riverside.demo", "teacher", "Academic", "male")
    add_staff(cur, org_id, other, "Lakshmi", "Sharma", "lakshmi.sharma@riverside.demo", "teacher", "Academic", "female")

    course_bsc = org_id + "-bsc"
    course_btech = org_id + "-btech"
    ver_bsc = course_bsc + "-v"
    ver_btech = course_btech + "-v"
    cur.execute(
        """
        INSERT INTO college_courses (
            id, organization_id, course_code, course_name, duration_years, total_semesters, created_by, updated_by
        ) VALUES
            (%s, %s, 'BSC-CS', 'B.Sc Computer Science', 3, 6, %s, %s),
            (%s, %s, 'BTECH-CS', 'B.Tech Computer Science', 4, 8, %s, %s)
        """,
        (course_bsc, org_id, ACTOR, ACTOR, course_btech, org_id, ACTOR, ACTOR),
    )
    cur.execute(
        """
        INSERT INTO course_versions (id, organization_id, course_id, version_name, effective_from_year)
        VALUES (%s, %s, %s, 'Initial regulations', 2024), (%s, %s, %s, 'Initial regulations', 2024)
        """,
        (ver_bsc, org_id, course_bsc, ver_btech, org_id, course_btech),
    )
    semesters = {}
    for course, version, count in ((course_bsc, ver_bsc, 6), (course_btech, ver_btech, 8)):
        for n in range(1, count + 1):
            sid = f"{course}-s{n}"
            cur.execute(
                """
                INSERT INTO course_semesters (id, organization_id, course_version_id, semester_no, year_no, semester_name)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (sid, org_id, version, n, (n + 1) // 2, f"Semester {n}"),
            )
            semesters[(course, n)] = sid
            cur.execute(
                """
                INSERT INTO course_subjects (
                    id, organization_id, course_semester_id, subject_code, subject_name, credits
                ) VALUES (%s, %s, %s, %s, %s, 4)
                """,
                (sid + "-java", org_id, sid, f"CS{n}01", "Java Programming"),
            )

    def batch(batch_id, course, version, name, year_id, expected):
        cur.execute(
            """
            INSERT INTO admission_batches (
                id, organization_id, course_id, course_version_id, batch_name, admission_academic_year_id,
                expected_completion_date, status, created_by, updated_by
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, 'active', %s, %s)
            """,
            (batch_id, org_id, course, version, name, year_id, expected, ACTOR, ACTOR),
        )

    bsc_2024 = org_id + "-bsc-2024"
    bsc_2025 = org_id + "-bsc-2025"
    bsc_2026 = org_id + "-bsc-2026"
    btech_2024 = org_id + "-btech-2024"
    batch(bsc_2024, course_bsc, ver_bsc, "2024", y24, "2027-05-31")
    batch(bsc_2025, course_bsc, ver_bsc, "2025", y25, "2028-05-31")
    batch(bsc_2026, course_bsc, ver_bsc, "2026", y26, "2029-05-31")
    batch(btech_2024, course_btech, ver_btech, "2024", y24, "2028-05-31")

    plan = {
        bsc_2024: [(1, "2024", "odd", "completed"), (2, "2024", "even", "completed"), (3, "2025", "odd", "completed"), (4, "2025", "even", "completed"), (5, "2026", "odd", "active"), (6, "2026", "even", "planned")],
        bsc_2025: [(1, "2025", "odd", "completed"), (2, "2025", "even", "completed"), (3, "2026", "odd", "active"), (4, "2026", "even", "planned"), (5, None, None, "planned"), (6, None, None, "planned")],
        bsc_2026: [(1, "2026", "odd", "active"), (2, "2026", "even", "planned"), (3, None, None, "planned"), (4, None, None, "planned"), (5, None, None, "planned"), (6, None, None, "planned")],
        btech_2024: [(1, "2024", "odd", "completed"), (2, "2024", "even", "completed"), (3, "2025", "odd", "completed"), (4, "2025", "even", "completed"), (5, "2026", "odd", "active"), (6, "2026", "even", "planned"), (7, None, None, "planned"), (8, None, None, "planned")],
    }
    course_of = {bsc_2024: course_bsc, bsc_2025: course_bsc, bsc_2026: course_bsc, btech_2024: course_btech}
    code_of = {course_bsc: "BSC-CS", course_btech: "BTECH-CS"}
    name_of = {bsc_2024: "2024", bsc_2025: "2025", bsc_2026: "2026", btech_2024: "2024"}
    active_classes = []
    seats = {}
    room = org_id + "-room"
    for batch_id, steps in plan.items():
        course = course_of[batch_id]
        for n, year_key, half, status in steps:
            pid = f"{batch_id}-p{n}"
            term_id, start, end = None, None, None
            if year_key:
                term_id, _tname, _year = terms[(year_key, half)]
                start, end = term_bounds(year_key, half)
            cur.execute(
                """
                INSERT INTO batch_semester_progress (
                    id, organization_id, admission_batch_id, course_semester_id, academic_term_id, start_date, end_date, status
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                """,
                (pid, org_id, batch_id, semesters[(course, n)], term_id, start, end, status),
            )
            if status in ("active", "completed") and year_key:
                year_id = terms[(year_key, half)][2]
                tname = terms[(year_key, half)][1]
                cid = f"{batch_id}-a" if status == "active" else f"{batch_id}-s{n}"
                class_name = f"{code_of[course]} · {name_of[batch_id]} · Sem {n} · A"
                add_class(
                    cur, org_id, cid, class_name, f"Semester {n}", "A", year_id, term_id,
                    teacher, teacher_name, subjects["Java Programming"], "Java Programming",
                    {"room_id": room, "course_id": course, "batch_id": batch_id, "semester_id": semesters[(course, n)], "progress_id": pid},
                )
                seats[(batch_id, n)] = (cid, class_name, year_id, term_id, tname, year_key, half)
                if status == "active":
                    active_classes.append((batch_id, course, n, cid, class_name, year_id, term_id, semesters[(course, n)] + "-java"))
                    cur.execute(
                        """
                        INSERT INTO college_teaching_assignments (
                            id, organization_id, staff_id, course_subject_id, class_id, academic_term_id, created_by, updated_by
                        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
                        """,
                        (cid + "-teach", org_id, teacher, semesters[(course, n)] + "-java", cid, term_id, ACTOR, ACTOR),
                    )

    # Students for the active 2026 B.Sc semester 1 class, plus a few on the other active classes.
    stories = {
        bsc_2026: [("Ananya", "Rao", "Kavita Rao"), ("Dev", "Patel", "Nita Patel"), ("Sara", "Ali", "Noor Ali")],
        bsc_2025: [("Meera", "Iyer", "Sita Iyer"), ("Arjun", "Das", "Rekha Das")],
        bsc_2024: [("Vikram", "Jain", "Pooja Jain"), ("Diya", "Rao", "Anita Rao")],
        btech_2024: [("Kabir", "Khan", "Farah Khan"), ("Aarav", "Shah", "Lakshmi Shah")],
    }
    focus = []
    focus_meta = None
    for batch_id, course, n, cid, class_name, year_id, term_id, _subject in active_classes:
        kids = stories[batch_id]
        for i, (first, last, parent) in enumerate(kids, start=1):
            sid = f"{org_id}-{name_of[batch_id]}-{first}-{last}".lower()
            if batch_id == btech_2024:
                sid = f"{org_id}-btech-{first}-{last}".lower()
            attended = [step for step in plan[batch_id] if step[3] in ("completed", "active")]
            admitted, _ = term_bounds(attended[0][1], attended[0][2])
            full = add_student(cur, org_id, sid, first, last, f"Semester {n}", "A", i, year_id, cid, class_name, term_id, "Odd", parent)
            current_start, _current_end = term_bounds(seats[(batch_id, n)][5], seats[(batch_id, n)][6])
            add_enrollment(cur, org_id, sid + "-enr", sid, year_id, cid, class_name, f"Semester {n}", "A", i, term_id, "Odd", True, joined=current_start)
            previous = None
            for step_n, year_key, half, status in attended:
                seat = seats[(batch_id, step_n)]
                start, end = term_bounds(year_key, half)
                if status == "completed":
                    add_enrollment(
                        cur, org_id, f"{sid}-s{step_n}", sid, seat[2], seat[0], seat[1],
                        f"Semester {step_n}", "A", i, seat[3], seat[4], False, joined=start, left_date=end,
                    )
                if previous is not None:
                    prev_n, prev_seat, prev_end = previous
                    cur.execute(
                        """
                        INSERT INTO student_promotions (
                            id, organization_id, student_id, student_name, from_grade, from_class_id, from_class_name,
                            to_grade, to_class_id, to_class_name, academic_year_from, academic_year_to,
                            promotion_type, promotion_date, promoted_by, notes, created_by
                        ) VALUES (
                            %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'promoted', %s, %s, %s, %s
                        )
                        """,
                        (
                            f"{sid}-p{prev_n}-{step_n}", org_id, sid, full,
                            f"Semester {prev_n}", prev_seat[0], prev_seat[1],
                            f"Semester {step_n}", seat[0], seat[1],
                            prev_seat[2], seat[2], prev_end, teacher_name,
                            f"Promoted from Semester {prev_n} to Semester {step_n}.", ACTOR,
                        ),
                    )
                previous = (step_n, seat, end)
            cur.execute(
                """
                INSERT INTO student_course_enrollments (
                    id, organization_id, student_id, admission_batch_id, admission_date, created_by, updated_by
                ) VALUES (%s, %s, %s, %s, %s, %s, %s)
                """,
                (sid + "-course", org_id, sid, batch_id, admitted, ACTOR, ACTOR),
            )
            if batch_id == bsc_2026:
                focus.append((sid, full))
                focus_meta = (cid, class_name, year_id, term_id)
    cid, class_name, year_id, term_id = focus_meta
    common_activity(
        cur, org_id, year_id, term_id, "Odd", cid, class_name, grades["Semester 1"], teacher, teacher_name,
        subjects["Java Programming"], "Java Programming", focus, room, "B.Sc Semester 1 midterm",
    )


def main():
    conn = connect()
    conn.autocommit = False
    try:
        with conn.cursor() as cur:
            for spec in (SCHOOL, COLLEGE):
                cur.execute("SELECT id FROM organizations WHERE slug = %s OR id = %s", (spec["slug"], spec["id"]))
                row = cur.fetchone()
                if row:
                    wipe(cur, row[0])
                wipe(cur, spec["id"])
            seed_school(cur)
            seed_college(cur)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    print("demo data ready")
    print("school  school.admin@campusza.demo")
    print("college college.admin@campusza.demo")


if __name__ == "__main__":
    main()
