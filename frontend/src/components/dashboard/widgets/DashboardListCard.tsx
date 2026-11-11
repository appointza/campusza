import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type DashboardListCardProps = {
  title: string;
  count?: number;
  loading?: boolean;
  emptyMessage: string;
  footerHref?: string;
  footerLabel?: string;
  children: React.ReactNode;
};

export function DashboardListCard({
  title,
  count,
  loading,
  emptyMessage,
  footerHref,
  footerLabel,
  children,
}: DashboardListCardProps) {
  return (
    <Card className="shadow-lg border-border/50 h-full flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="font-display text-lg">{title}</CardTitle>
        {count !== undefined ? (
          <Badge variant={count > 0 ? "destructive" : "secondary"}>{loading ? "—" : count}</Badge>
        ) : null}
      </CardHeader>
      <CardContent className="flex-1 flex flex-col gap-3">
        {loading ? (
          <p className="text-muted-foreground text-sm">Loading…</p>
        ) : (
          children
        )}
        {!loading && footerHref && footerLabel ? (
          <Link to={footerHref} className="text-sm text-primary hover:underline mt-auto pt-2">
            {footerLabel}
          </Link>
        ) : null}
        {!loading && !children && emptyMessage ? (
          <p className="text-muted-foreground text-sm">{emptyMessage}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
