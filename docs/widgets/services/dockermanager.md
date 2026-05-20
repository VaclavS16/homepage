---
title: Docker Manager
description: Docker Manager Widget Configuration
---

The Docker Manager widget displays a live list of Docker containers and allows you to start, stop, restart, and remove them directly from the Homepage dashboard.

## Prerequisites

- Docker socket must be accessible to Homepage (volume mount or TCP).
- This widget exposes **destructive API routes** (start / stop / restart / remove).
  Homepage has no built-in authentication. Public or shared deployments must sit
  behind a reverse proxy that enforces authentication, or restrict access via
  `HOMEPAGE_ALLOWED_HOSTS`.

## Configuration

```yaml
widget:
  type: dockermanager
  server: my-docker-server  # optional: name from docker.yaml; omit for local socket
  showAll: false            # optional: show stopped containers too (default: false)
```

The `server` key references a named entry in `docker.yaml` (same as the `docker` status widget).
Omit `server` to use the local Docker socket.

## Appearance

Each container is shown as a single row with:

- A **status dot** (green = running, yellow/pulsing = starting, grey = stopped/exited)
- Container **name**
- **Port mappings** (hidden on small screens)
- **Action buttons** (visible on hover): Start, Stop, Restart, and Remove

Removing a container requires an inline confirmation (✓ / ✗) — no browser dialog is used.

## Notes

- Containers are displayed in alphabetical order.
- Health status is parsed from the Docker `Status` string; it may not reflect the
  container health-check result in all edge cases.
- The widget polls every 5 seconds so the status dot updates shortly after an action.
