"use client"

import { useEffect } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { authClient } from "@/lib/auth/client"
import { useSubscription } from "@/hooks/use-subscription"
import type { AuthUser } from "@/lib/auth/server"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  InvoiceIcon,
  Logout03Icon,
  Settings01Icon,
  UserIcon,
  Home01Icon,
  Invoice01Icon,
  FileValidationIcon,
  UserMultipleIcon,
  PackageIcon,
  ChartLineData01Icon,
  CreditCardIcon,
  DiscountIcon,
  MoneySend01Icon,
  ExchangeIcon,
  Activity01Icon,
  Bug01Icon,
  AiChat02Icon,
} from "@hugeicons/core-free-icons"
import { ChevronUp } from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import { CURRENCIES } from "@/lib/types"
import { MCP_SETTINGS_HREF } from "@/lib/mcp/dashboard-links"

const mainNavItems = [
  { href: "/dashboard", label: "Dashboard", icon: Home01Icon },
  { href: "/dashboard/invoices", label: "Invoices", icon: Invoice01Icon },
  { href: "/dashboard/presets", label: "Invoice Presets", icon: InvoiceIcon },
  { href: "/dashboard/credit-notes", label: "Credit Notes", icon: DiscountIcon },
  { href: "/dashboard/refund-notes", label: "Refund Notes", icon: MoneySend01Icon },
  { href: "/dashboard/quotations", label: "Quotations", icon: FileValidationIcon },
  { href: "/dashboard/clients", label: "Clients", icon: UserMultipleIcon },
  { href: "/dashboard/products", label: "Products", icon: PackageIcon },
]

const toolsNavItems = [
  { href: "/dashboard/tools/currency-converter", label: "Currency Converter", icon: ExchangeIcon },
  { href: "/dashboard/plan", label: "Plan & usage", icon: Activity01Icon },
  { href: "/dashboard/bug-report", label: "Report Bug", icon: Bug01Icon },
]

// Shown in Tools only while the MCP server is on (see lib/mcp/auth.ts). It opens the connect card on
// the Settings page, so "Settings" is the item that highlights there.
const mcpNavItem = { href: MCP_SETTINGS_HREF, label: "AI assistants", icon: AiChat02Icon }

const accountNavItems = [
  { href: "/dashboard/settings", label: "Settings", icon: Settings01Icon },
]

export function AppSidebar({ user, profile, mcpEnabled = false }: { user: AuthUser; profile?: any; mcpEnabled?: boolean }) {
  const pathname = usePathname()
  const router = useRouter()
  const { isPro, isLifetime } = useSubscription()
  const { setOpenMobile } = useSidebar()

  // On phones the sidebar is a sheet over the page; close it once a link has navigated.
  useEffect(() => {
    setOpenMobile(false)
  }, [pathname, setOpenMobile])

  // Get currency symbol and code for sidebar display
  const defaultCurrency = profile?.default_currency || "INR"
  const currencyData = CURRENCIES.find((c) => c.value === defaultCurrency)
  const currencySymbol = currencyData?.symbol || "₹"

  const isActive = (href: string) => {
    if (href === "/dashboard") return pathname === "/dashboard"
    return pathname.startsWith(href)
  }

  const handleSignOut = async () => {
    await authClient.signOut()
    router.push("/auth/login")
    router.refresh()
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="Infinity Invoices">
              <Link href="/dashboard">
                <img src="/brand-logo.svg" alt="Infinity Invoices" className="size-8 shrink-0 rounded-lg" />
                <div className="flex flex-col gap-0.5 leading-none">
                  <span className="font-semibold">Infinity Invoices</span>
                  <span className="text-xs text-muted-foreground flex items-center gap-1">
                    <span>{currencySymbol}</span>
                    <span>{defaultCurrency}</span>
                  </span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainNavItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive(item.href)}
                    tooltip={item.label}
                  >
                    <Link href={item.href}>
                      <HugeiconsIcon icon={item.icon} size={18} />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Tools</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {(mcpEnabled ? [...toolsNavItems, mcpNavItem] : toolsNavItems).map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive(item.href)}
                    tooltip={item.label}
                  >
                    <Link href={item.href}>
                      <HugeiconsIcon icon={item.icon} size={18} />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Account</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {accountNavItems.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    isActive={isActive(item.href)}
                    tooltip={item.label}
                  >
                    <Link href={item.href}>
                      <HugeiconsIcon icon={item.icon} size={18} />
                      <span>{item.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {!isPro && (
          <SidebarGroup className="mt-auto">
            <SidebarGroupContent>
              <div className="rounded-2xl bg-spotlight p-4 text-spotlight-foreground group-data-[collapsible=icon]:hidden">
                <p className="mb-1 text-sm font-medium">Upgrade to Pro</p>
                <p className="mb-3 text-xs text-spotlight-foreground/60">
                  Unlimited invoices & emails
                </p>
                <Link
                  href="/dashboard/plan"
                  className="inline-flex h-8 items-center justify-center rounded-full bg-spotlight-foreground px-4 text-xs font-medium text-spotlight transition-[opacity,transform] hover:opacity-90 active:scale-[0.97]"
                >
                  Upgrade
                </Link>
              </div>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuButton size="lg" tooltip={user.email || "Account"}>
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
                    <HugeiconsIcon icon={UserIcon} size={16} />
                  </div>
                  <div className="flex flex-col gap-0.5 leading-none">
                    <span className="text-sm font-medium truncate">
                      {user.email?.split("@")[0]}
                    </span>
                    <span className="text-xs text-muted-foreground truncate">
                      {user.email}
                    </span>
                  </div>
                  <ChevronUp className="ml-auto size-4" />
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className="w-56"
                side="top"
                align="start"
                sideOffset={8}
              >
                <div className="px-2 py-1.5">
                  <p className="text-sm font-medium">{user.email?.split("@")[0]}</p>
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "mt-1.5 text-[10px]",
                      isPro && "bg-chart-1/10 text-chart-1 border-chart-1/20"
                    )}
                  >
                    {isPro ? "Pro" : "Free"}
                  </Badge>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/plan">Plan & billing</Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/dashboard/settings" className="flex items-center gap-2">
                    <HugeiconsIcon icon={Settings01Icon} size={16} />
                    Settings
                  </Link>
                </DropdownMenuItem>
                {!isPro && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/dashboard/plan" className="text-primary">
                        Upgrade to Pro
                      </Link>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleSignOut} className="text-destructive gap-2">
                  <HugeiconsIcon icon={Logout03Icon} size={16} />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
