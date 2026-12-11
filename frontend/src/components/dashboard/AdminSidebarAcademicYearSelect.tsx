import { formatAcademicYear } from "@/utils/academic-year-format";
import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAdminAcademicYear } from "@/contexts/AdminAcademicYearContext";
import { collegeService, isCollegeInstitution } from "@/services/college.service";
import { orgTerms } from "@/utils/org-terminology";
import { CalendarRange } from "lucide-react";

export function AdminSidebarAcademicYearSelect() {
  const { academicYears, selectedYearId, setSelectedYearId, ready, selectedYearName } =
    useAdminAcademicYear();
  const [isCollege, setIsCollege] = useState(() => {
    try {
      const stored = localStorage.getItem("campusza_institution_type");
      return stored ? isCollegeInstitution(stored) : false;
    } catch {
      return false;
    }
  });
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

  if (!ready) {
    return (
      <div className="px-3 py-2.5 border-b border-sidebar-border/80 text-xs text-muted-foreground">
        Loading academic years…
      </div>
    );
  }

  if (academicYears.length === 0) {
    return (
      <div className="px-3 py-2.5 border-b border-sidebar-border/80 text-xs text-muted-foreground">
        Add an academic year under Settings → References.
      </div>
    );
  }

  return (
    <div className="px-3 py-2.5 border-b border-sidebar-border/80 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        <CalendarRange className="h-3.5 w-3.5" />
        Academic year
      </div>
      <Label htmlFor="admin-sidebar-year" className="sr-only">
        Academic year
      </Label>
      <Select value={selectedYearId || undefined} onValueChange={setSelectedYearId}>
        <SelectTrigger id="admin-sidebar-year" className="h-9 w-full text-sm">
          <SelectValue placeholder="Select year">{selectedYearName || "Select year"}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          {academicYears.map((y) => (
            <SelectItem key={y.id} value={y.id}>
              {formatAcademicYear(y.name)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-[10px] leading-snug text-muted-foreground">{terms.pickAnotherYear}</p>
    </div>
  );
}
