#!/usr/bin/env bash
set -euo pipefail

entry_url=""
base_url=""

usage() {
  cat <<'EOF'
Usage: .opencode/scripts/browser-auth-prep.sh --entry-url <url-or-path> [--base-url <base-url>]

Creates JSON browser_auth payload for local Easy8 browser validation.

Examples:
  .opencode/scripts/browser-auth-prep.sh --entry-url "<full_url_from_debug_server_prep>"
  .opencode/scripts/browser-auth-prep.sh --entry-url "/path" --base-url "<base_url_from_debug_server_prep>"
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --entry-url)
      entry_url="${2:-}"
      shift 2
      ;;
    --base-url)
      base_url="${2:-}"
      shift 2
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      printf 'Unknown argument: %s\n' "$1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ -z "$entry_url" ]]; then
  printf 'Missing required --entry-url argument\n' >&2
  usage >&2
  exit 2
fi

target_json="$(python3 - "$entry_url" "$base_url" <<'PY'
import json
import sys
from urllib.parse import urlparse

entry_url, base_url = sys.argv[1:3]

def fail(reason):
    print(json.dumps({"ok": False, "reason": reason}))
    sys.exit(0)

if entry_url.startswith("/"):
    if not base_url:
        fail("base_url_required_for_relative_entry_url")
    parsed_base = urlparse(base_url)
    if parsed_base.scheme not in ("http", "https") or not parsed_base.netloc:
        fail("invalid_base_url")
    normalized_base = f"{parsed_base.scheme}://{parsed_base.netloc}"
    target_path = entry_url
    full_url = f"{normalized_base}{target_path}"
else:
    parsed_entry = urlparse(entry_url)
    if parsed_entry.scheme not in ("http", "https") or not parsed_entry.netloc:
        fail("invalid_entry_url")
    normalized_base = f"{parsed_entry.scheme}://{parsed_entry.netloc}"
    target_path = parsed_entry.path or "/"
    if parsed_entry.query:
        target_path = f"{target_path}?{parsed_entry.query}"
    full_url = entry_url

print(json.dumps({
    "ok": True,
    "base_url": normalized_base,
    "target_path": target_path,
    "entry_url": full_url,
}))
PY
)"

if [[ "$(python3 -c 'import json,sys; print(json.loads(sys.argv[1])["ok"])' "$target_json")" != "True" ]]; then
  python3 - "$target_json" <<'PY'
import json
import sys

target = json.loads(sys.argv[1])
print(json.dumps({
    "method": "manual",
    "admin_autologin_url": None,
    "non_admin_autologin_url": None,
    "notes": [f"Cannot build autologin URL: {target['reason']}"],
}, ensure_ascii=False))
PY
  exit 1
fi

auth_json_file="$(mktemp)"
mkdir -p tmp/opencode
runner_file="$(mktemp --suffix=.rb tmp/opencode/browser-auth-runner.XXXXXX)"
cleanup() {
  rm -f "$auth_json_file" "$runner_file"
}
trap cleanup EXIT

cat > "$runner_file" <<'RUBY'
require "json"

def serialize_browser_auth_user(user)
  return nil unless user

  {
    id: user.id,
    login: user.login,
    admin: user.admin?,
    api_key: user.api_key,
  }
end

scope = User.active.where(type: [nil, "User"], twofa_scheme: [nil, ""])
scope = scope.non_system_flag if scope.respond_to?(:non_system_flag)

payload = {
  admin: serialize_browser_auth_user(scope.where(admin: true).order(:id).first),
  non_admin: serialize_browser_auth_user(scope.where(admin: false).order(:id).first),
}

File.write(ENV.fetch("AUTH_JSON_FILE"), JSON.generate(payload))
RUBY

run_rails_runner() {
  if [[ -f setup_env.sh ]]; then
    . ./setup_env.sh
  fi

  AUTH_JSON_FILE="$auth_json_file" bundle exec rails runner "$runner_file"
}

if ! run_rails_runner >/dev/null; then
  python3 - <<'PY'
import json

print(json.dumps({
    "method": "manual",
    "admin_autologin_url": None,
    "non_admin_autologin_url": None,
    "notes": ["Rails runner failed while preparing browser auth users"],
}, ensure_ascii=False))
PY
  exit 1
fi

python3 - "$target_json" "$auth_json_file" <<'PY'
import json
import sys
from pathlib import Path
from urllib.parse import quote

target = json.loads(sys.argv[1])
users = json.loads(Path(sys.argv[2]).read_text())
base_url = target["base_url"].rstrip("/")
target_path = target["target_path"]

notes = []

def user_summary(user):
    if not user:
        return None
    return {"id": user["id"], "login": user["login"], "admin": user["admin"]}

def autologin_url(user):
    if not user:
        return None
    return f"{base_url}/autologin?key={quote(user['api_key'])}&back_url={quote(target_path, safe='')}"

admin_url = autologin_url(users.get("admin"))
non_admin_url = autologin_url(users.get("non_admin"))

if not admin_url:
    notes.append("No active admin user without 2FA found")
if not non_admin_url:
    notes.append("No active non-admin user without 2FA found")

print(json.dumps({
    "method": "autologin" if admin_url or non_admin_url else "manual",
    "entry_url": target["entry_url"],
    "admin_autologin_url": admin_url,
    "non_admin_autologin_url": non_admin_url,
    "users": {
        "admin": user_summary(users.get("admin")),
        "non_admin": user_summary(users.get("non_admin")),
    },
    "notes": notes,
}, ensure_ascii=False))
PY
