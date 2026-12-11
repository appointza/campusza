import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ScheduleViewMode } from "../types";
import { useOrgType } from "@/hooks/use-org-type";

type Props = {
  value: ScheduleViewMode;
  onChange: (v: ScheduleViewMode) => void;
};

export function ViewSwitcher({ value, onChange }: Props) {
  const { isCollege, terms: orgWords } = useOrgType();
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as ScheduleViewMode)}>
      <TabsList>
        <TabsTrigger value="teacher">{orgWords.teacher} View</TabsTrigger>
        <TabsTrigger value="class">{orgWords.classNoun} View</TabsTrigger>
        <TabsTrigger value="room">Room View</TabsTrigger>
      </TabsList>
    </Tabs>
  );
}
