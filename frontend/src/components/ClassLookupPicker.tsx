import { useState } from "react";
import axios from "axios";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

/** Keep the list open, and still let each box in the form be clicked. */
function keepFooterOpen(event: React.PointerEvent) {
  event.stopPropagation();
  const target = event.target as HTMLElement;
  const field = target.closest("input, textarea, select");
  if (field instanceof HTMLSelectElement) return;
  if (field instanceof HTMLElement) {
    event.preventDefault();
    field.focus();
    return;
  }
  if (!target.closest("button")) event.preventDefault();
}

function saveErrorMessage(err: unknown, fallback: string): string {
  if (!axios.isAxiosError(err)) return fallback;
  const data = err.response?.data;
  if (typeof data === "string") {
    try {
      const parsed = JSON.parse(data) as { message?: string };
      if (parsed.message) return parsed.message;
    } catch {
      /* ignore */
    }
  }
  if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
    return data.message;
  }
  return fallback;
}

export type LookupOption = { id: string; name: string };

type ClassLookupPickerProps = {
  value?: string;
  options: LookupOption[];
  placeholder: string;
  emptyText: string;
  addLabel: string;
  namePlaceholder: string;
  /** Term also asks for start and end dates. The year is the one already chosen on the form. */
  mode?: "name" | "term";
  disabled?: boolean;
  triggerClassName?: string;
  onChange: (id: string) => void;
  onCreate: (draft: { name: string; startDate: string; endDate: string }) => Promise<string>;
};

/** Lookup dropdown. The last row adds a value without leaving the list. */
export function ClassLookupPicker({
  value,
  options,
  placeholder,
  emptyText,
  addLabel,
  namePlaceholder,
  mode = "name",
  disabled,
  triggerClassName,
  onChange,
  onCreate,
}: ClassLookupPickerProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const startAdd = () => {
    setName("");
    setStartDate("");
    setEndDate("");
    setAdding(true);
  };

  const stopKeys = (e: React.KeyboardEvent) => e.stopPropagation();

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    if (mode === "term" && (!startDate || !endDate)) {
      toast({ title: "Start and end dates are required", variant: "destructive" });
      return;
    }
    if (mode === "term" && endDate < startDate) {
      toast({ title: "End date must be after the start date", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const id = await onCreate({ name: trimmed, startDate, endDate });
      if (id) onChange(id);
      setAdding(false);
      setOpen(false);
    } catch (err) {
      toast({ title: saveErrorMessage(err, "Could not save"), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const selected = options.some((option) => option.id === value) ? value : undefined;

  return (
    <Select
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setAdding(false);
      }}
      value={selected}
      onValueChange={onChange}
      disabled={disabled}
    >
      <SelectTrigger className={triggerClassName ?? "w-full min-w-0"}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        {options.length === 0 ? (
          <div className="px-2 py-1.5 text-sm text-muted-foreground">{emptyText}</div>
        ) : (
          options.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.name}
            </SelectItem>
          ))
        )}
        <div
          className="sticky bottom-0 border-t border-border bg-popover p-2"
          onPointerDown={keepFooterOpen}
          onPointerUp={(event) => event.stopPropagation()}
        >
          {adding ? (
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{addLabel}</p>
              <Input
                className="h-8 text-sm"
                placeholder={namePlaceholder}
                value={name}
                autoFocus
                disabled={saving}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  stopKeys(e);
                  if (e.key === "Enter" && mode === "name") {
                    e.preventDefault();
                    void handleSave();
                  }
                }}
              />
              {mode === "term" ? (
                <div className="grid grid-cols-2 gap-1.5">
                  <Input
                    className="h-8 text-sm"
                    type="date"
                    aria-label="Start date"
                    value={startDate}
                    disabled={saving}
                    onChange={(e) => setStartDate(e.target.value)}
                    onKeyDown={stopKeys}
                  />
                  <Input
                    className="h-8 text-sm"
                    type="date"
                    aria-label="End date"
                    value={endDate}
                    disabled={saving}
                    onChange={(e) => setEndDate(e.target.value)}
                    onKeyDown={stopKeys}
                  />
                </div>
              ) : null}
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 flex-1"
                  disabled={saving}
                  onClick={() => setAdding(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 flex-1"
                  disabled={saving || !name.trim()}
                  onClick={() => void handleSave()}
                >
                  {saving ? "Saving…" : "Save"}
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" variant="ghost" size="sm" className="h-8 w-full justify-start" onClick={startAdd}>
              <Plus className="h-4 w-4 mr-2" />
              {addLabel}
            </Button>
          )}
        </div>
      </SelectContent>
    </Select>
  );
}
