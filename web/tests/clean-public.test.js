// @vitest-environment node

import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	readdirSync,
	rmdirSync,
	unlinkSync,
	writeFileSync,
} from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanServerPublic } from '../scripts/clean-public.mjs'

const temporaryRoots = []

function removeTestTree(directory) {
	if (!existsSync(directory)) return
	for (const entry of readdirSync(directory, { withFileTypes: true })) {
		const entryPath = resolve(directory, entry.name)
		if (entry.isDirectory() && !entry.isSymbolicLink()) {
			removeTestTree(entryPath)
		} else {
			unlinkSync(entryPath)
		}
	}
	rmdirSync(directory)
}

afterEach(() => {
	for (const root of temporaryRoots.splice(0)) {
		removeTestTree(root)
	}
})

describe('server public build cleanup', () => {
  it('removes stale public assets while preserving sibling uploads', () => {
    const temporaryBase = resolve(process.cwd(), '..', '.tmp')
    mkdirSync(temporaryBase, { recursive: true })
    const projectRoot = mkdtempSync(resolve(temporaryBase, 'clean-public-'))
    temporaryRoots.push(projectRoot)
    const webRoot = resolve(projectRoot, 'web')
    const publicRoot = resolve(projectRoot, 'server', 'public')
    const uploadRoot = resolve(projectRoot, 'server', 'uploads')
    const staleAsset = resolve(publicRoot, 'assets', 'stale-sentinel.js')
    const uploadSentinel = resolve(uploadRoot, 'keep-upload.png')
    mkdirSync(resolve(publicRoot, 'assets'), { recursive: true })
    mkdirSync(uploadRoot, { recursive: true })
    mkdirSync(webRoot, { recursive: true })
    writeFileSync(staleAsset, 'stale')
    writeFileSync(uploadSentinel, 'upload')

    const cleaned = cleanServerPublic(webRoot)

    expect(cleaned).toBe(publicRoot)
    expect(existsSync(staleAsset)).toBe(false)
    expect(existsSync(publicRoot)).toBe(true)
    expect(readFileSync(uploadSentinel, 'utf8')).toBe('upload')
  })

  it('rejects a caller root that is not the web directory', () => {
    const projectRoot = resolve(process.cwd(), '..')
    expect(() => cleanServerPublic(projectRoot)).toThrow(/web directory/i)
  })
})
