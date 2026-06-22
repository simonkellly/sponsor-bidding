import { createFileRoute } from "@tanstack/react-router"
import { SponsorshipAdminPage } from "@/features/sponsorship/admin-page"

export const Route = createFileRoute("/plugins/sponsorship")({
  component: SponsorshipAdminPage,
})
