import { beforeEach, describe, expect, it } from 'vitest'
import type { RemoteCheckoutResult } from '../../src/application/branchOperations'
import {
  RemoteBranchPresenter,
  type Confirmation,
  type RemoteBranchModel,
  type RemoteBranchView
} from '../../src/renderer/src/presenters/remoteBranchPresenter'
import { FakeView } from './presenterFakes'

class FakeRemoteBranchView extends FakeView implements RemoteBranchView {
  confirmation: Confirmation | null = null
  private onConfirm: (() => void) | null = null
  private confirmedRun: Promise<void> = Promise.resolve()

  confirm(confirmation: Confirmation, onConfirm: () => void): void {
    this.confirmation = confirmation
    this.onConfirm = onConfirm
  }

  override run(label: string, operation: () => Promise<unknown>, successText?: string): Promise<void> {
    this.confirmedRun = super.run(label, operation, successText)
    return this.confirmedRun
  }

  /** Confirms the open question like the user would, and waits for what it starts. */
  async accept(): Promise<void> {
    if (!this.onConfirm) throw new Error('No confirmation is open')
    this.onConfirm()
    await this.confirmedRun
  }
}

const checkedOut: RemoteCheckoutResult = { branch: 'shared', stashMessage: null, fastForwarded: 0, diverged: null, fetchError: null }

class FakeModel implements RemoteBranchModel {
  requests: string[] = []
  resets: string[] = []
  result = checkedOut

  async resetBranchToRemote(remoteBranch: string) {
    this.resets.push(remoteBranch)
    return { stashMessage: null }
  }

  async checkoutRemoteBranch(remoteBranch: string): Promise<RemoteCheckoutResult> {
    this.requests.push(remoteBranch)
    return this.result
  }
}

describe('RemoteBranchPresenter', () => {
  let model: FakeModel
  let view: FakeRemoteBranchView
  let presenter: RemoteBranchPresenter

  beforeEach(() => {
    model = new FakeModel()
    view = new FakeRemoteBranchView()
    presenter = new RemoteBranchPresenter(model, view)
  })

  it('checks out quietly when there was nothing new', async () => {
    await presenter.checkout('origin/shared')

    expect(model.requests).toEqual(['origin/shared'])
    expect(view.runs.map((run) => run.label)).toEqual(['Checking out origin/shared'])
    expect(view.notices).toEqual([])
  })

  it('tells how many commits the local branch was updated with', async () => {
    model.result = { ...checkedOut, fastForwarded: 1 }
    await presenter.checkout('origin/shared')
    model.result = { ...checkedOut, fastForwarded: 3 }
    await presenter.checkout('origin/shared')

    expect(view.notices).toEqual([
      { kind: 'info', text: 'Updated shared with 1 commit from origin/shared' },
      { kind: 'info', text: 'Updated shared with 3 commits from origin/shared' }
    ])
  })

  it('offers to reset a diverged branch to the remote branch, explaining what is dropped', async () => {
    model.result = { ...checkedOut, diverged: { local: 2, remote: 1 } }

    await presenter.checkout('origin/shared')

    expect(view.notices).toEqual([])
    expect(view.confirmation).toEqual({
      title: 'Reset shared to origin/shared?',
      description:
        'shared was checked out but not updated: it has 2 commits that origin/shared does not, and origin/shared has 1 commit it does not. ' +
        'Resetting makes shared the same as origin/shared and drops the 2 commits only on shared. Cancel to keep them, then merge or rebase to combine the two.',
      confirmLabel: 'Reset shared'
    })
    expect(model.resets).toEqual([])
  })

  it('resets the branch once the reset is confirmed', async () => {
    model.result = { ...checkedOut, diverged: { local: 2, remote: 1 } }
    await presenter.checkout('origin/shared')

    await view.accept()

    expect(model.resets).toEqual(['origin/shared'])
    expect(view.runs.at(-1)).toEqual({ label: 'Resetting shared', successText: 'Reset shared to origin/shared' })
    expect(view.notices).toEqual([{ kind: 'info', text: 'Reset shared to origin/shared' }])
  })

  it('asks before a reset chosen from the menu', async () => {
    presenter.askResetToRemote('origin/shared', 'shared')

    expect(view.confirmation?.description).toBe(
      'Makes shared the same as origin/shared after fetching it. Commits only on shared are dropped. Uncommitted changes are kept.'
    )
    expect(model.resets).toEqual([])
    await view.accept()
    expect(model.resets).toEqual(['origin/shared'])
  })

  it('warns when fetching failed', async () => {
    model.result = { ...checkedOut, fetchError: 'fatal: Could not read from remote repository.' }

    await presenter.checkout('origin/shared')

    expect(view.notices).toEqual([
      {
        kind: 'error',
        text: 'Could not fetch origin/shared, so shared may be missing its newest commits: fatal: Could not read from remote repository.'
      }
    ])
  })
})
