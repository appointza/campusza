import { useEffect, useMemo, useState } from "react";
import { collegeService, isCollegeInstitution } from "@/services/college.service";
import { staffService } from "@/services/staff.service";
import {
  orgTerms,
  readStoredInstitutionType,
  rememberInstitutionType,
} from "@/utils/org-terminology";

let inflightOrgId = "";
let inflightPromise: Promise<boolean | null> | null = null;

function fetchOrgIsCollege(): Promise<boolean | null> {
  const orgId = staffService.getOrganizationId().trim();
  if (!orgId) {
    return Promise.resolve(null);
  }
  if (inflightPromise && inflightOrgId === orgId) {
    return inflightPromise;
  }
  inflightOrgId = orgId;
  inflightPromise = collegeService
    .institution()
    .then((info) => {
      rememberInstitutionType(info.institutiontype);
      return Boolean(info.iscollege) || isCollegeInstitution(info.institutiontype);
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });
  return inflightPromise;
}

/**
 * Resolves school vs college org type without flashing school labels on first load.
 * Seeds synchronously from localStorage when available; otherwise keeps `ready = false`
 * until the institution API resolves.
 */
export function useOrgType() {
  const initialStored = readStoredInstitutionType();
  const [isCollege, setIsCollege] = useState<boolean>(() =>
    initialStored ? isCollegeInstitution(initialStored) : false
  );
  const [ready, setReady] = useState<boolean>(() => Boolean(initialStored));

  useEffect(() => {
    let cancelled = false;
    void fetchOrgIsCollege().then((resolved) => {
      if (cancelled) return;
      if (resolved !== null) {
        setIsCollege(resolved);
      }
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const terms = useMemo(() => orgTerms(isCollege), [isCollege]);
  return { isCollege, ready, terms };
}
