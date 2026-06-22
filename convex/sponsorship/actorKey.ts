import type { Id } from "@/convex/_generated/dataModel"

export function actorKeyForUser(userId: Id<"users">): string {
  return `user:${String(userId)}`
}
