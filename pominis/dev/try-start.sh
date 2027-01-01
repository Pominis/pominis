#!/bin/bash
# pominis/dev/try-start.sh   tries pominis/start.sh in the sandbox (sandbox.sh): the real Claude Code program with an invented person's home folder and sign-in,
# against stand-ins of Anthropic, of a model on this computer (where Ollama listens) and of ComfyUI. No network, no sign-in of anybody.
# A whole story, written by the stand-in assistant: POMINIS_START=1 pominis/dev/walk.sh en steps
cd "$(dirname "$0")/../.."; B="$PWD/.dev/box"; PORT="${POMINIS_PORT:-4830}"; mkdir -p "$B/home/.claude" "$B/home/Documents" "$B/programs" "$B/tmp"
ln -sf "$(ls -d "$(cd node_modules/.pnpm && pwd -P)"/@anthropic-ai+claude-agent-sdk-darwin-*/node_modules/@anthropic-ai/claude-agent-sdk-darwin-*/claude | head -1)" "$B/programs/claude"
echo "export PATH=\"$B/programs:\$PATH\"" > "$B/home/.zprofile"; echo "a paper of the person" > "$B/home/Documents/paper.txt"
echo '{"claudeAiOauth":{"accessToken":"invented-token","refreshToken":"invented-refresh","expiresAt":4102444800000,"scopes":["user:inference","user:profile"],"subscriptionType":"max"}}' > "$B/home/.claude/.credentials.json"
echo "{\"env\":{\"ANTHROPIC_BASE_URL\":\"http://127.0.0.1:$((PORT + 9))\"}}" > "$B/home/.claude/settings.json"
POMINIS_TRY=1 POMINIS_PORT="$PORT" POMINIS_ENV="CLAUDE_CODE_TMPDIR=$B/tmp" pominis/start.sh > "$B/tmp/start.log" 2>&1 < /dev/null & STARTED=$!
pominis/dev/sandbox.sh run node pominis/dev/try-start.mjs "$PORT" "$B" "$1" < /dev/null 2>&1 | cat; CODE="${PIPESTATUS[0]}"
kill "$STARTED" 2>/dev/null; wait "$STARTED" 2>/dev/null; rm -rf "$B/home/.claude" "$B/home/Documents" "$B/home/.zprofile"; exit "$CODE"
