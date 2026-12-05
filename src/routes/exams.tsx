import { createFileRoute } from "@tanstack/react-router";
import { ExamsView } from "@/components/hajiri/exams-view";

export const Route = createFileRoute("/exams")({
  component: ExamsView,
});
