import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkoutCommit, resetCurrentBranch, revertCommit } from '../../src/application/commitOperations'
import { createTestRepository, type TestRepository } from './gitTestRepository'

describe('commit operations', () => {
  let test: TestRepository
  let first: string
  let second: string

  beforeEach(async () => {
    test = await createTestRepository()
    first = await test.git('rev-parse', 'HEAD')
    await test.commitFile('readme.txt', 'hello\nworld\n', 'Add world')
    second = await test.git('rev-parse', 'HEAD')
  })

  afterEach(async () => {
    await test.dispose()
  })

  /** Read without the CRLF line endings git may write on Windows (core.autocrlf). */
  const readText = async (file: string) => (await readFile(join(test.path, file), 'utf8')).replaceAll('\r\n', '\n')
  const readme = () => readText('readme.txt')

  describe('checking out a commit', () => {
    it('detaches HEAD at the commit', async () => {
      await checkoutCommit(test.repository, first)

      expect(await test.repository.currentBranch()).toBeNull()
      expect(await test.repository.headCommit()).toBe(first)
      expect(await readme()).toBe('hello\n')
    })

    it('keeps uncommitted changes in a stash for the branch they were made on', async () => {
      await test.write('notes.txt', 'draft\n')

      const result = await checkoutCommit(test.repository, first)

      expect(result.stashMessage).toBe(`Auto stash before checking out "${first.slice(0, 7)}"`)
      expect(await test.repository.stashes()).toHaveLength(1)
    })
  })

  describe('resetting the checked-out branch', () => {
    it('soft keeps the undone changes staged', async () => {
      await resetCurrentBranch(test.repository, first, 'soft')

      expect(await test.repository.headCommit()).toBe(first)
      expect((await test.repository.status()).staged.map((change) => change.path)).toEqual(['readme.txt'])
      expect(await readme()).toBe('hello\nworld\n')
    })

    it('mixed keeps the undone changes unstaged', async () => {
      await resetCurrentBranch(test.repository, first, 'mixed')

      const status = await test.repository.status()
      expect(await test.repository.headCommit()).toBe(first)
      expect(status.staged).toEqual([])
      expect(status.unstaged.map((change) => change.path)).toEqual(['readme.txt'])
    })

    it('hard discards the undone and the uncommitted changes', async () => {
      await test.write('readme.txt', 'edited\n')

      await resetCurrentBranch(test.repository, first, 'hard')

      expect(await test.repository.headCommit()).toBe(first)
      expect(await readme()).toBe('hello\n')
      expect(await test.repository.status()).toEqual({ staged: [], unstaged: [] })
    })

    it('moves the branch, not only HEAD', async () => {
      await resetCurrentBranch(test.repository, first, 'hard')

      expect(await test.repository.currentBranch()).toBe('main')
      expect(await test.git('rev-parse', 'main')).toBe(first)
    })
  })

  describe('reverting a commit', () => {
    it('commits the opposite of its changes', async () => {
      await revertCommit(test.repository, second)

      expect(await readme()).toBe('hello\n')
      expect(await test.repository.commitParents(await test.git('rev-parse', 'HEAD'))).toEqual([second])
      expect(await test.git('log', '-1', '--format=%s')).toBe('Revert "Add world"')
    })

    it('puts uncommitted changes back afterwards', async () => {
      await test.write('notes.txt', 'draft\n')

      const result = await revertCommit(test.repository, second)

      expect(result.stashMessage).toBe(`Auto stash before revert of "${second.slice(0, 7)}"`)
      expect(await readText('notes.txt')).toBe('draft\n')
      expect(await test.repository.stashes()).toEqual([])
    })

    it('undoes a merge commit against its first parent', async () => {
      await test.git('checkout', '-q', '-b', 'feature')
      await test.commitFile('feature.txt', 'feature\n', 'Add feature')
      await test.git('checkout', '-q', 'main')
      await test.git('merge', '-q', '--no-ff', '-m', 'Merge feature', 'feature')
      const merge = await test.git('rev-parse', 'HEAD')

      await revertCommit(test.repository, merge)

      expect(await test.git('ls-files')).not.toContain('feature.txt')
    })

    it('fails without leaving a revert in progress when the changes are already undone', async () => {
      await revertCommit(test.repository, second)
      const head = await test.git('rev-parse', 'HEAD')

      await expect(revertCommit(test.repository, second)).rejects.toThrow('nothing to commit')
      expect(await test.repository.isRevertInProgress()).toBe(false)
      expect(await test.git('rev-parse', 'HEAD')).toBe(head)
    })

    it('leaves the revert in progress on conflicts', async () => {
      await test.commitFile('readme.txt', 'hello\nthere\n', 'Change world')

      await expect(revertCommit(test.repository, second)).rejects.toThrow()

      expect(await test.repository.isRevertInProgress()).toBe(true)
      expect(await test.repository.incomingCommit()).toBe(second)
    })
  })
})
