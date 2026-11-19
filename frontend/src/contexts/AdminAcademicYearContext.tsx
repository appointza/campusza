import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { referenceValueService } from "@/services/reference-value.service";
import {
  ReferenceValueCategory,
  getReferenceValuesByCategory,
  resolveReferenceValueName,
  type ReferenceValue,
} from "@/models/referencevalue.model";
import { academicYearsMatch } from "@/utils/academic-year-match";
import { shortYear } from "@/utils/class-label";
import { formatShortDate } from "@/utils/date";
import { readAcademicYearId, writeAcademicYearId } from "@/utils/academic-year-session";

export type AdminAcademicYearContextValue = {
  academicYears: ReferenceValue[];
  selectedYearId: string;
  selectedYearName: string;
  setSelectedYearId: (id: string) => void;
  reloadYears: (selectId?: string) => Promise<void>;
  ready: boolean;
  matchesSelectedYear: (stored: string | undefined) => boolean;
  resolveYearName: (refOrLabel?: string) => string;
};

const AdminAcademicYearContext = createContext<AdminAcademicYearContextValue | null>(null);

export function AdminAcademicYearProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  const [academicYears, setAcademicYears] = useState<ReferenceValue[]>([]);
  const [selectedYearId, setSelectedYearIdState] = useState("");
  const [ready, setReady] = useState(false);

  const reloadYears = useCallback(async (selectId?: string) => {
    const refs = await referenceValueService.getAll();
    const years = getReferenceValuesByCategory(refs, ReferenceValueCategory.ACADEMIC_YEAR);
    setAcademicYears(years);
    const stored = selectId || readAcademicYearId();
    const initial =
      (stored && years.some((y) => y.id === stored) && stored) ||
      years[0]?.id ||
      "";
    setSelectedYearIdState(initial);
    if (initial) writeAcademicYearId(initial);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setReady(true);
      return;
    }
    let cancelled = false;
    void reloadYears().catch(() => {
      if (!cancelled) setAcademicYears([]);
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, reloadYears]);

  const setSelectedYearId = useCallback((id: string) => {
    setSelectedYearIdState(id);
    writeAcademicYearId(id);
  }, []);

  const selectedYearName = useMemo(() => {
    const raw =
      resolveReferenceValueName(academicYears, ReferenceValueCategory.ACADEMIC_YEAR, selectedYearId) ||
      academicYears.find((y) => y.id === selectedYearId)?.name ||
      selectedYearId;
    const asYear = shortYear(raw);
    if (asYear && /^\d{4}-\d{2}$/.test(asYear)) return asYear;
    const asDate = String(raw || "").match(/^(\d{4}-\d{2}-\d{2})/);
    if (asDate) return formatShortDate(asDate[1]);
    return asYear || String(raw || "");
  }, [academicYears, selectedYearId]);

  const matchesSelectedYear = useCallback(
    (stored: string | undefined) => {
      if (!selectedYearId) return true;
      if (!stored?.trim()) return false;
      return academicYearsMatch(stored, selectedYearId, academicYears);
    },
    [selectedYearId, academicYears]
  );

  const resolveYearName = useCallback(
    (refOrLabel?: string) =>
      formatYearLabel(refOrLabel, academicYears) || refOrLabel?.trim() || "—",
    [academicYears]
  );

  const value = useMemo(
    (): AdminAcademicYearContextValue => ({
      academicYears,
      selectedYearId,
      selectedYearName,
      setSelectedYearId,
      reloadYears,
      ready,
      matchesSelectedYear,
      resolveYearName,
    }),
    [
      academicYears,
      selectedYearId,
      selectedYearName,
      setSelectedYearId,
      reloadYears,
      ready,
      matchesSelectedYear,
      resolveYearName,
    ]
  );

  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <AdminAcademicYearContext.Provider value={value}>{children}</AdminAcademicYearContext.Provider>
  );
}

function formatYearLabel(stored: string | undefined, academicYears: ReferenceValue[]) {
  if (!stored?.trim()) return "";
  return (
    shortYear(resolveReferenceValueName(academicYears, ReferenceValueCategory.ACADEMIC_YEAR, stored) || stored) ||
    stored
  );
}

export function useAdminAcademicYear(): AdminAcademicYearContextValue {
  const ctx = useContext(AdminAcademicYearContext);
  if (!ctx) {
    return {
      academicYears: [],
      selectedYearId: "",
      selectedYearName: "",
      setSelectedYearId: () => undefined,
      reloadYears: async () => undefined,
      ready: true,
      matchesSelectedYear: () => true,
      resolveYearName: (s) => s?.trim() || "—",
    };
  }
  return ctx;
}
