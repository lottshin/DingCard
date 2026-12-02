// What 「接入 AI」 hands out: how each MCP client starts the dingcard-mcp
// package from npm. The README and docs/mcp.md「客户端接入」 carry the same
// mcpServers block.

/** The MCP server's npm package (mcp/package.json). */
export const MCP_PACKAGE = 'dingcard-mcp'

/** The MCP guide: every tool, environment variable and client. */
export const MCP_GUIDE_URL = 'https://github.com/lottshin/DingCard/blob/master/docs/mcp.md'
export const MCP_GUIDE_URL_EN = 'https://github.com/lottshin/DingCard/blob/master/docs/mcp.en.md'

export type AiClientId = 'claude-code' | 'codex' | 'grok-build' | 'claude-desktop' | 'trae' | 'cherry-studio'

export interface AiClient {
  id: AiClientId
  /** The product's own name, the same in every language. */
  name: string
  /** A command run once in a terminal, or a block for the client's MCP config file. */
  kind: 'command' | 'config'
  snippet: string
}

/** The mcpServers block Grok Build, Claude Desktop, Trae, Cherry Studio and most other clients read. */
export const MCP_SERVERS_JSON = `{
  "mcpServers": {
    "dingcard": {
      "command": "npx",
      "args": ["-y", "${MCP_PACKAGE}"]
    }
  }
}`

export const AI_CLIENTS: readonly AiClient[] = [
  { id: 'claude-code', name: 'Claude Code', kind: 'command', snippet: `claude mcp add dingcard -- npx -y ${MCP_PACKAGE}` },
  { id: 'codex', name: 'Codex', kind: 'command', snippet: `codex mcp add dingcard -- npx -y ${MCP_PACKAGE}` },
  { id: 'grok-build', name: 'Grok Build', kind: 'config', snippet: MCP_SERVERS_JSON },
  { id: 'claude-desktop', name: 'Claude Desktop', kind: 'config', snippet: MCP_SERVERS_JSON },
  { id: 'trae', name: 'Trae', kind: 'config', snippet: MCP_SERVERS_JSON },
  { id: 'cherry-studio', name: 'Cherry Studio', kind: 'config', snippet: MCP_SERVERS_JSON },
]

export function isAiClientId(value: unknown): value is AiClientId {
  return AI_CLIENTS.some((client) => client.id === value)
}

/** Migrate legacy stored client ids (Cursor was renamed to Grok Build). */
export function normalizeAiClientId(value: unknown): AiClientId | null {
  if (value === 'cursor') return 'grok-build'
  return isAiClientId(value) ? value : null
}
