import { useMutation, useQuery } from "convex/react"
import { useState, type SubmitEvent } from "react"
import { toast } from "sonner"
import { api } from "../../convex/_generated/api"
import { Button } from "@si/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@si/ui/card"
import { Input } from "@si/ui/input"

export function AdministratorsPanel() {
  const administrators = useQuery(api.admins.list)
  const add = useMutation(api.admins.add)
  const setActive = useMutation(api.admins.setActive)
  const [wcaId, setWcaId] = useState("")
  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    try {
      await add({ wcaUserId: Number(wcaId) })
      setWcaId("")
      toast.success("Administrator added.")
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not add administrator."
      )
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Administrators</CardTitle>
        <CardDescription>
          WCA numeric user IDs allowed to manage sponsorship. The final active
          administrator is protected.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="flex gap-2" onSubmit={(event) => void submit(event)}>
          <Input
            type="number"
            aria-label="WCA user ID"
            placeholder="WCA numeric user ID"
            value={wcaId}
            onChange={(event) => {
              setWcaId(event.target.value)
            }}
            required
          />
          <Button>Add</Button>
        </form>
        {!administrators ? (
          "Loading…"
        ) : (
          <ul className="divide-y">
            {administrators.map((admin) => (
              <li
                key={admin.id}
                className="flex items-center justify-between py-3"
              >
                <div>
                  <p className="font-medium">
                    {admin.name ?? `WCA user ${String(admin.wcaUserId)}`}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    ID {admin.wcaUserId}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void setActive({
                      administratorId: admin.id,
                      active: !admin.active,
                    })
                  }
                >
                  {admin.active ? "Disable" : "Enable"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
