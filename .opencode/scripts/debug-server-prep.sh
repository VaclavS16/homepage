#!/usr/bin/env bash
set -euo pipefail

target=""
restart="true"
clear_log="false"
port="${OPENCODE_RAILS_PORT:-}"
bind="127.0.0.1"
base_url=""
port_range_start="${OPENCODE_RAILS_PORT_RANGE_START:-3100}"
port_range_end="${OPENCODE_RAILS_PORT_RANGE_END:-3999}"
port_registry_dir="${TMPDIR:-/tmp}/opencode-rails-ports"

rails_pid_file="tmp/pids/server.pid"
opencode_pid_file="tmp/opencode/rails.pid"
stdout_log="tmp/opencode/rails.stdout.log"
port_file="tmp/opencode/rails.port"

notes=()
full_url=""

emit_json() {
  local action="$1"
  local reason="$2"
  local notes_payload=""

  if ((${#notes[@]} > 0)); then
    notes_payload=$(printf "%s\n" "${notes[@]}")
  fi

  NOTES_PAYLOAD="$notes_payload" python3 - "$action" "$base_url" "$full_url" "$port" "$rails_pid_file" "$opencode_pid_file" "$stdout_log" "$reason" <<'PY'
import json
import os
import sys

action, base_url, full_url, port, rails_pid_file, opencode_pid_file, stdout_log, reason = sys.argv[1:9]
notes = [line for line in os.environ.get("NOTES_PAYLOAD", "").splitlines() if line]
try:
    port_value = int(port) if port else None
except ValueError:
    port_value = None

print(
    json.dumps(
        {
            "action": action,
            "reason": reason,
            "base_url": base_url,
            "full_url": full_url,
            "port": port_value,
            "rails_pid_file": rails_pid_file,
            "opencode_pid_file": opencode_pid_file,
            "stdout_log": stdout_log,
            "notes": notes,
        },
        ensure_ascii=False,
    )
)
PY
}

emit_and_exit() {
  emit_json "$1" "$2"
  exit 0
}

is_local_host() {
  local host="$1"
  [[ "$host" == "127.0.0.1" || "$host" == "localhost" ]]
}

is_rails_or_puma_cmd() {
  local cmd="$1"
  [[ "$cmd" == *rails* || "$cmd" == *puma* ]]
}

is_positive_integer() {
  local value="$1"
  [[ "$value" =~ ^[0-9]+$ && "$value" -gt 0 ]]
}

own_rails_pid() {
  if [[ ! -f "$rails_pid_file" ]]; then
    return 1
  fi

  local pid
  pid="$(tr -d '[:space:]' < "$rails_pid_file" || true)"
  if [[ -z "$pid" ]] || ! ps -p "$pid" >/dev/null 2>&1; then
    return 1
  fi

  local cmd
  cmd="$(ps -p "$pid" -o command= || true)"
  if is_rails_or_puma_cmd "$cmd"; then
    printf '%s\n' "$pid"
    return 0
  fi

  return 1
}

port_has_listener() {
  local candidate="$1"
  lsof -ti ":$candidate" >/dev/null 2>&1
}

port_in_use_by_own_server() {
  local candidate="$1"
  local pid
  pid="$(own_rails_pid || true)"
  [[ -n "$pid" ]] || return 1

  lsof -Pan -p "$pid" -iTCP:"$candidate" -sTCP:LISTEN >/dev/null 2>&1
}

reserve_port_for_worktree() {
  local candidate="$1"
  mkdir -p "$port_registry_dir" tmp/opencode
  printf '%s\n' "$PWD" > "$port_registry_dir/$candidate"
  printf '%s\n' "$candidate" > "$port_file"
}

port_reserved_for_other_worktree() {
  local candidate="$1"
  local owner_file="$port_registry_dir/$candidate"
  [[ -f "$owner_file" ]] || return 1

  local owner
  owner="$(<"$owner_file")"
  if [[ ! -d "$owner" ]] && ! port_has_listener "$candidate"; then
    rm -f "$owner_file"
    return 1
  fi

  [[ "$owner" != "$PWD" ]]
}

candidate_port_available() {
  local candidate="$1"

  if port_reserved_for_other_worktree "$candidate"; then
    return 1
  fi

  if port_has_listener "$candidate" && ! port_in_use_by_own_server "$candidate"; then
    return 1
  fi

  return 0
}

ensure_port() {
  mkdir -p tmp/opencode "$port_registry_dir"

  local lock_file="$port_registry_dir/.lock"
  exec 9>"$lock_file"
  flock 9

  if ! is_positive_integer "$port_range_start" || ! is_positive_integer "$port_range_end" || [[ "$port_range_start" -gt "$port_range_end" ]]; then
    notes+=("Invalid Rails port range: ${port_range_start}-${port_range_end}")
    emit_and_exit "failed" "invalid_port_range"
  fi

  if [[ -n "$port" ]]; then
    if ! is_positive_integer "$port"; then
      notes+=("Invalid Rails port: $port")
      emit_and_exit "failed" "invalid_port"
    fi

    if port_reserved_for_other_worktree "$port" || { port_has_listener "$port" && ! port_in_use_by_own_server "$port"; }; then
      notes+=("Port $port is already reserved or used by another worktree/process")
      emit_and_exit "failed" "port_in_use"
    fi

    reserve_port_for_worktree "$port"
    return
  fi

  local saved_port=""
  if [[ -f "$port_file" ]]; then
    saved_port="$(tr -d '[:space:]' < "$port_file" || true)"
  fi

  if [[ -n "$saved_port" ]] && is_positive_integer "$saved_port" && candidate_port_available "$saved_port"; then
    port="$saved_port"
    reserve_port_for_worktree "$port"
    notes+=("Reusing worktree Rails port $port from $port_file")
    return
  fi

  local candidate
  for ((candidate = port_range_start; candidate <= port_range_end; candidate++)); do
    if candidate_port_available "$candidate"; then
      port="$candidate"
      reserve_port_for_worktree "$port"
      notes+=("Allocated worktree Rails port $port")
      return
    fi
  done

  notes+=("No free Rails port found in range ${port_range_start}-${port_range_end}")
  emit_and_exit "failed" "no_free_port"
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --target)
      target="${2:-}"
      shift 2
      ;;
    --restart)
      restart="${2:-}"
      shift 2
      ;;
    --clear-log)
      clear_log="${2:-}"
      shift 2
      ;;
    --port)
      port="${2:-}"
      shift 2
      ;;
    --bind)
      bind="${2:-}"
      shift 2
      ;;
    --base-url)
      base_url="${2:-}"
      shift 2
      ;;
    *)
      notes+=("Unknown argument: $1")
      emit_and_exit "failed" "invalid_arguments"
      ;;
  esac
