# Changelog

What changed in each release of Kraft. Installers for every version are on the [Releases](https://github.com/markusohlen/kraft/releases) page.

## Unreleased

### Added

- **Reset** the checked-out branch to any commit from its right-click menu: soft keeps the changes staged, mixed keeps them unstaged, hard discards them.
- **Revert** any commit from its right-click menu. Merge commits are undone against their first parent.
- **Checkout this commit** from a commit's right-click menu, to look at an older state without a branch (a detached HEAD).
- **Reset a local branch to its remote branch**, such as after a rebase you no longer want: from the remote branch's right-click menu, or when checking out a remote branch whose local branch has diverged, instead of only an error.
- **Search in Create pull request**: type to narrow down the branches to merge into. Develop, the newest release and main are listed first.
- This changelog.

## 0.3.0 (2026-11-02)

### Added

- Search every branch's commit messages, authors and shas from above the commit graph (Ctrl/Cmd+F).
- Delete a remote branch from its right-click menu.

### Changed

- Staging a file moves on to the next one.
- An auto-stash that would restore no files is not kept.

## 0.2.2 (2026-11-01)

### Added

- Stage, unstage or discard single lines from a diff.
- Automatic fetch in the background, so branches others push show up by themselves (needs git 2.29 or newer).
- Filter the changed files by typing in the working tree, commit or stash panel.

### Changed

- The settings button moved from the tab row to the toolbar.

### Fixed

- The graph scrolls to a checked-out branch and keeps its place when a diff is closed.
- A conflict side with no lines can be picked in the merge tool.
- Clicking a file opens its diff again after the diff was closed.

## 0.2.1 (2026-10-29)

### Added

- Amend the previous commit, and force push after amending, rebasing or squashing.

### Changed

- The app icon is readable at title-bar size.

## 0.2.0 (2026-10-26)

### Added

- Kraft updates itself from its GitHub releases on Windows and Linux.
- Clone repositories from GitHub, GitLab, Bitbucket and Azure DevOps.
- Customize the sidebar: reorder and hide sections, and save layouts as templates.
- Marks along a diff's scrollbar show where its changes are.
- Kraft has its own icon.

## 0.1.2 (2026-10-25)

### Fixed

- Stashes show the untracked files they took.
- Avatar initials are readable.

## 0.1.1 (2026-10-23)

### Added

- Merge tool: pick the lines to keep from each side of a conflict.
- Squash commits selected with Shift-click.
- Syntax highlighting in every diff.
- Checking out a remote branch fetches it and fast-forwards its local branch.
- Kraft reopens the last repository on startup.
- Resizable staged and unstaged lists, and staging or unstaging several files at once.

### Security

- Hardened git invocation, the IPC boundary, Jira HTTPS and the content security policy.

## 0.1.0 (2026-10-22)

First release: a desktop Git client with a commit graph, auto-stash, Gitflow, cherry-pick, pull requests, Jira integration, repository tabs and a stash panel.
