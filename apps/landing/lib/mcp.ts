import { APP_URL } from "./config"

/**
 * Whether this site presents the MCP server in apps/web as available. On by default: the home page
 * and the setup guide at /mcp show the server address and the setup steps.
 *
 * The address only answers once apps/web runs with MCP_ENABLED=true. To hide it until then (or
 * during an outage), set NEXT_PUBLIC_MCP_LIVE=false: the home page then says "Coming soon" and
 * leaves out the address, the steps, the FAQ entry and the structured-data feature, and the guide
 * stays out of search and the sitemap.
 */
export const MCP_LIVE = process.env.NEXT_PUBLIC_MCP_LIVE !== "false"

// The address people paste into their AI app. Must match the MCP route in apps/web.
export const MCP_URL = `${APP_URL}/mcp`

// The setup guide on this site (app/mcp/page.tsx).
export const MCP_GUIDE_PATH = "/mcp"

// Plain text: also published as FAQ structured data once the server is live.
export const MCP_FAQ = {
  q: "Can I create invoices from Claude or ChatGPT?",
  a: `Yes. Infinity Invoices has an MCP server at ${MCP_URL}. Add that address to Claude, ChatGPT or another AI assistant that supports MCP, sign in with your Infinity Invoices account and approve access. You can then create invoices and quotations, record payments and chase overdue invoices in plain language. It works on every plan, including Free, with the same limits as the dashboard, and it cannot delete anything.`,
}

export type McpClient = {
  id: string
  name: string
  /** Who can add a custom MCP server in this app. This is the app's rule, not ours. */
  availability: string
  /** `title` is the whole instruction in one line; `detail` adds what helps on the full guide. */
  steps: { title: string; detail?: string }[]
  /** A command to copy, for apps set up from a terminal. */
  command?: { label: string; value: string; after: string }
}

// Menu names are copied from each vendor's own help pages (checked 11 December 2026). They change:
// re-check them against the live apps whenever this list is edited.
//   Claude:  https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp
//   ChatGPT: https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt
export const MCP_CLIENTS: McpClient[] = [
  {
    id: "claude",
    name: "Claude",
    availability: "Free (one custom connector), Pro, Max, Team and Enterprise plans.",
    steps: [
      {
        title: "In Claude, open Customize, then Connectors.",
        detail: "On the web or in the desktop app. The direct link is claude.ai/customize/connectors.",
      },
      {
        title: "Select Add, then Add custom connector.",
        detail:
          "On Team and Enterprise plans an owner does this once, in Organization settings under Connectors. Everyone else then finds Infinity Invoices in their connectors and selects Connect.",
      },
      {
        title: "Paste the server address and select Continue.",
        detail: "Claude fills in the name and detects OAuth as the sign-in method. Leave both as they are and select Add.",
      },
      {
        title: "Select Connect, sign in to Infinity Invoices and approve access.",
        detail: "The approval screen lists what the assistant will and won't be able to do in your account.",
      },
      {
        title: "In a chat, select +, open Connectors and switch Infinity Invoices on.",
        detail: "Then ask in plain language. Claude asks before it runs a tool unless you choose Always allow.",
      },
    ],
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    availability: "Business, Enterprise and Edu plans, on the web.",
    steps: [
      {
        title: "Open chatgpt.com/plugins in a browser.",
        detail: "Custom MCP servers are added on the web, not in the mobile apps.",
      },
      {
        title: "Select the plus button, then Add custom MCP server.",
        detail: "In a workspace, an admin or owner adds it. Members then connect it from Plugins.",
      },
      {
        title: "Enter a name, paste the server address as the Server URL and choose OAuth.",
        detail: "Any name works, such as Infinity Invoices. There is no client ID or secret to enter.",
      },
      {
        title: "Tick I understand and want to continue, then select Create as a plugin.",
        detail: "ChatGPT shows that warning for every server OpenAI has not reviewed itself.",
      },
      {
        title: "Sign in to Infinity Invoices, approve access and install the plugin.",
        detail: "The approval screen lists what the assistant will and won't be able to do in your account.",
      },
      {
        title: "In a chat, type @ and pick Infinity Invoices.",
        detail: "Then ask in plain language. ChatGPT asks you to confirm before it creates or changes anything.",
      },
    ],
  },
  {
    id: "other",
    name: "Other apps",
    availability: "Any AI app that supports remote MCP servers with OAuth sign-in, such as Claude Code.",
    steps: [
      {
        title: "Add a remote MCP server in your app and paste the server address.",
        detail: "Look for Connectors, Integrations or MCP servers in its settings. The app has to support remote servers over Streamable HTTP.",
      },
      {
        title: "Choose OAuth if it asks how to sign in.",
        detail: "There is no API key, client ID or secret to copy.",
      },
      {
        title: "Sign in to Infinity Invoices and approve access.",
        detail: "The approval screen lists what the assistant will and won't be able to do in your account.",
      },
    ],
    command: {
      label: "Claude Code",
      value: `claude mcp add --transport http infinity-invoices ${MCP_URL}`,
      after: "Then run /mcp inside Claude Code and choose infinity-invoices to sign in.",
    },
  },
]

