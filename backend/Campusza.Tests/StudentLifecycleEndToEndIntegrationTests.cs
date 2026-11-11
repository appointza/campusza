using Campusza.Models.Campusza;
using Campusza.Services.Campusza;
using Campusza.Utils;
using Npgsql;
using Xunit;
using Xunit.Abstractions;

namespace Campusza.Tests;

[Trait("Category", "Integration")]
[Trait("Category", "PostgreSQL")]
[Trait("Category", "Lifecycle")]
public class StudentLifecycleEndToEndIntegrationTests
{
    private readonly ITestOutputHelper? _output;

    public StudentLifecycleEndToEndIntegrationTests(ITestOutputHelper? output = null)
    {
        _output = output;
    }

    [Fact]
    public async Task Complete_student_lifecycle_on_postgresql()
    {
        await using var fixture = await StudentLifecycleIntegrationFixture.TryBootstrapAsync();
        if (fixture == null)
        {
            _output?.WriteLine("SKIP: No PostgreSQL or org with classes/terms.");
            return;
        }

        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(
            fixture.ConnectionString, fixture.OrganizationId, fixture.StaffEmail);

        var admissionNo = $"{fixture.RunId}-ADM";
        var student = await AdmitAsync(service, fixture, admissionNo, fixture.ClassFromId, fixture.YearFrom, 91);
        fixture.TrackStudent(student.id);
        Assert.Equal(1, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id));

        var currentAfterAdmit = await service.GetCurrent(student.id, fixture.OrganizationId, fixture.StaffEmail);
        Assert.NotNull(currentAfterAdmit);
        var firstEnrollmentId = currentAfterAdmit!.id;
        fixture.TrackEnrollment(firstEnrollmentId);

        var examMarkId = await fixture.InsertExamMarkForEnrollmentAsync(firstEnrollmentId);
        if (examMarkId != null)
        {
            Assert.True(await ExamMarkExistsAsync(fixture.ConnectionString, firstEnrollmentId));
        }

