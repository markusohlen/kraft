import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resetBranchToRemote } from '../../src/application/branchOperations'
import { cloneTestRepository, createTestRepository, type TestRepository } from './gitTestRepository'

describe('resetting a local branch to its remote branch', () => {
  let server: TestRepository
  let local: TestRepository

  beforeEach(async () => {
    server = await createTestRepository()
    await server.git('branch', 'feature/shared')
    local = await cloneTestRepository(server)
    await local.git('checkout', '-q', 'feature/shared')
    await local.commitFile('local.txt', 'mine\n', 'Local only')
    await server.git('checkout', '-q', 'feature/shared')
    await server.commitFile('remote.txt', 'theirs\n', 'Remote only')
    await server.git('checkout', '-q', 'main')
  })

  afterEach(async () => {
    await local.dispose()
    await server.dispose()
  })

  const serverTip = () => server.git('rev-parse', 'feature/shared')

  it('fetches and points the checked-out branch at the newest remote commit', async () => {
    await resetBranchToRemote(local.repository, 'origin/feature/shared')

    expect(await local.git('rev-parse', 'feature/shared')).toBe(await serverTip())
    expect(await local.repository.currentBranch()).toBe('feature/shared')
    expect(await local.git('ls-files')).not.toContain('local.txt')
  })

  it('keeps uncommitted changes on the checked-out branch', async () => {
    await local.write('notes.txt', 'draft\n')

    const result = await resetBranchToRemote(local.repository, 'origin/feature/shared')

    expect(result.stashMessage).toBe('Auto stash before resetting "feature/shared" to "origin/feature/shared"')
    expect((await readFile(join(local.path, 'notes.txt'), 'utf8')).replaceAll('\r\n', '\n')).toBe('draft\n')
    expect(await local.repository.stashes()).toEqual([])
  })

  it('moves a branch that is not checked out without touching the working tree', async () => {
    await local.git('checkout', '-q', 'main')

    const result = await resetBranchToRemote(local.repository, 'origin/feature/shared')

    expect(result.stashMessage).toBeNull()
    expect(await local.git('rev-parse', 'feature/shared')).toBe(await serverTip())
    expect(await local.repository.currentBranch()).toBe('main')
  })

  it('refuses when there is no local branch of that name', async () => {
    await server.git('branch', 'feature/other')
    await local.git('fetch', '-q')

    await expect(resetBranchToRemote(local.repository, 'origin/feature/other')).rejects.toThrow('There is no local branch feature/other to reset')
  })

  it('refuses a name that is on no remote', async () => {
    await expect(resetBranchToRemote(local.repository, 'elsewhere/feature/shared')).rejects.toThrow('is not a remote branch')
  })
})