/** What a connected assistant can do in the account. Must match the tools in apps/web/lib/mcp/tools. */
export const MCP_CAN = [
  "See your business profile, clients, products, invoices and quotations",
  "Create and edit invoices, quotations, clients and products",
  "Convert a quotation to an invoice, or duplicate a document",
  "Record payments and issue credit notes",
  "Report what is outstanding and overdue in each currency",
  "Email an invoice or a payment reminder to your client (Pro and Lifetime)",
]

export const MCP_CANNOT = [
  "Delete documents, clients or products",
  "Change your plan, billing or sign-in details",
  "See anyone else's account",
  "Go past your plan's limits",
]

// Plain text: also published as FAQ structured data on the setup guide.
export const MCP_GUIDE_FAQS = [
  {
    q: "What is MCP?",
    a: "The Model Context Protocol is a standard way for an AI assistant to use another product on your behalf. Infinity Invoices runs an MCP server, so an assistant you connect can read and write your invoices instead of you copying details back and forth.",
  },
  {
    q: "Which plan do I need?",
    a: "On our side, none in particular: it works on every plan, including Free, with the same limits as the dashboard (5 invoices and 5 quotations a month on Free). Emailing clients needs Pro or Lifetime. Your AI app has its own rules: Claude lets Free accounts add one custom connector, and ChatGPT offers custom MCP servers on Business, Enterprise and Edu plans.",
  },
  {
    q: "Do I need an API key?",
    a: "No. You sign in with your Infinity Invoices account in the browser and approve access. There is nothing to copy, store or rotate.",
  },
  {
    q: "What can the assistant do in my account?",
    a: "It acts as you. It can see your clients, products, invoices and quotations, create and edit them, record payments, issue credit notes and, on Pro and Lifetime, email your clients. It cannot delete anything, change your plan or billing, or see another account.",
  },
  {
    q: "Will it email my clients without asking?",
    a: "New documents are saved as drafts and nothing is sent when one is created. Emailing a client is a separate request, and Claude and ChatGPT both ask you to approve an action before it runs unless you have told them to always allow it. Read what it is about to send before you approve.",
  },
  {
    q: "How do I disconnect an assistant?",
    a: "Remove Infinity Invoices from the connectors or plugins in your AI app. In Claude, open Customize, then Connectors, select Infinity Invoices, open the three-dot menu and choose Remove.",
  },
  {
    q: "It won't connect. What should I check?",
    a: "Check the address matches the one on this page exactly, including /mcp at the end, and that OAuth is chosen as the sign-in method. If the sign-in page says the link has expired, go back to your AI app and start the connection again: each sign-in request only lasts a few minutes.",
  },
]
