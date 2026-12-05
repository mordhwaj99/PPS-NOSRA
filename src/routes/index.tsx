import { createFileRoute } from "@tanstack/react-router";
import { RegisterView } from "@/components/hajiri/register-view";

export const Route = createFileRoute("/")({
  component: RegisterView,
});
