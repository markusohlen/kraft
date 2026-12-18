import type { ResetMode } from '../domain/reset'
import { autoStashMessages, withAutoStash, type AutoStashResult } from './autoStash'
import type { GitRepository } from './ports'

/** Checks out a commit without a branch, to look around or build from an older state. */
export async function checkoutCommit(repository: GitRepository, sha: string): Promise<AutoStashResult> {
  return withAutoStash(repository, autoStashMessages.checkout(sha.slice(0, 7)), 'keep', () => repository.checkoutDetached(sha))
}

/**
 * Moves the checked-out branch (or a detached HEAD) to `sha`. Soft and mixed keep every change, so
 * nothing is stashed; hard is asked for precisely to throw changes away, so nothing is stashed either.
 */
export async function resetCurrentBranch(repository: GitRepository, sha: string, mode: ResetMode): Promise<void> {
  if ((await repository.headCommit()) === null) throw new Error('There is no commit to reset yet')
  await repository.reset(sha, mode)
}

/**
 * Commits the opposite of the changes of `sha` on top of HEAD. A merge commit is undone against its
 * first parent, which removes what it merged in. On conflicts the revert stays in progress; committing
 * the resolved files finishes it. Unlike a cherry-pick, a revert that would change nothing leaves no
 * revert in progress, so git's own "nothing to commit" is all there is to report.
 */
export async function revertCommit(repository: GitRepository, sha: string): Promise<AutoStashResult> {
  const mainline = (await repository.commitParents(sha)).length > 1 ? 1 : null
  return withAutoStash(repository, autoStashMessages.revert(sha.slice(0, 7)), 'pop', () => repository.revert(sha, mainline))
}
