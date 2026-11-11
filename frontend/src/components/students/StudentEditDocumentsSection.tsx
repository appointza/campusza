import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { classConfigurationService } from "@/services/class-configuration.service";
import { documentRequirementStudentService } from "@/services/document-requirement-student.service";
import { staffService } from "@/services/staff.service";
import {
  getDocumentTypeLabel,
  type DocumentRequirement,
} from "@/models/class-configuration.model";
import type { StudentEnrollmentContext } from "@/components/students/StudentEditDialog";
import { useStudentCurrentEnrollment } from "@/components/students/useStudentCurrentEnrollment";

type StudentDocumentStatus = "pending" | "issued" | "collected" | "not_required";

type StudentEditDocumentsSectionProps = {
  studentId: string;
  enrollment: StudentEnrollmentContext;
  enabled: boolean;
};

function statusLabel(status: StudentDocumentStatus, action: DocumentRequirement["action"]): string {
  if (status === "not_required") return "Not required";
  if (status === "pending") return "Pending";
  if (action === "issue") return status === "issued" ? "Issued" : "Pending issue";
  return status === "collected" ? "Collected" : "Pending collection";
}

export function StudentEditDocumentsSection({
  studentId,
  enrollment,
  enabled,
}: StudentEditDocumentsSectionProps) {
  const { toast } = useToast();
  const placement = useStudentCurrentEnrollment(studentId, enrollment, enabled);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState("");
  const [requirements, setRequirements] = useState<DocumentRequirement[]>([]);
  const [statusByReq, setStatusByReq] = useState<Record<string, StudentDocumentStatus>>({});
  const [recordIdByReq, setRecordIdByReq] = useState<Record<string, string>>({});

  const placementClass = placement.scopedEnrollment;

  const load = useCallback(async () => {
    if (!studentId) return;
    setLoading(true);
    try {
      const e = placementClass;
      const [gradeDocs, classDocs, studentRows] = await Promise.all([
        e.grade
          ? classConfigurationService.getDocumentRequirements({ grade: e.grade })
          : Promise.resolve([]),
        e.classId
          ? classConfigurationService.getDocumentRequirements({ classId: e.classId })
          : Promise.resolve([]),
        documentRequirementStudentService.select({
          organizationid: staffService.getOrganizationId(),
          studentid: studentId,
        }),
      ]);

      const merged = new Map<string, DocumentRequirement>();
      [...gradeDocs, ...classDocs]
        .filter((d) => d.isActive)
        .forEach((d) => merged.set(d.id, d));

      const reqs = [...merged.values()].sort((a, b) =>
        getDocumentTypeLabel(a.documentType).localeCompare(getDocumentTypeLabel(b.documentType))
      );
      setRequirements(reqs);

      const statusMap: Record<string, StudentDocumentStatus> = {};
      const idMap: Record<string, string> = {};
      for (const row of studentRows) {
        if (!row.documentrequirementid) continue;
        statusMap[row.documentrequirementid] = row.status as StudentDocumentStatus;
        if (row.id) idMap[row.documentrequirementid] = row.id;
      }
      for (const req of reqs) {
        if (!statusMap[req.id]) statusMap[req.id] = "pending";
      }
      setStatusByReq(statusMap);
      setRecordIdByReq(idMap);
    } catch {
      toast({ title: "Could not load documents", variant: "destructive" });
      setRequirements([]);
    } finally {
      setLoading(false);
    }
  }, [studentId, placementClass, toast]);

  useEffect(() => {
    if (enabled && studentId && placement.ready) void load();
  }, [enabled, studentId, placement.ready, load]);

  const setStatus = async (req: DocumentRequirement, status: StudentDocumentStatus) => {
    setSavingId(req.id);
    setStatusByReq((prev) => ({ ...prev, [req.id]: status }));
    try {
      const saved = await documentRequirementStudentService.save({
        id: recordIdByReq[req.id],
        organizationid: staffService.getOrganizationId(),
        documentrequirementid: req.id,
        studentid: studentId,
        status,
      });
      if (saved.id) {
        setRecordIdByReq((prev) => ({ ...prev, [req.id]: saved.id! }));
      }
      toast({ title: "Document status saved" });
    } catch {
      toast({ title: "Save failed", variant: "destructive" });
      void load();
    } finally {
      setSavingId("");
    }
  };

  const quickComplete = (req: DocumentRequirement) => {
    const next: StudentDocumentStatus = req.action === "issue" ? "issued" : "collected";
    void setStatus(req, next);
  };

  const intro = useMemo(() => {
    if (placement.classLabel) {
      return `Document rules for this student (configs for current class ${placement.classLabel}; all terms).`;
    }
    return "Document rules from class/grade config for this student.";
  }, [placement.classLabel]);

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">{intro}</p>
      <p className="text-xs text-muted-foreground">
        Rules come from{" "}
        <Link to="/admin/class-config" className="text-primary underline-offset-4 hover:underline">
          Class config → Documents
        </Link>
        . Mark each item as issued (school gives) or collected (school receives).
      </p>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Document</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Quick</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground text-sm py-6">
                  Loading…
                </TableCell>
              </TableRow>
            ) : requirements.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground text-sm py-6">
                  No document rules for this student&apos;s class/grade. Add them under Class config.
                </TableCell>
              </TableRow>
            ) : (
              requirements.map((req) => {
                const status = statusByReq[req.id] || "pending";
                return (
                  <TableRow key={req.id}>
                    <TableCell>
                      <p className="text-sm font-medium">{getDocumentTypeLabel(req.documentType)}</p>
                      {req.description ? (
                        <p className="text-xs text-muted-foreground">{req.description}</p>
                      ) : null}
                      {req.termName ? (
                        <p className="text-[10px] text-muted-foreground mt-0.5">Term: {req.termName}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize text-xs">
                        {req.action === "issue" ? "Issue" : "Collect"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Select
                        value={status}
                        onValueChange={(v) => void setStatus(req, v as StudentDocumentStatus)}
                        disabled={savingId === req.id}
                      >
                        <SelectTrigger className="h-8 text-xs w-[160px]">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pending">Pending</SelectItem>
                          <SelectItem value={req.action === "issue" ? "issued" : "collected"}>
                            {req.action === "issue" ? "Issued" : "Collected"}
                          </SelectItem>
                          <SelectItem value="not_required">Not required</SelectItem>
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] text-muted-foreground mt-1">
                        {statusLabel(status, req.action)}
                      </p>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={savingId === req.id}
                        onClick={() => quickComplete(req)}
                      >
                        Mark {req.action === "issue" ? "issued" : "collected"}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