        // Promote
        var promoted = await service.PromoteStudents(new PromoteStudentsRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            fromacademicyear = fixture.YearFrom,
            fromclassid = fixture.ClassFromId,
            toacademicyear = fixture.YearTo,
            toclassid = fixture.ClassToId,
            toclassname = $"{fixture.RunId}-7A",
            tograde = "7",
            students = new List<StudentPromotionOutcome>
            {
                new() { studentid = student.id, outcome = "promote", rollnumber = 92 }
            }
        });
        Assert.Single(promoted);
        Assert.Equal(1, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id));
        if (examMarkId != null)
            Assert.True(await ExamMarkExistsAsync(fixture.ConnectionString, firstEnrollmentId));

        var currentAfterPromote = await service.GetCurrent(student.id, fixture.OrganizationId, fixture.StaffEmail);
        Assert.NotNull(currentAfterPromote);
        fixture.TrackEnrollment(currentAfterPromote!.id);

        // In-school transfer
        var transferred = await service.TransferStudent(new TransferStudentRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            studentid = student.id,
            enrollmentid = currentAfterPromote.id,
            toclassid = fixture.ClassAltSectionId,
            toclassname = $"{fixture.RunId}-6B",
            tograde = "7",
            tosection = "B",
            rollnumber = 93,
            reason = "lifecycle in-school transfer",
            effectivedate = DateTime.SpecifyKind(DateTime.UtcNow, DateTimeKind.Unspecified),
        });
        Assert.True(transferred.iscurrent);
        Assert.Equal(1, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id));

        // Repeat (second student)
        var repeatStudent = await AdmitAsync(service, fixture, $"{fixture.RunId}-REP", fixture.ClassFromId, fixture.YearFrom, 94);
        fixture.TrackStudent(repeatStudent.id);
        await service.PromoteStudents(new PromoteStudentsRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            fromacademicyear = fixture.YearFrom,
            fromclassid = fixture.ClassFromId,
            toacademicyear = fixture.YearTo,
            toclassid = fixture.ClassFromId,
            toclassname = $"{fixture.RunId}-6A",
            students = new List<StudentPromotionOutcome>
            {
                new() { studentid = repeatStudent.id, outcome = "repeat", rollnumber = 95 }
            }
        });
        Assert.Equal(1, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, repeatStudent.id));

        // Transfer out
        await service.PromoteStudents(new PromoteStudentsRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            fromacademicyear = fixture.YearTo,
            fromclassid = fixture.ClassAltSectionId,
            students = new List<StudentPromotionOutcome>
            {
                new() { studentid = student.id, outcome = "transfer_out" }
            }
        });
        Assert.Equal(0, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id));
        Assert.Equal("transferred", await GetStudentStatusAsync(fixture, student.id));

        // Left school (repeat student)
        await service.PromoteStudents(new PromoteStudentsRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            fromacademicyear = fixture.YearTo,
            fromclassid = fixture.ClassFromId,
            students = new List<StudentPromotionOutcome>
            {
                new() { studentid = repeatStudent.id, outcome = "left_school" }
            }
        });
        Assert.Equal(0, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, repeatStudent.id));
        Assert.Equal("inactive", await GetStudentStatusAsync(fixture, repeatStudent.id));

        // Re-admission same students.id + admission number
        var readmitted = await service.ReEnrollStudent(new ReEnrollStudentRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            studentid = student.id,
            classid = fixture.ClassFromId,
            academicyear = fixture.YearTo,
            rollnumber = 96,
            notes = "lifecycle re-admission",
        });
        fixture.TrackEnrollment(readmitted.id);
        Assert.Equal(student.id, readmitted.studentid);
        Assert.Equal(admissionNo, await StudentLifecycleIntegrationFixture.GetStudentAdmissionNumberAsync(
            fixture.ConnectionString, student.id));
        Assert.Equal(1, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id));

        // Historical enrollments
        var history = await service.Select(new StudentEnrollmentSelectReq
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            studentid = student.id,
        });
        Assert.True(history.Count >= 3);
        Assert.Equal(1, history.Count(e => e.iscurrent));
    }

    [Fact]
    public async Task Cross_organization_access_is_rejected()
    {
        await using var fixture = await StudentLifecycleIntegrationFixture.TryBootstrapAsync();
        if (fixture == null) return;

        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(
            fixture.ConnectionString, fixture.OrganizationId, fixture.StaffEmail);
        var student = await AdmitAsync(service, fixture, $"{fixture.RunId}-XORG", fixture.ClassFromId, fixture.YearFrom, 97);
        fixture.TrackStudent(student.id);
        try
        {
            await Assert.ThrowsAsync<AppException>(() => service.ReEnrollStudent(new ReEnrollStudentRequest
            {
                organizationid = "foreign-org-lifecycle-test",
                email = fixture.StaffEmail,
                studentid = student.id,
                classid = fixture.ClassFromId,
            }));
        }
        finally
        {
            await CloseAndCleanupStudent(fixture, student.id);
        }
    }

    [Fact]
    public async Task Promotion_rolls_back_entire_transaction_on_failure()
    {
        await using var fixture = await StudentLifecycleIntegrationFixture.TryBootstrapAsync();
        if (fixture == null) return;

        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(
            fixture.ConnectionString, fixture.OrganizationId, fixture.StaffEmail);
        var student = await AdmitAsync(service, fixture, $"{fixture.RunId}-RB", fixture.ClassFromId, fixture.YearFrom, 98);
        fixture.TrackStudent(student.id);
        var before = await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id);

        await Assert.ThrowsAsync<Exception>(() => service.PromoteStudents(new PromoteStudentsRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            fromacademicyear = fixture.YearFrom,
            fromclassid = fixture.ClassFromId,
            toacademicyear = fixture.YearTo,
            toclassid = "missing-class-lifecycle",
            students = new List<StudentPromotionOutcome>
            {
                new() { studentid = student.id, outcome = "promote" }
            }
        }));

        var after = await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id);
        Assert.Equal(before, after);
    }

    [Fact]
    public async Task Concurrent_promotion_attempts_leave_one_current_enrollment()
    {
        await using var fixture = await StudentLifecycleIntegrationFixture.TryBootstrapAsync();
        if (fixture == null) return;

        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(
            fixture.ConnectionString, fixture.OrganizationId, fixture.StaffEmail);
        var student = await AdmitAsync(service, fixture, $"{fixture.RunId}-CONC-P", fixture.ClassFromId, fixture.YearFrom, 99);
        fixture.TrackStudent(student.id);

        var req = new PromoteStudentsRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            fromacademicyear = fixture.YearFrom,
            fromclassid = fixture.ClassFromId,
            toacademicyear = fixture.YearTo,
            toclassid = fixture.ClassToId,
            toclassname = $"{fixture.RunId}-7A",
            students = new List<StudentPromotionOutcome>
            {
                new() { studentid = student.id, outcome = "promote", rollnumber = 100 }
            }
        };

        var t1 = service.PromoteStudents(req);
        var t2 = service.PromoteStudents(req);
        try
        {
            await Task.WhenAll(t1, t2);
        }
        catch
        {
            // At least one may fail after the other commits
        }

        Assert.Equal(1, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id));
    }

    [Fact]
    public async Task Concurrent_re_admission_attempts_leave_one_current_enrollment()
    {
        await using var fixture = await StudentLifecycleIntegrationFixture.TryBootstrapAsync();
        if (fixture == null) return;

        var service = EnrollmentIntegrationTestHost.CreateEnrollmentService(
            fixture.ConnectionString, fixture.OrganizationId, fixture.StaffEmail);
        var student = await AdmitAsync(service, fixture, $"{fixture.RunId}-CONC-R", fixture.ClassFromId, fixture.YearFrom, 101);
        fixture.TrackStudent(student.id);

        await service.PromoteStudents(new PromoteStudentsRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            fromacademicyear = fixture.YearFrom,
            fromclassid = fixture.ClassFromId,
            students = new List<StudentPromotionOutcome>
            {
                new() { studentid = student.id, outcome = "transfer_out" }
            }
        });
        Assert.Equal(0, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id));

        var req = new ReEnrollStudentRequest
        {
            organizationid = fixture.OrganizationId,
            email = fixture.StaffEmail,
            studentid = student.id,
            classid = fixture.ClassFromId,
            academicyear = fixture.YearTo,
            rollnumber = 102,
        };

        var t1 = service.ReEnrollStudent(req);
        var t2 = service.ReEnrollStudent(req);
        try { await Task.WhenAll(t1, t2); } catch { }

        Assert.Equal(1, await StudentLifecycleIntegrationFixture.CountCurrentEnrollmentsAsync(
            fixture.ConnectionString, fixture.OrganizationId, student.id));
    }

  private static async Task<Campusza.Models.Campusza.Student> AdmitAsync(
        StudentEnrollmentService service,
        StudentLifecycleIntegrationFixture fixture,
        string admissionNo,
        string classId,
        string academicYear,
        int roll)
    {
        var dob = DateTime.SpecifyKind(new DateTime(2012, 6, 15), DateTimeKind.Unspecified);
        return await service.CreateStudentWithEnrollment(new CreateStudentWithEnrollmentReq
        {
            email = fixture.StaffEmail,
            student = new Campusza.Models.Campusza.Student
            {
                organizationid = fixture.OrganizationId,
                studentid = admissionNo,
                firstname = "Lifecycle",
                lastname = fixture.RunId,
                fullname = $"Lifecycle {fixture.RunId}",
                phone = "9876543210",
                dateofbirth = dob,
                gender = "male",
                status = "active",
                currentsemestertype = "term_based",
                admissiondate = dob,
                parentguardianname = "Lifecycle Guardian",
                parentguardianrelationship = "guardian",
                parentguardianphone = "9876543211",
            },
            enrollment = new StudentEnrollment
            {
                organizationid = fixture.OrganizationId,
                classid = classId,
                academicyear = academicYear,
                rollnumber = roll,
                section = classId == fixture.ClassAltSectionId ? "B" : "A",
            },
        });
    }

    private static async Task<string> GetStudentStatusAsync(
        StudentLifecycleIntegrationFixture fixture, string studentId)
    {
        await using var conn = new NpgsqlConnection(fixture.ConnectionString);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(
            "SELECT status FROM students WHERE id = @id", conn);
        cmd.Parameters.AddWithValue("id", studentId);
        return (await cmd.ExecuteScalarAsync() as string) ?? "";
    }

    private static async Task<bool> ExamMarkExistsAsync(string cs, string enrollmentId)
    {
        await using var conn = new NpgsqlConnection(cs);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(
            "SELECT COUNT(*)::int FROM exam_marks WHERE student_enrollment_id = @id", conn);
        cmd.Parameters.AddWithValue("id", enrollmentId);
        return (int)(await cmd.ExecuteScalarAsync() ?? 0) > 0;
    }

    private static async Task CloseAndCleanupStudent(StudentLifecycleIntegrationFixture fixture, string studentId)
    {
        await using var conn = new NpgsqlConnection(fixture.ConnectionString);
        await conn.OpenAsync();
        await new NpgsqlCommand("DELETE FROM student_enrollments WHERE student_id = @id", conn)
        { Parameters = { new("id", studentId) } }.ExecuteNonQueryAsync();
        await new NpgsqlCommand("DELETE FROM students WHERE id = @id", conn)
        { Parameters = { new("id", studentId) } }.ExecuteNonQueryAsync();
    }
}
