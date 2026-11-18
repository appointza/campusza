import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ParentChildSummary } from "@/services/parent.service";
import { classDisplayName } from "@/utils/class-label";

type Props = {
  children: ParentChildSummary[];
  value: string;
  onChange: (studentId: string) => void;
  loading?: boolean;
};

export function ParentChildSelector({ children, value, onChange, loading }: Props) {
  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading children…</p>;
  }
  if (children.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No student profile on this login. Use the student&apos;s mobile and date of birth from admission.
      </p>
    );
  }

  const active = children.find((c) => c.studentid === value);
  const subtitle = active
    ? classDisplayName({ className: active.classname, grade: active.grade, section: active.section })
    : "";

  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Select child</p>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-11">
          <SelectValue placeholder="Choose a child">
            {active ? (
              <span>
                {active.studentname}
                {subtitle ? ` · ${subtitle}` : ""}
              </span>
            ) : (
              "Choose a child"
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {children.map((c) => (
            <SelectItem key={c.studentid} value={c.studentid}>
              {c.studentname}
              {classDisplayName({ className: c.classname, grade: c.grade, section: c.section })
                ? ` · ${classDisplayName({ className: c.classname, grade: c.grade, section: c.section })}`
                : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
