import { createFileRoute } from "@tanstack/react-router";
import { HalfYearlyView } from "@/components/hajiri/half-yearly-view";

export const Route = createFileRoute("/half-yearly")({
  component: HalfYearlyView,
});
