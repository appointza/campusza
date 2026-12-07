import { useEffect, useState } from "react";
import axios from "axios";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { schoolRoomApi } from "@/services/school-room.service";
import { Plus } from "lucide-react";

function saveRoomErrorMessage(err: unknown, fallback: string): string {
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
  return fallback;
}

type QuickAddSchoolRoomDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (room: { id: string; name: string }) => void;
  defaultCapacity?: number;
};

export function QuickAddSchoolRoomDialog({
  open,
  onOpenChange,
  onCreated,
  defaultCapacity,
}: QuickAddSchoolRoomDialogProps) {
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState<number | "">(
    defaultCapacity && defaultCapacity > 0 ? defaultCapacity : ""
  );

  useEffect(() => {
    if (!open) return;
    setName("");
    setCapacity(defaultCapacity && defaultCapacity > 0 ? defaultCapacity : "");
  }, [open, defaultCapacity]);

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast({ title: "Room name is required", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const cap = typeof capacity === "number" && capacity > 0 ? capacity : 0;
      const saved = await schoolRoomApi.save({
        name: trimmed,
        capacity: cap,
        isActive: true,
      });
      toast({ title: "Room created", description: trimmed });
      onCreated({ id: saved.id, name: saved.name });
      onOpenChange(false);
    } catch (err) {
      toast({
        title: saveRoomErrorMessage(err, "Could not save room"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add room</DialogTitle>
          <DialogDescription>
            Creates a school room you can assign as this class homeroom. Same rooms are used on the timetable and exams.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <div className="space-y-2">
            <Label htmlFor="quick-room-name">Room name *</Label>
            <Input
              id="quick-room-name"
              placeholder="e.g. Room 101"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleSave();
                }
              }}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="quick-room-capacity">Capacity</Label>
            <Input
              id="quick-room-capacity"
              type="number"
              min={1}
              placeholder="e.g. 40"
              value={capacity}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "") {
                  setCapacity("");
                  return;
                }
                setCapacity(parseInt(raw, 10) || 0);
              }}
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving…" : "Save room"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type ClassRoomPickerProps = {
  roomId?: string;
  onRoomChange: (roomId: string) => void;
  roomOptions: Array<{ id: string; name: string }>;
  selectValue: (roomId?: string) => string;
  homeroomOwner?: (
    roomId: string,
    exceptClassId?: string,
    academicYear?: string
  ) => { name: string } | undefined;
  exceptClassId?: string;
  academicYear?: string;
  defaultCapacity?: number;
  onRoomListRefresh: () => Promise<Array<{ id: string; name: string }>>;
  triggerClassName?: string;
};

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

/** Room dropdown for class homeroom. The last row adds a room without leaving the list. */
export function ClassRoomPicker({
  roomId,
  onRoomChange,
  roomOptions,
  selectValue,
  homeroomOwner,
  exceptClassId,
  academicYear,
  defaultCapacity,
  onRoomListRefresh,
  triggerClassName,
}: ClassRoomPickerProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState<number | "">("");

  const startAdd = () => {
    setName("");
    setCapacity(defaultCapacity && defaultCapacity > 0 ? defaultCapacity : "");
    setAdding(true);
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast({ title: "Room name is required", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const cap = typeof capacity === "number" && capacity > 0 ? capacity : 0;
      const saved = await schoolRoomApi.save({
        name: trimmed,
        capacity: cap,
        isActive: true,
      });
      await onRoomListRefresh();
      onRoomChange(saved.id);
      toast({ title: "Room added", description: trimmed });
      setAdding(false);
      setOpen(false);
    } catch (err) {
      toast({
        title: saveRoomErrorMessage(err, "Could not save room"),
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Select
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setAdding(false);
      }}
      value={selectValue(roomId)}
      onValueChange={(value) => onRoomChange(value === "none" ? "" : value)}
    >
      <SelectTrigger className={triggerClassName ?? "w-full min-w-0"}>
        <SelectValue placeholder="Select room" />
      </SelectTrigger>
      <SelectContent className="max-h-80">
        <SelectItem value="none">Not set</SelectItem>
        {roomOptions.length === 0 ? (
          <div className="px-2 py-1.5 text-sm text-muted-foreground">No rooms yet</div>
        ) : (
          roomOptions.map((room) => {
            const shared = homeroomOwner?.(room.id, exceptClassId, academicYear);
            return (
              <SelectItem key={room.id} value={room.id}>
                {shared ? `${room.name} (also ${shared.name})` : room.name}
              </SelectItem>
            );
          })
        )}
        <div
          className="sticky bottom-0 border-t border-border bg-popover p-2"
          onPointerDown={keepFooterOpen}
          onPointerUp={(event) => event.stopPropagation()}
        >
          {adding ? (
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">+ New room</p>
              <Input
                id="class-inline-room-name"
                className="h-8 text-sm"
                placeholder="Room name"
                value={name}
                autoFocus
                disabled={saving}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  e.stopPropagation();
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleSave();
                  }
                }}
              />
              <Input
                id="class-inline-room-capacity"
                className="h-8 text-sm"
                type="number"
                min={1}
                placeholder="Capacity (optional)"
                value={capacity}
                disabled={saving}
                onChange={(e) => {
                  const raw = e.target.value;
                  if (raw === "") {
                    setCapacity("");
                    return;
                  }
                  setCapacity(parseInt(raw, 10) || 0);
                }}
                onKeyDown={(e) => e.stopPropagation()}
              />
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
              + New room
            </Button>
          )}
        </div>
      </SelectContent>
    </Select>
  );
}
