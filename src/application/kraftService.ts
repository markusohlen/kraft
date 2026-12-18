import { layoutCommitGraph } from '../domain/commitGraph'
import { defaultDiffOptions, type DiffOptions } from '../domain/diff'
import { hasUncommittedChanges, type Commit, type FileChange } from '../domain/entities'
import type { GitFlowBranchType, GitFlowConfig } from '../domain/gitFlow'
import type { ResetMode } from '../domain/reset'
import {
  checkoutBranch,
  checkoutRemoteBranch,
  cherryPick,
  createAndCheckoutBranch,
  deleteBranch,
  deleteRemoteBranch,
  forcePushBranch,
  mergeIntoCurrent,
  pullCurrent,
  pushCurrent,
  rebaseCurrentOnto,
  resetBranchToRemote
} from './branchOperations'
import { checkoutCommit, resetCurrentBranch, revertCommit } from './commitOperations'
import { loadMergeConflict, resolveMergeConflict } from './conflictOperations'
import {
  finishGitFlowBranch,
  initGitFlow,
  listGitFlowBranches,
  readGitFlowConfig,
  startGitFlowBranch,
  type FinishGitFlowOptions
} from './gitFlowOperations'
import { searchHistory } from './historySearch'
import type { CommitDetails, KraftApi, RepositoryView } from './kraftApi'
import { changeLines, type LineChangeRequest } from './lineOperations'
import type { GitRepository, GitRepositoryFactory } from './ports'
import { createPullRequest } from './pullRequestOperations'
import { planSquash, squashCommits } from './squashOperations'

/** How many commits the graph shows; enough for daily work while keeping the view fast. */
const graphCommitLimit = 1500

/** Remembers every repository that is opened, so it gets a tab. */
export interface SavedRepositories {
  remember(path: string): Promise<void>
}

export interface FolderPicker {
  /** Asks the user for a folder; `title` says what it is for. */
  chooseFolder(title: string): Promise<string | null>
}

const openRepositoryTitle = 'Open repository'

export class KraftService implements KraftApi {
  private repository: GitRepository | null = null
  private backgroundFetch: Promise<void> | null = null

  constructor(
    private readonly repositories: GitRepositoryFactory,
    private readonly saved: SavedRepositories,
    private readonly folderPicker: FolderPicker
  ) {}

  chooseRepositoryFolder(title = openRepositoryTitle): Promise<string | null> {
    return this.folderPicker.chooseFolder(title)
  }

  async openRepository(path: string): Promise<RepositoryView> {
    this.repository = await this.repositories.open(path)
    await this.saved.remember(this.repository.path)
    return this.refresh()
  }

  async refresh(): Promise<RepositoryView> {
    const repository = this.requireRepository()
    const [commits, currentBranch, branches, remoteBranches, remotes, tags, stashes, status, gitFlowConfig] = await Promise.all([
      repository.log(graphCommitLimit),
      repository.currentBranch(),
      repository.branches(),
      repository.remoteBranches(),
      repository.remotes(),
      repository.tags(),
      repository.stashes(),
      repository.status(),
      readGitFlowConfig(repository)
    ])
    return {
      path: repository.path,
      name: repositoryName(repository.path),
      currentBranch,
      graph: layoutCommitGraph(commits, {
        stashes,
        workInProgress: hasUncommittedChanges(status) ? { baseSha: headSha(commits) } : undefined
      }),
      branches,
      remoteBranches,
      remotes,
      tags,
      stashes,
      status,
      gitFlow: gitFlowConfig
        ? { config: gitFlowConfig, branches: await listGitFlowBranches(repository, gitFlowConfig) }
        : null
    }
  }

  searchHistory(query: string) {
    return searchHistory(this.requireRepository(), query)
  }

  async commitDetails(sha: string): Promise<CommitDetails> {
    const repository = this.requireRepository()
    const [message, files] = await Promise.all([repository.commitMessage(sha), repository.commitFiles(sha)])
    return { sha, message, files }
  }

  commitFileDiff(sha: string, path: string, options: DiffOptions = defaultDiffOptions): Promise<string> {
    return this.requireRepository().commitFileDiff(sha, path, options)
  }

  /** A stash's changes, including the untracked files it took, which a plain commit diff leaves out. */
  async stashDetails(sha: string): Promise<CommitDetails> {
    const [details, untracked] = await Promise.all([this.commitDetails(sha), this.requireRepository().stashUntrackedFiles(sha)])
    return { ...details, files: [...details.files, ...untracked] }
  }

  stashFileDiff(sha: string, change: FileChange, options: DiffOptions = defaultDiffOptions): Promise<string> {
    const repository = this.requireRepository()
    return change.status === 'untracked'
      ? repository.stashUntrackedFileDiff(sha, change.path, options)
      : repository.commitFileDiff(sha, change.path, options)
  }

  workingFileDiff(change: FileChange, staged: boolean, options: DiffOptions = defaultDiffOptions): Promise<string> {
    return this.requireRepository().workingFileDiff(change, staged, options)
  }

  stage(paths: string[]): Promise<void> {
    return this.requireRepository().stage(paths)
  }

  unstage(paths: string[]): Promise<void> {
    return this.requireRepository().unstage(paths)
  }

  discard(changes: FileChange[]): Promise<void> {
    return this.requireRepository().discard(changes)
  }

  changeLines(request: LineChangeRequest): Promise<void> {
    return changeLines(this.requireRepository(), request)
  }

