# Student lifecycle acceptance report (Phase 6)

**Run date:** 2026-11-11  
**Database:** Dev PostgreSQL via `ApplicationSettings:postgresqlconnection` (override with `CAMPUSZA_INTEGRATION_POSTGRES`).  
**Test assembly:** `Campusza.Tests` — filter `Category=Lifecycle` and `FullyQualifiedName~StudentEnrollment`.

## Executed results (this run)

| Suite | Result |
|-------|--------|
| `Category=Lifecycle` (5 tests) | **5 passed**, 0 failed |
| `FullyQualifiedName~StudentEnrollment` excluding `OneCurrent` (28 tests) | **28 passed**, 0 failed |
| `StudentEnrollmentOneCurrentIntegrationTests` | **1 passed** (unique index + duplicate rejection) |

## Scenario matrix

| # | Test case | Expected | Actual (this run) | Pass/Fail | Remaining defects |
|---|-----------|----------|-------------------|-----------|-------------------|
| 1 | New admission (`CreateStudentWithEnrollment`) | One current enrollment; placement synced | 1 `is_current` row after admit | **Pass** | — |
| 2 | Promotion to next year | Old row closed; one new current | Promote closed prior; single current in Y2 class | **Pass** | — |
| 3 | Repeat same year | New enrollment; same student id | Repeat student current in target year | **Pass** | — |
| 4 | In-school transfer | `student_transfers` + new current | Transfer returned `iscurrent=true`; count=1 | **Pass** | — |
| 5 | Transfer out | Zero current; status `transferred` | count=0; status transferred | **Pass** | Fixed `current_semester_type` cleared to NULL (was `''`) |
| 6 | Left school | Zero current; status `inactive` | count=0; status inactive | **Pass** | — |
| 7 | Re-admission | Same `students.id` + admission number | ReEnroll matched ids; admission unchanged | **Pass** | — |
| 8 | Historical enrollments | Multiple non-current rows retained | `Select` returned ≥3 rows; exactly 1 current | **Pass** | — |
| 9 | Exam marks on closed enrollment | `exam_marks` row kept on first enrollment id | Row still present after promote | **Pass** (when exam fixture created) | Skipped mark insert if org lacks exam module tables |
| 10 | Cross-org rejection | Trusted org blocks foreign org | `AppException` on mismatched org | **Pass** | — |
| 11 | Concurrent promotion | At most one current after parallel promote | Parallel promote; final count=1 | **Pass** | — |
| 12 | Concurrent re-admission | At most one current after parallel re-admit | Parallel re-enroll; final count=1 | **Pass** | — |
| 13 | Promotion rollback | Failed promote leaves state unchanged | Invalid target class; current count unchanged | **Pass** | — |
| 14 | One current after mutations | Always ≤1 current after admit/promote/transfer/re-admit | Asserted after each step | **Pass** | DB index `uq_student_enrollments_one_current_per_org_student` must exist in all envs |
| 15 | Zero current after transfer_out / left_school | No `is_current` rows | Asserted for both outcomes | **Pass** | — |

## Bugs fixed during Phase 6 testing

1. **`ClearStudentPlacementPointerTransaction`** set `current_semester_type = ''`, violating `students_current_semester_type_check` — now **NULL**.
2. **`SavePromotionRecordTransaction`** wrote empty `to_class_id` / `from_class_id` strings, violating FK — now **NULL** when empty.
3. **Npgsql timestamp** on admission — `StudentService` / `StudentUserService` use **Unspecified** timestamps for PostgreSQL `timestamp without time zone`.

## Production readiness recommendation

**Conditional go** for student lifecycle APIs on PostgreSQL when:

- Phase 1 migration (one current partial unique index) is applied on staging/production.
- Staff sessions populate trusted org context (or sign-in email on API payloads).
- Exam lifecycle tests optional until exam module seeded on CI DB.

**Before full production sign-off:**

- Run `StudentEnrollmentOneCurrentIntegrationTests` on each environment after migration.
- Point GitHub `integration-tests.yml` at a migrated + seeded database (empty `postgres:16` alone is insufficient).

## Test data isolation

- Prefix **`LC6-`** on classes, students, admission numbers, exam fixtures.
- `StudentLifecycleIntegrationFixture.DisposeAsync` deletes only tracked `LC6-` rows.
