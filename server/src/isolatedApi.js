// Compose uses this entry point so an older image cannot silently start its
// in-process renderer when paired with the new deployment configuration.
import path from 'node:path'
import { DEFAULT_RENDER_SOCKET } from './renderProtocol.js'

if (!path.isAbsolute(process.env.DINGCARD_RENDER_SOCKET || DEFAULT_RENDER_SOCKET)) {
  throw new Error('DINGCARD_RENDER_SOCKET must be an absolute Unix socket path')
}
await import('./index.js')
