import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, FileSpreadsheet } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { referenceValueService } from "@/services/reference-value.service";
import { ReferenceValueCategory, type ReferenceValue } from "@/models/referencevalue.model";
import {
  collegeService,
  isCollegeInstitution,
  type CollegeBatchReport,
} from "@/services/college.service";
import { yearExportService } from "@/services/year-export.service";

const AdminReports = () => {
  const { toast } = useToast();
  const [ready, setReady] = useState(false);
  const [isCollege, setIsCollege] = useState(false);
  const [years, setYears] = useState<ReferenceValue[]>([]);
  const [batches, setBatches] = useState<CollegeBatchReport[]>([]);
  const [busyId, setBusyId] = useState("");

  useEffect(() => {
    let cancelled = false;
    collegeService
      .institution()
      .then(async (info) => {
        const college = info.iscollege || isCollegeInstitution(info.institutiontype);
        if (cancelled) return;
        setIsCollege(college);
        if (college) {
          const rows = await collegeService.batchAnalytics();
          if (!cancelled) setBatches(rows);
          return;
        }
        const values = await referenceValueService.getAll();
        if (cancelled) return;
        setYears(
          values
            .filter((item) => item.category === ReferenceValueCategory.ACADEMIC_YEAR && item.isActive !== false)
            .sort((a, b) => a.name.localeCompare(b.name))
        );
      })
      .catch((error) => {
        if (!cancelled) {
          toast({
            title: "Download",
            description: error instanceof Error ? error.message : "Could not load the download list.",
            variant: "destructive",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [toast]);

  const downloadYear = async (year: ReferenceValue) => {
    setBusyId(year.id);
    try {
      await yearExportService.schoolYear(year.id, year.name);
      toast({ title: "Excel downloaded", description: `${year.name} is saved.` });
    } catch (error) {
      toast({
        title: "Download",
        description: error instanceof Error ? error.message : "Could not download this year.",
        variant: "destructive",
      });
    } finally {
      setBusyId("");
    }
  };

  const downloadBatch = async (batch: CollegeBatchReport) => {
    setBusyId(batch.admissionbatchid);
    try {
      await yearExportService.collegeBatch(batch.admissionbatchid, batch.label);
      toast({ title: "Excel downloaded", description: `${batch.label} is saved.` });
    } catch (error) {
      toast({
        title: "Download",
        description: error instanceof Error ? error.message : "Could not download this course.",
        variant: "destructive",
      });
    } finally {
      setBusyId("");
    }
  };

  return (
    <DashboardLayout role="admin">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Download</h1>
          <p className="text-sm text-muted-foreground">
            {isCollege
              ? "Each finished course is one Excel file, covering the whole duration."
              : "Each academic year is one Excel file."}
          </p>
        </div>
        {!ready ? <p className="text-sm text-muted-foreground">Loading…</p> : null}
        {ready && !isCollege && years.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add an academic year in Settings first.</p>
        ) : null}
        {ready && isCollege && batches.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add a batch first. The file is ready after that course is complete.</p>
        ) : null}
        {ready && !isCollege
          ? years.map((year) => (
            <Card key={year.id}>
              <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
                <div>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <FileSpreadsheet className="h-5 w-5" />
                    {year.name}
                  </CardTitle>
                  <CardDescription>Students, {isCollege ? "sections" : "classes"}, fees, attendance, homework, and published results for this year.</CardDescription>
                </div>
                <Button disabled={busyId === year.id} onClick={() => void downloadYear(year)}>
                  <Download className="mr-2 h-4 w-4" />
                  {busyId === year.id ? "Preparing…" : "Download Excel"}
                </Button>
              </CardHeader>
            </Card>
          ))
          : null}
        {ready && isCollege
          ? batches.map((batch) => {
            const complete = (batch.status || "").toLowerCase() === "completed";
            return (
              <Card key={batch.admissionbatchid}>
                <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-lg">
                      <FileSpreadsheet className="h-5 w-5" />
                      {batch.label}
                    </CardTitle>
                    <CardDescription>
                      {complete
                        ? "Students, semesters, fees, and published results for the whole course."
                        : "Download is ready when this course is complete."}
                    </CardDescription>
                  </div>
                  <Button disabled={!complete || busyId === batch.admissionbatchid} onClick={() => void downloadBatch(batch)}>
                    <Download className="mr-2 h-4 w-4" />
                    {busyId === batch.admissionbatchid ? "Preparing…" : "Download Excel"}
                  </Button>
                </CardHeader>
                {!complete ? <CardContent className="pt-0 text-sm text-muted-foreground">Still running</CardContent> : null}
              </Card>
            );
          })
          : null}
      </div>
    </DashboardLayout>
  );
};

export default AdminReports;