done

if [[ -z "$target" ]]; then
  notes+=("Missing required --target argument")
  emit_and_exit "failed" "missing_target"
fi

if [[ "$target" == /* ]]; then
  ensure_port
  base_url="http://127.0.0.1:${port}"
  full_url="${base_url%/}${target}"
else
  if [[ ! "$target" =~ ^https?:// ]]; then
    notes+=("Target must be absolute URL or start with '/': $target")
    emit_and_exit "skipped" "invalid_target"
  fi

  parsed="$(python3 - "$target" <<'PY'
import sys
from urllib.parse import urlparse

u = urlparse(sys.argv[1])
print(u.scheme or "")
print(u.hostname or "")
print(u.port or "")
path = u.path or "/"
if u.query:
    path += "?" + u.query
if u.fragment:
    path += "#" + u.fragment
print(path)
PY
)"

  mapfile -t parsed_parts <<<"$parsed"
  scheme="${parsed_parts[0]:-}"
  host="${parsed_parts[1]:-}"
  parsed_port="${parsed_parts[2]:-}"
  parsed_path="${parsed_parts[3]:-/}"

  if [[ "$scheme" != "http" && "$scheme" != "https" ]]; then
    notes+=("Unsupported URL scheme: $scheme")
    emit_and_exit "skipped" "invalid_target"
  fi

  if ! is_local_host "$host"; then
    full_url="$target"
    notes+=("Remote target detected; local server management skipped")
    emit_and_exit "skipped" "target_is_remote_host"
  fi

  if [[ -n "$parsed_port" ]]; then
    port="$parsed_port"
  fi

  ensure_port
  base_url="${scheme}://${host}:${port}"
  full_url="${base_url}${parsed_path}"
fi

if [[ "$clear_log" == "true" ]]; then
  mkdir -p log
  touch log/development.log
  truncate -s 0 log/development.log
  notes+=("log/development.log truncated")
fi

running_pid=""
if [[ -f "$rails_pid_file" ]]; then
  pid_from_file="$(tr -d '[:space:]' < "$rails_pid_file" || true)"
  if [[ -n "$pid_from_file" ]] && ps -p "$pid_from_file" >/dev/null 2>&1; then
    cmd="$(ps -p "$pid_from_file" -o command= || true)"
    if is_rails_or_puma_cmd "$cmd"; then
      running_pid="$pid_from_file"
      notes+=("active Rails/Puma detected via $rails_pid_file (PID $pid_from_file)")
    else
      rm -f "$rails_pid_file"
      notes+=("Removed stale non-Rails PID file: $rails_pid_file")
    fi
  else
    rm -f "$rails_pid_file"
    notes+=("Removed stale PID file: $rails_pid_file")
  fi
fi

stopped_any="false"
if [[ "$restart" == "true" ]]; then
  if [[ -n "$running_pid" ]]; then
    kill -TERM "$running_pid" 2>/dev/null || true
    for _ in $(seq 1 20); do
      if ! ps -p "$running_pid" >/dev/null 2>&1; then
        break
      fi
      sleep 0.2
    done

    if ps -p "$running_pid" >/dev/null 2>&1; then
      kill -KILL "$running_pid" 2>/dev/null || true
      notes+=("Rails/Puma PID $running_pid required SIGKILL")
    else
      notes+=("Rails/Puma PID $running_pid stopped with SIGTERM")
    fi

    rm -f "$rails_pid_file" "$opencode_pid_file"
    stopped_any="true"
  else
    notes+=("No current-worktree Rails/Puma PID found; not terminating processes by port $port")
  fi
fi

server_running_now="false"
if [[ "$restart" != "true" && -f "$rails_pid_file" ]]; then
  pid_now="$(tr -d '[:space:]' < "$rails_pid_file" || true)"
  if [[ -n "$pid_now" ]] && ps -p "$pid_now" >/dev/null 2>&1; then
    cmd_now="$(ps -p "$pid_now" -o command= || true)"
    if is_rails_or_puma_cmd "$cmd_now"; then
      server_running_now="true"
    fi
  fi
fi

need_start="false"
if [[ "$restart" == "true" || "$server_running_now" != "true" ]]; then
  need_start="true"
fi

if [[ "$need_start" == "true" ]]; then
  mkdir -p tmp/opencode tmp/pids
  if [[ -f setup_env.sh ]]; then
    nohup bash -lc 'set -e; . ./setup_env.sh; ENABLE_SQL_LOGGING=1 bundle exec rails s -p "$1" -b "$2"' bash "$port" "$bind" > "$stdout_log" 2>&1 &
    notes+=("setup_env.sh sourced before Rails server start")
  else
    nohup env ENABLE_SQL_LOGGING=1 bundle exec rails s -p "$port" -b "$bind" > "$stdout_log" 2>&1 &
  fi
  echo $! > "$opencode_pid_file"

  server_up="false"
  for _ in $(seq 1 80); do
    code="$(curl -s -o /dev/null -w "%{http_code}" "${base_url}/" || true)"
    if [[ -n "$code" && "$code" != "000" ]]; then
      server_up="true"
      break
    fi
    sleep 0.25
  done

  if [[ "$server_up" != "true" ]]; then
    notes+=("Failed to confirm server availability at ${base_url}/")
    if [[ -f "$stdout_log" ]]; then
      last_lines="$(python3 - "$stdout_log" <<'PY'
import sys
from pathlib import Path

p = Path(sys.argv[1])
if p.exists():
    lines = p.read_text(errors="replace").splitlines()
    for line in lines[-20:]:
        print(line)
PY
)"
      if [[ -n "$last_lines" ]]; then
        notes+=("Last stdout/stderr lines:")
        while IFS= read -r line; do
          notes+=("$line")
        done <<<"$last_lines"
      fi
    fi
    emit_and_exit "failed" "server_start_failed"
  fi
fi

if [[ "$need_start" == "true" ]]; then
  if [[ "$restart" == "true" && "$stopped_any" == "true" ]]; then
    notes+=("Server restarted with ENABLE_SQL_LOGGING=1")
    emit_and_exit "restarted" "ok"
  fi

  notes+=("Server started with ENABLE_SQL_LOGGING=1")
  emit_and_exit "started" "ok"
fi

notes+=("Existing Rails/Puma server kept running")
emit_and_exit "already_running" "ok"
