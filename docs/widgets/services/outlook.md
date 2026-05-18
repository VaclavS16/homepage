---
title: Outlook
description: Outlook Widget Configuration
---

The Outlook widget shows unread Microsoft 365 Outlook email from a configured mailbox.

This widget uses Microsoft Graph with app-only client credentials. The browser only calls Homepage's proxy; the Graph access token and client secret stay server-side.

## Microsoft Graph setup

Create an app registration in Microsoft Entra ID and grant Microsoft Graph **Application** permission `Mail.Read`. Admin consent is required.

Because `Mail.Read` application permission can read mail across the tenant, consider restricting the app to the intended mailbox with an Exchange Application Access Policy.

## Configuration

```yaml
widget:
  type: outlook
  tenantId: "{{HOMEPAGE_VAR_OUTLOOK_TENANT_ID}}"
  clientId: "{{HOMEPAGE_VAR_OUTLOOK_CLIENT_ID}}"
  clientSecret: "{{HOMEPAGE_VAR_OUTLOOK_CLIENT_SECRET}}"
  mailbox: user@company.com
  limit: 10 # optional, defaults to 10 and is capped at 10
```

`mailbox` is required because app-only Graph tokens do not have a current `/me` user. The widget reads unread messages from the mailbox Inbox, sorted by newest first.

The widget displays sender, subject, received time, and the Outlook web link when Graph provides one. It does not fetch message bodies or previews.
