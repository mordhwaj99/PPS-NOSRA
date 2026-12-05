import { createFileRoute } from "@tanstack/react-router";
import { StudentsView } from "@/components/hajiri/students-view";

export const Route = createFileRoute("/students")({
  component: StudentsView,
});
