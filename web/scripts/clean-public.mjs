import { mkdirSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs'
import { basename, dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const scriptPath = fileURLToPath(import.meta.url)
const defaultWebRoot = resolve(dirname(scriptPath), '..')
const removeAttempts = 4
const retryDelayMs = 100
const retrySignal = new Int32Array(new SharedArrayBuffer(4))

function retryRemoval(operation) {
  for (let attempt = 0; attempt < removeAttempts; attempt += 1) {
    try {
      operation()
      return
    } catch (error) {
      if (error?.code === 'ENOENT') return
      if (attempt === removeAttempts - 1) throw error
      Atomics.wait(retrySignal, 0, 0, retryDelayMs)
    }
  }
}

function cleanDirectoryContents(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const entryPath = resolve(directory, entry.name)
		if (entry.isDirectory() && !entry.isSymbolicLink()) {
			cleanDirectoryContents(entryPath)
			retryRemoval(() => rmdirSync(entryPath))
			continue
		}
		retryRemoval(() => unlinkSync(entryPath))
	}
}

export function cleanServerPublic(webRoot = defaultWebRoot) {
  const resolvedWebRoot = resolve(webRoot)
  if (basename(resolvedWebRoot).toLowerCase() !== 'web') {
    throw new Error('cleanup root must be the web directory')
  }

  const serverRoot = resolve(resolvedWebRoot, '..', 'server')
  const publicRoot = resolve(serverRoot, 'public')
  if (relative(serverRoot, publicRoot) !== 'public') {
    throw new Error('refusing to clean outside server/public')
  }

  mkdirSync(publicRoot, { recursive: true })
	cleanDirectoryContents(publicRoot)
  return publicRoot
}

if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  cleanServerPublic()
}
