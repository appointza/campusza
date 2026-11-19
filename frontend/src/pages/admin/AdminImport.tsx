import { useEffect, useMemo, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { rosterImportService, type RosterRow } from "@/services/roster-import.service";
import { describeApiError } from "@/utils/api-error";
import { collegeService, isCollegeInstitution } from "@/services/college.service";
import { orgTerms } from "@/utils/org-terminology";

type Kind = "student" | "staff";

function downloadText(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function csvCell(value: string) {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

function errorFile(kind: Kind, rows: RosterRow[]) {
  const header = kind === "staff"
    ? "Name,Role,Subjects,Phone,Email,Joining date,Row,Problem"
    : "Name,Gender,Date of birth,Class,Section,Roll no,Admission no,Parent name,Sign-in mobile,Parent email,Address,Row,Problem";
  const lines = rows.map((row) => {
    const cells = kind === "staff"
      ? [row.name, row.role, row.subjects, row.phone, row.email, row.joiningdate, String(row.rownumber), row.reason]
      : [row.name, row.gender, row.dateofbirth, row.classlabel, row.section, row.rollno, row.admissionno, row.parentname, row.parentphone, row.parentemail, row.address, String(row.rownumber), row.reason];
    return cells.map((cell) => csvCell(cell || "")).join(",");
  });
  downloadText(kind === "staff" ? "Staff-rows-to-fix.csv" : "Student-rows-to-fix.csv", [header, ...lines].join("\n"));
}

function passwordFile(rows: RosterRow[]) {
  const lines = ["Name,Phone or email,Temporary password"];
  rows.forEach((row) => {
    lines.push([row.name, row.phone || row.parentphone || row.email, row.temporarypassword || ""].map((cell) => csvCell(cell || "")).join(","));
  });
  downloadText("Temporary-passwords.csv", lines.join("\n"));
}

const AdminImport = () => {
  const { toast } = useToast();
  const [isCollege, setIsCollege] = useState(false);
  const terms = orgTerms(isCollege);

  useEffect(() => {
    let cancelled = false;
    collegeService
      .institution()
      .then((info) => {
        if (!cancelled) setIsCollege(Boolean(info.iscollege) || isCollegeInstitution(info.institutiontype));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const [kind, setKind] = useState<Kind>("student");
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(0);
  const [rows, setRows] = useState<RosterRow[] | null>(null);

  const counts = useMemo(() => {
    const list = rows ?? [];
    return {
      valid: list.filter((row) => row.status === "valid").length,
      error: list.filter((row) => row.status === "error").length,
      duplicate: list.filter((row) => row.status === "duplicate").length,
    };
  }, [rows]);

  const problems = (rows ?? []).filter((row) => row.status !== "valid").slice(0, 50);

  const readFile = async (file: File) => {
    setBusy("Reading file…");
    setProgress(0);
    setRows(null);
    try {
      const preview = await rosterImportService.preview(kind, file);
      setRows(preview.rows || []);
      toast({
        title: "File checked",
        description: `${preview.validcount} ready, ${preview.errorcount} need a fix, ${preview.duplicatecount} already exist.`,
      });
    } catch (error) {
      toast({ title: "Could not read this file", description: error instanceof Error ? error.message : "Try the template.", variant: "destructive" });
    } finally {
      setBusy("");
    }
  };

  const saveValid = async () => {
    const valid = (rows ?? []).filter((row) => row.status === "valid");
    if (valid.length === 0) {
      toast({ title: "No rows to save", description: "Fix the file and upload it again.", variant: "destructive" });
      return;
    }
    setBusy("Saving…");
    setProgress(0);
    const passwords: RosterRow[] = [];
    let saved = 0;
    try {
      for (let index = 0; index < valid.length; index += rosterImportService.batchSize) {
        const batch = valid.slice(index, index + rosterImportService.batchSize);
        const result = await rosterImportService.commitBatch(kind, batch);
        saved += result.saved || 0;
        passwords.push(...(result.passwords || []));
        setProgress(Math.round(Math.min(index + batch.length, valid.length) / valid.length * 100));
      }
      toast({ title: "Import finished", description: `${saved} ${kind === "staff" ? "staff" : "students"} saved. Nothing was emailed or texted.` });
      if (passwords.length > 0) passwordFile(passwords);
      setRows((current) => (current || []).filter((row) => row.status !== "valid"));
    } catch (error) {
      toast({
        title: "Import stopped",
        description: describeApiError(error, "Couldn't save this student. Check the section and semester."),
        variant: "destructive",
      });
    } finally {
      setBusy("");
    }
  };

  return (
    <DashboardLayout role="admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-display font-bold">Import people</h1>
          <p className="text-muted-foreground text-sm">Add many students or staff from Excel. Only correct rows are saved.</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>{kind === "staff" ? "Staff" : "Students"}</CardTitle>
            <CardDescription>
              {kind === "staff"
                ? "Columns: name, role, subjects, phone, email, joining date."
                : isCollege
                  ? `Columns: name, gender, date of birth (12-04-2010), section (full name such as BSC-CS · 2026-29 · Sem 1 · A), or programme / batch / semester / section, roll no, admission no, guardian name, sign-in mobile, guardian email, address. Sign-in mobile is the same number as Add Student. ${terms.importClassHint}`
                  : "Columns: name, gender, date of birth (12-04-2010), class, section, roll no, admission no, parent name, sign-in mobile, parent email, address. Sign-in mobile is the same number as Add Student. A class like 1-A must already exist."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant={kind === "student" ? "default" : "outline"} onClick={() => { setKind("student"); setRows(null); }}>Students</Button>
              <Button type="button" variant={kind === "staff" ? "default" : "outline"} onClick={() => { setKind("staff"); setRows(null); }}>Staff</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={!!busy} onClick={() => void rosterImportService.template(kind)}>Download template</Button>
              <Button type="button" variant="outline" disabled={!!busy} onClick={() => void rosterImportService.exportList(kind)}>Export current list</Button>
              <label className="inline-flex items-center">
                <input
                  className="sr-only"
                  type="file"
                  accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void readFile(file);
                  }}
                />
                <span className="inline-flex h-10 cursor-pointer items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground">Upload file</span>
              </label>
            </div>
            {busy ? <p className="text-sm text-muted-foreground">{busy}</p> : null}
            {progress > 0 ? (
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary" style={{ width: `${progress}%` }} />
              </div>
            ) : null}
            {rows ? (
              <div className="space-y-3">
                <p className="text-sm">
                  {counts.valid} ready to save. {counts.error} with a problem. {counts.duplicate} already in the school or repeated in the file.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" disabled={!!busy || counts.valid === 0} onClick={() => void saveValid()}>Save ready rows</Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={counts.error + counts.duplicate === 0}
                    onClick={() => errorFile(kind, (rows || []).filter((row) => row.status !== "valid"))}
                  >
                    Download rows to fix
                  </Button>
                </div>
                {problems.length > 0 ? (
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b text-left">
                          <th className="p-2">Row</th>
                          <th className="p-2">Name</th>
                          <th className="p-2">Problem</th>
                        </tr>
                      </thead>
                      <tbody>
                        {problems.map((row) => (
                          <tr key={`${row.rownumber}-${row.admissionno}-${row.email}`} className="border-b">
                            <td className="p-2">{row.rownumber}</td>
                            <td className="p-2">{row.name}</td>
                            <td className="p-2">{row.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {counts.error + counts.duplicate > problems.length ? (
                      <p className="p-2 text-xs text-muted-foreground">Showing the first {problems.length}. Download the rest.</p>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
};

export default AdminImport;
