import assert from 'node:assert/strict'
import test from 'node:test'
import { markdownImagePaths } from './renderMarkdownRefs.js'
import { MAX_ASSETS } from './renderProtocol.js'

const origin = 'https://dingcard.example'

test('ordinary Markdown skips the image parser and image registry', async () => {
  const document = { source: '## A plain heading\n\nBody text.', get images() { throw new Error('unexpected lookup') } }
  assert.deepEqual(await markdownImagePaths(document, origin, '/uploads', new AbortController().signal), [])
})

test('Markdown preflight bounds managed paths without counting external references', async () => {
  const links = Array.from({ length: MAX_ASSETS + 1 }, (_, i) => '![](/uploads/' + i + '.png)')
  await assert.rejects(markdownImagePaths({ source: links.join('\n') }, origin, '/uploads', new AbortController().signal), RangeError)
  const external = links.join('\n').replaceAll('/uploads/', 'https://images.example/uploads/')
  assert.deepEqual(await markdownImagePaths({ source: external }, origin, '/uploads', new AbortController().signal), [])
})

test('cancelling an active Markdown preflight terminates the worker', async () => {
  const controller = new AbortController()
  const pending = markdownImagePaths({ source: '![](img:one)' }, origin, '/uploads', controller.signal)
  const reason = new Error('caller disconnected')
  controller.abort(reason)
  await assert.rejects(pending, err => err === reason)
})
