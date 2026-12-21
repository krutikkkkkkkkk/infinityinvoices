"use client"

import { Fragment, useOptimistic, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from "@/components/ui/item"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Switch } from "@/components/ui/switch"
import { HugeiconsIcon } from "@hugeicons/react"
import { MoreHorizontalIcon, PencilEdit01Icon, Delete01Icon, ViewIcon, Add01Icon } from "@hugeicons/core-free-icons"
import { Client } from "@/lib/types"
import { setClientAutoReminder } from "@/app/dashboard/clients/actions"
import { EditClientDialog, DeleteClientDialog } from "@/components/dashboard/client-dialogs"
import { ClientAvatar } from "@/components/dashboard/client-avatar"
import { useSubscription } from "@/hooks/use-subscription"

interface ClientsTableProps {
  clients: Client[]
}

export function ClientsTable({ clients }: ClientsTableProps) {
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  const [deletingClient, setDeletingClient] = useState<Client | null>(null)
  const [isPending, startTransition] = useTransition()
  const router = useRouter()
  const { isPro } = useSubscription()

  // The switch flips straight away; it falls back to the saved value if the update fails
  const [optimisticReminders, setOptimisticReminder] = useOptimistic(
    {} as Record<string, boolean>,
    (state, change: { id: string; on: boolean }) => ({ ...state, [change.id]: change.on }),
  )

  const toggleReminder = (client: Client, checked: boolean) => {
    startTransition(async () => {
      setOptimisticReminder({ id: client.id, on: checked })
      try {
        const { error } = await setClientAutoReminder(client.id, checked)
        if (error) {
          toast.error("Couldn't update reminders", { description: error })
          return
        }
        toast.success(`Auto reminders ${checked ? "on" : "off"} for ${client.name}`)
        router.refresh()
      } catch {
        toast.error("Couldn't update reminders", { description: "Check your connection and try again." })
      }
    })
  }

  const reminderSwitch = (client: Client) => (
    <Switch
      checked={optimisticReminders[client.id] ?? client.auto_reminder}
      onCheckedChange={(checked) => toggleReminder(client, checked)}
      // Pro-only; a downgraded user can still switch an existing one off
      disabled={isPending || (!isPro && !client.auto_reminder)}
      aria-label={`Auto reminders for ${client.name}`}
    />
  )

  const actionsMenu = (client: Client) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${client.name}`}>
          <HugeiconsIcon icon={MoreHorizontalIcon} size={16} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/clients/${client.id}`}>
            <HugeiconsIcon icon={ViewIcon} size={16} />
            View client
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href={`/dashboard/documents/new?type=invoice&client=${client.id}`}>
            <HugeiconsIcon icon={Add01Icon} size={16} />
            New invoice
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setEditingClient(client)}>
          <HugeiconsIcon icon={PencilEdit01Icon} size={16} />
          Edit
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => setDeletingClient(client)}>
          <HugeiconsIcon icon={Delete01Icon} size={16} />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  return (
    // Size container: the stacked list or the table is picked by the room this block has.
    <div className="@container">
      <ItemGroup className="@2xl:hidden">
        {clients.map((client, i) => (
          <Fragment key={client.id}>
            {i > 0 && <ItemSeparator />}
            <Item size="sm" role="listitem" className="flex-nowrap items-start gap-3 px-0">
              <ItemMedia>
                <ClientAvatar name={client.name} className="size-9 text-xs" />
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="w-full">
                  <Link href={`/dashboard/clients/${client.id}`} className="truncate underline-offset-4 hover:underline">
                    {client.name}
                  </Link>
                </ItemTitle>
                {client.company_name && client.company_name !== client.name && (
                  <p className="truncate text-xs text-muted-foreground">{client.company_name}</p>
                )}
                {(client.email || client.phone) && (
                  <p className="truncate text-xs text-muted-foreground">{client.email || client.phone}</p>
                )}
                <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                  {reminderSwitch(client)}
                  <span aria-hidden>Auto reminders</span>
                </div>
              </ItemContent>
              <ItemActions>{actionsMenu(client)}</ItemActions>
            </Item>
          </Fragment>
        ))}
      </ItemGroup>

      <div className="hidden @2xl:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead className="hidden @5xl:table-cell">GSTIN</TableHead>
              <TableHead className="hidden @5xl:table-cell">PAN</TableHead>
              <TableHead>Auto reminders</TableHead>
              <TableHead className="w-[50px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {clients.map((client) => (
              <TableRow key={client.id} className="group">
                <TableCell>
                  <Link href={`/dashboard/clients/${client.id}`} className="flex items-center gap-3 rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
                    <ClientAvatar name={client.name} className="size-9 text-xs" />
                    <div className="min-w-0">
                      <div className="font-medium group-hover:underline underline-offset-4">{client.name}</div>
                      {client.company_name && client.company_name !== client.name && (
                        <div className="truncate text-sm text-muted-foreground">{client.company_name}</div>
                      )}
                      {client.contact_person && (
                        <div className="text-xs text-muted-foreground">Contact: {client.contact_person}</div>
                      )}
                    </div>
                  </Link>
                </TableCell>
                <TableCell>
                  <div className="space-y-1">
                    {client.email && <div className="text-sm">{client.email}</div>}
                    {client.phone && <div className="text-sm text-muted-foreground">{client.phone}</div>}
                    {!client.email && !client.phone && <span className="text-muted-foreground">—</span>}
                  </div>
                </TableCell>
                <TableCell className="hidden font-mono text-sm @5xl:table-cell">{client.gst_id || "—"}</TableCell>
                <TableCell className="hidden font-mono text-sm @5xl:table-cell">{client.pan_number || "—"}</TableCell>
                <TableCell>{reminderSwitch(client)}</TableCell>
                <TableCell>{actionsMenu(client)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <EditClientDialog
        client={editingClient}
        open={!!editingClient}
        onOpenChange={(open) => !open && setEditingClient(null)}
      />
      <DeleteClientDialog
        client={deletingClient}
        open={!!deletingClient}
        onOpenChange={(open) => !open && setDeletingClient(null)}
      />
    </div>
  )
}
