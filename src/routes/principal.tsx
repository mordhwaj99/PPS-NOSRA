import { createFileRoute } from "@tanstack/react-router";
import { PrincipalView } from "@/components/hajiri/principal-view";

export const Route = createFileRoute("/principal")({
  component: PrincipalView,
});
