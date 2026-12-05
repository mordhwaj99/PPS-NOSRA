import { createFileRoute } from "@tanstack/react-router";
import { AlertsView } from "@/components/hajiri/alerts-view";

type AlertSearch = {
  date?: string;
};

export const Route = createFileRoute("/alerts")({
  validateSearch: (search: Record<string, unknown>): AlertSearch => {
    const date = search.date;
    return typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? { date } : {};
  },
  component: AlertsPage,
});

function AlertsPage() {
  const { date } = Route.useSearch();
  return <AlertsView initialDate={date} />;
}
