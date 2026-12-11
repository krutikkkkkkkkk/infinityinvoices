import { requireUserOrRedirect } from "@/lib/auth/server"
import { getProfile } from "@/lib/dashboard/overview"
import { SettingsForm } from "@/components/dashboard/settings-form"
import { McpConnectCard } from "@/components/dashboard/mcp-connect-card"
import { getMcpResourceUrl, isMcpEnabled } from "@/lib/mcp/auth"
import type { Profile } from "@/lib/types"

export default async function SettingsPage() {
  const user = await requireUserOrRedirect()

  // Fetch profile
  const profile = await getProfile(user.id)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Settings</h1>
        <p className="text-xs text-muted-foreground sm:text-sm">
          Manage your business profile and preferences
        </p>
      </div>


      <SettingsForm profile={profile as Profile | null} accountEmail={user.email} />

      {isMcpEnabled() && (
        // The dashboard banner and the sidebar link to this anchor.
        <div id="ai-assistants" className="scroll-mt-4">
          <McpConnectCard url={getMcpResourceUrl()} />
        </div>
      )}
    </div>
  )
}
