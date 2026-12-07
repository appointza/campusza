import { useCallback, useEffect, useState } from "react";
import {
  getActiveParentStudentId,
  parentService,
  setActiveParentStudentId,
  type ParentChildSummary,
} from "@/services/parent.service";

export function useParentStudent() {
  const [children, setChildren] = useState<ParentChildSummary[]>([]);
  // Wait until getLinkedChildren verifies a student belongs to the signed-in account
  // so stale localStorage from a prior login never triggers unauthorized requests.
  const [studentId, setStudentId] = useState("");
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await parentService.getLinkedChildren();
      setChildren(list);
      const stored = getActiveParentStudentId();
      const pick =
        list.find((c) => c.studentid === stored)?.studentid ??
        list.find((c) => c.isprimary)?.studentid ??
        list[0]?.studentid ??
        "";
      if (pick) {
        setActiveParentStudentId(pick);
        setStudentId(pick);
      } else {
        setActiveParentStudentId("");
        setStudentId("");
      }
    } catch {
      setChildren([]);
      setStudentId("");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectStudent = (id: string) => {
    setActiveParentStudentId(id);
    setStudentId(id);
  };

  const activeChild = children.find((c) => c.studentid === studentId);

  return { children, studentId, activeChild, loading, refresh, selectStudent };
}
