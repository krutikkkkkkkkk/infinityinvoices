# MCP server setup

Infinity Invoices has a [Model Context Protocol](https://modelcontextprotocol.io) server at `/mcp`. A user adds its address to an AI assistant (Claude, ChatGPT, Cursor, or any MCP client), signs in with their Infinity Invoices account, approves access, and the assistant can then work in their account: draft invoices and quotations, record payments, chase overdue invoices.

It is **off by default**. Turning it on takes three steps: enable the OAuth server in Neon Auth, set `MCP_ENABLED=true`, and check the sign-in flow.

## How it works

| Piece | Where |
| --- | --- |
| MCP endpoint (Streamable HTTP, stateless) | `app/mcp/route.ts` |
| Tools | `lib/mcp/tools/*.ts`, registered in `lib/mcp/server.ts` |
| Token verification and account lookup | `lib/mcp/auth.ts` |
| OAuth resource metadata (RFC 9728) | `app/.well-known/oauth-protected-resource/[[...path]]/route.ts` |
| Sign-in page (resumes the app's request) | `app/auth/login/page.tsx` |
| Consent page | `app/auth/consent/page.tsx` |
| Business rules shared with the dashboard | `lib/services/*.ts` |

Neon Auth is the OAuth 2.1 authorization server. There are no API keys and no new database tables. An MCP client that calls `/mcp` without a token gets a `401` that points it at the resource metadata, which names the Neon Auth branch as the place to sign the user in. Neon Auth sends the user to our login page, then our consent page, and issues an access token whose audience (`aud`) is the MCP endpoint URL. `/mcp` verifies the token's signature, issuer and audience on every request, loads the account from the token's `sub`, and binds every tool to that user.

## 1. Enable the OAuth server in Neon Auth

Do this on the branch each environment uses (production is `main`). The feature is in beta at Neon; see the [OAuth provider guide](https://neon.com/docs/auth/guides/plugins/oauth-provider).

With the Neon CLI, from `apps/web`:

```bash
neon neon-auth config oauth-server update --enabled \
  --login-page https://app.infinityinvoices.com/auth/login \
  --consent-page https://app.infinityinvoices.com/auth/consent \
  --mcp-resource https://app.infinityinvoices.com/mcp

neon neon-auth config oauth-server get
```

Or in the Neon Console: **Settings → Better Auth → OAuth provider**, with the same three URLs (the MCP URL goes in **Server URL**, not in the resource list).

- `--mcp-resource` must equal `NEXT_PUBLIC_SITE_URL` + `/mcp` exactly. The app derives the expected token audience from `NEXT_PUBLIC_SITE_URL`; if the two differ, every request is rejected with `401`.
- `https://app.infinityinvoices.com` must be a trusted domain of the branch (`neon neon-auth domain list`). It already is if sign-in works there.
- Leave **Client ID Metadata Documents** on (the default): MCP clients identify themselves and no client has to be registered by hand.
- **Dynamic client registration (legacy)** is on in production so clients that don't support metadata documents yet (Cursor, for example) can connect. It lets any app register itself under any name, which is why the consent page says the name is unverified and shows where the user will be sent back to. A self-registered app still can't skip sign-in or consent, and its tokens only work for `/mcp`. Turn it off if you only want to support clients that use metadata documents.

## 2. Turn the server on

Set `MCP_ENABLED=true` for `apps/web` (Vercel → Settings → Environment Variables, then redeploy). Until then `/mcp` and the metadata route answer `404` and the **AI assistants** card on the Settings page is hidden.

## 3. Verify

```bash
# 401, with a WWW-Authenticate header that names the resource metadata URL
curl -i -X POST https://app.infinityinvoices.com/mcp

# The metadata: "resource" is the MCP URL, "authorization_servers" is the Neon Auth URL
curl https://app.infinityinvoices.com/.well-known/oauth-protected-resource/mcp
```

Then run the real flow with the MCP Inspector (`npx @modelcontextprotocol/inspector`, transport **Streamable HTTP**, URL `https://app.infinityinvoices.com/mcp`) or by adding the address as a custom connector in an assistant. Expect: our login page → our consent page → back to the client → `tools/list` shows 21 tools → `get_account` returns the signed-in user's own profile.

Check with a second account that each one sees only its own data.

## Tools

Every tool acts only on the signed-in user's account. Plan limits are the same as in the dashboard.

| Tool | What it does |
| --- | --- |
| `get_account` | Business profile, plan, this month's usage |
| `get_overview` | Outstanding, overdue, ageing and period totals per currency |
| `list_clients`, `get_client` | Find clients; one client with recent documents |
| `create_client`, `update_client` | Add or edit a client (Free: up to 10) |
| `list_products`, `create_product`, `update_product` | The product and service catalogue |
| `list_documents`, `get_document` | Invoices and quotations, with line items, payments and balance |
| `create_document`, `update_document` | Create (as a draft) or edit an invoice or quotation |
| `set_document_status` | Draft, sent, paid, overdue, cancelled |
| `duplicate_document`, `convert_quotation_to_invoice` | New draft from an existing document |
| `record_payment`, `issue_credit_note` | Settle an invoice in full or in part |
| `create_share_link` | Public link to a document (Pro) |
| `send_document_email`, `send_payment_reminder` | Email the client, PDF attached (Pro) |

Deliberately left out: deleting anything, refund notes, recurring schedules, presets, profile and logo changes, billing.

## Adding a tool

1. Put the rule in `lib/services/` if the dashboard needs it too, taking `userId` as its first argument.
2. Register the tool in `lib/mcp/tools/`. Never accept a user id as input: use the `user` the tool was registered with, and put `eq(table.user_id, user.id)` in every query, including the `WHERE` of every update.
3. Throw `UserError` (or return `fail(...)`) for messages meant for the user. Any other error is logged and replaced with a generic message, so database and provider details never reach the client.
4. Set the annotations honestly: `READ`, `CREATE`, `UPDATE` or `SEND` from `lib/mcp/helpers.ts`. Assistants use them to decide when to ask the user first.
5. If the tool grants something new, add it to the list on the consent page.

## Local development

`NEXT_PUBLIC_SITE_URL=http://localhost:3000` makes the expected audience `http://localhost:3000/mcp`, so the Neon Auth branch you develop against needs that as its `--mcp-resource`, with `http://localhost:3000/auth/login` and `/auth/consent` as its pages. A branch has one MCP resource: use a development branch, not `main`, so production keeps pointing at the production URL.