  async commit(message: string): Promise<void> {
    if (!message.trim()) throw new Error('A commit message is required')
    const repository = this.requireRepository()
    if ((await repository.status()).staged.length === 0) throw new Error('Stage some changes before committing')
    await repository.commit(message)
  }

  async headCommitMessage(): Promise<string | null> {
    const repository = this.requireRepository()
    const head = await repository.headCommit()
    return head === null ? null : repository.commitMessage(head)
  }

  async amendCommit(message: string): Promise<void> {
    if (!message.trim()) throw new Error('A commit message is required')
    const repository = this.requireRepository()
    if ((await repository.headCommit()) === null) throw new Error('There is no commit to amend yet')
    // Amending would fold the merge or cherry-pick into the previous commit instead of completing it.
    if ((await repository.incomingCommit()) !== null) throw new Error('Commit to complete the merge or cherry-pick before amending')
    await repository.amendCommit(message)
  }

  mergeConflict(path: string) {
    return loadMergeConflict(this.requireRepository(), path)
  }

  resolveMergeConflict(path: string, content: string | null): Promise<void> {
    return resolveMergeConflict(this.requireRepository(), path, content)
  }

  checkoutBranch(branch: string) {
    return checkoutBranch(this.requireRepository(), branch)
  }

  checkoutRemoteBranch(remoteBranch: string) {
    return this.afterBackgroundFetch(() => checkoutRemoteBranch(this.requireRepository(), remoteBranch))
  }

  checkoutCommit(sha: string) {
    return checkoutCommit(this.requireRepository(), sha)
  }

  resetBranchToRemote(remoteBranch: string) {
    return this.afterBackgroundFetch(() => resetBranchToRemote(this.requireRepository(), remoteBranch))
  }

  createBranch(name: string, startPoint: string) {
    return createAndCheckoutBranch(this.requireRepository(), name, startPoint)
  }

  deleteBranch(branch: string, force: boolean) {
    return deleteBranch(this.requireRepository(), branch, force)
  }

  deleteRemoteBranch(remoteBranch: string): Promise<void> {
    return this.afterBackgroundFetch(() => deleteRemoteBranch(this.requireRepository(), remoteBranch))
  }

  mergeIntoCurrent(branch: string) {
    return mergeIntoCurrent(this.requireRepository(), branch)
  }

  rebaseCurrentOnto(onto: string) {
    return rebaseCurrentOnto(this.requireRepository(), onto)
  }

  cherryPick(sha: string) {
    return cherryPick(this.requireRepository(), sha)
  }

  revertCommit(sha: string) {
    return revertCommit(this.requireRepository(), sha)
  }

  resetCurrentBranch(sha: string, mode: ResetMode): Promise<void> {
    return resetCurrentBranch(this.requireRepository(), sha, mode)
  }

  squashPlan(shas: string[]) {
    return planSquash(this.requireRepository(), shas)
  }

  squashCommits(shas: string[], message: string) {
    return squashCommits(this.requireRepository(), shas, message)
  }

  stash(message: string): Promise<boolean> {
    return this.requireRepository().stashPush(message.trim() || 'WIP')
  }

  stashPop(index: number): Promise<void> {
    return this.requireRepository().stashPop(index)
  }

  stashApply(index: number): Promise<void> {
    return this.requireRepository().stashApply(index)
  }

  stashDrop(index: number): Promise<void> {
    return this.requireRepository().stashDrop(index)
  }

  fetch(): Promise<void> {
    return this.afterBackgroundFetch(() => this.requireRepository().fetch())
  }

  fetchInBackground(): Promise<void> {
    this.backgroundFetch ??= this.requireRepository()
      .fetchInBackground()
      .finally(() => (this.backgroundFetch = null))
    return this.backgroundFetch
  }

  pull() {
    return this.afterBackgroundFetch(() => pullCurrent(this.requireRepository()))
  }

  push(): Promise<void> {
    return this.afterBackgroundFetch(() => pushCurrent(this.requireRepository()))
  }

  forcePush(branch: string): Promise<void> {
    return this.afterBackgroundFetch(() => forcePushBranch(this.requireRepository(), branch))
  }

  createPullRequest(branch: string, targetBranch: string) {
    return this.afterBackgroundFetch(() => createPullRequest(this.requireRepository(), branch, targetBranch))
  }

  initGitFlow(config: GitFlowConfig): Promise<void> {
    return initGitFlow(this.requireRepository(), config)
  }

  startGitFlowBranch(type: GitFlowBranchType, name: string) {
    return startGitFlowBranch(this.requireRepository(), type, name)
  }

  finishGitFlowBranch(branchName: string, options: FinishGitFlowOptions) {
    return finishGitFlowBranch(this.requireRepository(), branchName, options)
  }

  /** Two commands updating the same remote-tracking branch make one fail on its lock, and that must not be the user's. */
  private async afterBackgroundFetch<Result>(operation: () => Promise<Result>): Promise<Result> {
    await this.backgroundFetch?.catch(() => undefined)
    return operation()
  }

  private requireRepository(): GitRepository {
    if (!this.repository) throw new Error('No repository is open')
    return this.repository
  }
}

function headSha(commits: Commit[]): string | null {
  return commits.find((commit) => commit.refs.some((ref) => ref.kind === 'head'))?.sha ?? null
}

function repositoryName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path
}
