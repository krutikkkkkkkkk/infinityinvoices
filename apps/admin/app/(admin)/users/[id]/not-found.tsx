import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

export default function UserNotFound() {
  return (
    <Card className="items-center gap-3 px-6 py-12 text-center">
      <h1 className="text-lg font-semibold">User not found</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        No account matches this link. It may have been deleted.
      </p>
      <Button asChild size="sm">
        <Link href="/users">Back to users</Link>
      </Button>
    </Card>
  )
}
