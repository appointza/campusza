import { useEffect, useState } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { parentService } from "@/services/parent.service";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function ParentNotifications() {
  const [notices, setNotices] = useState<{ title: string; body: string }[]>([]);

  useEffect(() => {
    parentService.getNotificationsPage().then((data) => {
      const raw = data as Record<string, unknown>;
      setNotices(
        Array.isArray(raw.notices)
          ? raw.notices.map((n) => {
              const row = n as Record<string, unknown>;
              return { title: String(row.title ?? ""), body: String(row.body ?? "") };
            })
          : [],
      );
    });
  }, []);

  return (
    <DashboardLayout role="parent" userName="Parent">
      <div className="mx-auto max-w-lg space-y-4">
        <h1 className="text-xl font-bold">Announcements</h1>
        {notices.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active notices.</p>
        ) : (
          notices.map((n, i) => (
            <Card key={i}>
              <CardHeader>
                <CardTitle className="text-base">{n.title || "Notice"}</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap">{n.body}</p>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </DashboardLayout>
  );
}
