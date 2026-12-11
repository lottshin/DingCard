// Check the Docker daemon's effective settings for the two smoke containers.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const [appId, rendererId] = process.argv.slice(2)
assert.ok(appId && rendererId, 'both Compose services must be running')
const [app, renderer] = JSON.parse(execFileSync('docker', ['inspect', appId, rendererId], { encoding: 'utf8' }))
const host = renderer.HostConfig
assert.equal(app.Image, renderer.Image, 'services must use the same image build')
assert.equal(renderer.Config.User, '0:1000')
assert.equal(host.NetworkMode, 'none')
assert.equal(host.Privileged, false)
assert.equal(host.ReadonlyRootfs, true)
assert.ok(host.SecurityOpt.some(option => /^no-new-privileges(?:[:=]true)?$/.test(option)))
assert.deepEqual(host.CapDrop.map(cap => cap.replace(/^CAP_/, '')), ['ALL'])
assert.deepEqual(host.CapAdd.map(cap => cap.replace(/^CAP_/, '')).sort(), ['KILL', 'SETGID', 'SETUID'])
assert.equal(host.PidsLimit, 256)
assert.equal(host.Memory, 2 * 1024 ** 3)
assert.equal(host.MemorySwap, host.Memory)
assert.equal(host.NanoCpus, 2_000_000_000)
assert.match(host.Tmpfs['/tmp'], /size=512m/)
assert.equal(host.RestartPolicy.Name, 'unless-stopped')
assert.ok(renderer.Config.Env.every(entry => !/^(?:JWT_SECRET|PIXABAY_KEY|UNSPLASH_KEY|PEXELS_KEY|DINGCARD_ADMIN_TOKEN)=/.test(entry)), 'application credentials entered the worker')

const socketDir = '/run/dingcard-render'
const workerMounts = renderer.Mounts.filter(mount => mount.Type !== 'tmpfs')
assert.deepEqual(workerMounts.map(mount => mount.Destination), [socketDir])
const appSocket = app.Mounts.find(mount => mount.Destination === socketDir)
assert.equal(appSocket.Name, workerMounts[0].Name)
assert.equal(appSocket.RW, false)
assert.equal(workerMounts[0].RW, true)
assert.equal(app.Mounts.find(mount => mount.Destination === '/data')?.RW, true)
assert.equal(app.Mounts.find(mount => mount.Destination === '/data/uploads')?.RW, true)
const browserMask = app.HostConfig.Tmpfs['/opt/ms-playwright']
assert.ok(browserMask.split(',').includes('ro'))

// These read-only probes run with the same uid/gid as the render child.
execFileSync('docker', ['exec', '-u', '65534:65534', rendererId, 'node', '-e', `
  const assert = require('node:assert/strict')
  const fs = require('node:fs')
  assert.deepEqual(Object.keys(require('node:os').networkInterfaces()), ['lo'])
  assert.throws(() => fs.readdirSync('/run/dingcard-render'), { code: 'EACCES' })
`])
console.log('  PASS renderer isolation and private socket mount')
