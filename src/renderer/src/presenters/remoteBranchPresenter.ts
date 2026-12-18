import type { AutoStashResult } from '../../../application/autoStash'
import type { RemoteCheckoutResult } from '../../../application/branchOperations'
import type { OperationView } from './operationView'

export interface RemoteBranchModel {
  checkoutRemoteBranch(remoteBranch: string): Promise<RemoteCheckoutResult>
  resetBranchToRemote(remoteBranch: string): Promise<AutoStashResult>
}

/** A yes-or-no question about something that cannot be undone from Kraft. */
export interface Confirmation {
  title: string
  description: string
  confirmLabel: string
}

export interface RemoteBranchView extends OperationView {
  /** Asks before a destructive step; `onConfirm` runs unless the user cancels. */
  confirm(confirmation: Confirmation, onConfirm: () => void): void
}

/**
 * Presents checking out a remote branch, which fetches it first and brings the local branch up to date,
 * and resetting a local branch to its remote branch when the two have gone separate ways.
 */
export class RemoteBranchPresenter {
  constructor(
    private readonly model: RemoteBranchModel,
    private readonly view: RemoteBranchView
  ) {}

  checkout(remoteBranch: string): Promise<void> {
    return this.view.run(`Checking out ${remoteBranch}`, async () => {
      const result = await this.model.checkoutRemoteBranch(remoteBranch)
      const { branch, diverged, fastForwarded, fetchError } = result
      if (fetchError) {
        this.view.notify('error', `Could not fetch ${remoteBranch}, so ${branch} may be missing its newest commits: ${fetchError}`)
      }
      if (diverged) {
        this.askResetToRemote(
          remoteBranch,
          branch,
          `${branch} was checked out but not updated: it has ${commits(diverged.local)} that ${remoteBranch} does not, ` +
            `and ${remoteBranch} has ${commits(diverged.remote)} it does not. Resetting makes ${branch} the same as ${remoteBranch} ` +
            `and drops the ${commits(diverged.local)} only on ${branch}. Cancel to keep them, then merge or rebase to combine the two.`
        )
      } else if (fastForwarded > 0) {
        this.view.notify('info', `Updated ${branch} with ${commits(fastForwarded)} from ${remoteBranch}`)
      }
      // Returned so the window can offer to pop an auto-stash.
      return result
    })
  }

  /** Asks before making a local branch the same as `remoteBranch`, since its own commits are dropped. */
  askResetToRemote(
    remoteBranch: string,
    branch: string,
    description = `Makes ${branch} the same as ${remoteBranch} after fetching it. Commits only on ${branch} are dropped. Uncommitted changes are kept.`
  ): void {
    this.view.confirm({ title: `Reset ${branch} to ${remoteBranch}?`, description, confirmLabel: `Reset ${branch}` }, () => {
      void this.view.run(`Resetting ${branch}`, () => this.model.resetBranchToRemote(remoteBranch), `Reset ${branch} to ${remoteBranch}`)
    })
  }
}

function commits(count: number): string {
  return `${count} commit${count === 1 ? '' : 's'}`
}
