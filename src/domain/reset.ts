/** How much of the working state a reset moves along with the branch, as `git reset --soft/--mixed/--hard`. */
export type ResetMode = 'soft' | 'mixed' | 'hard'

export const resetModes: readonly ResetMode[] = ['soft', 'mixed', 'hard']

/** What each mode does to the changes between the old and the new commit, worded for the person choosing. */
export const resetModeDescriptions: Record<ResetMode, string> = {
  soft: 'Soft: keep all changes, staged',
  mixed: 'Mixed: keep all changes, unstaged',
  hard: 'Hard: discard all changes'
}
