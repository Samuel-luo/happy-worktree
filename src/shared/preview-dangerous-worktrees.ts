import type { WorktreeIssue, WorktreeView } from './types.ts'

const previewRoot = '/Users/luoshuneng/.happy-worktree-preview'

// TEMP: preview dangerous path delete flow. Remove after testing.
export const previewDangerousWorktrees: WorktreeView[] = [
  {
    path: '/Users/luoshuneng/Desktop',
    name: '危险路径测试',
    createdAt: 0,
    missing: false,
    members: [
      {
        repoPath: `${previewRoot}/repos/ledger-api`,
        checkoutPath: '/Users/luoshuneng/Desktop',
        branch: 'feat/billing-export',
        repoName: 'ledger-api',
        dirty: true,
        missing: false,
        shortHead: 'a1b2c3d'
      }
    ]
  },
  {
    path: `${previewRoot}/workspaces/northstar`,
    name: '子路径危险测试',
    createdAt: 0,
    missing: false,
    members: [
      {
        repoPath: `${previewRoot}/repos/ledger-api`,
        checkoutPath: '/Users/luoshuneng/Downloads',
        branch: 'feat/billing-export',
        repoName: 'ledger-api',
        dirty: true,
        missing: false,
        shortHead: 'a1b2c3d'
      },
      {
        repoPath: `${previewRoot}/repos/atlas-web`,
        checkoutPath: '/Users/luoshuneng/Documents',
        branch: 'main',
        repoName: 'atlas-web',
        dirty: false,
        missing: false,
        shortHead: 'e4f5a6b'
      },
      {
        repoPath: `${previewRoot}/repos/harbor-docs`,
        checkoutPath: `${previewRoot}/workspaces/northstar/harbor-docs`,
        branch: 'main',
        repoName: 'harbor-docs',
        dirty: false,
        missing: false,
        shortHead: '7c8d9e0'
      },
      {
        repoPath: `${previewRoot}/repos/relay-cli`,
        checkoutPath: `${previewRoot}/workspaces/northstar/relay-cli`,
        branch: 'chore/update-deps',
        repoName: 'relay-cli',
        dirty: true,
        missing: false,
        shortHead: '1a2b3c4'
      }
    ]
  },
  {
    path: '/Users/luoshuneng/Documents',
    name: '无改动危险路径测试',
    createdAt: 0,
    missing: false,
    members: [
      {
        repoPath: `${previewRoot}/repos/atlas-web`,
        checkoutPath: '/Users/luoshuneng/Documents',
        branch: 'main',
        repoName: 'atlas-web',
        dirty: false,
        missing: false,
        shortHead: 'e4f5a6b'
      }
    ]
  },
  {
    path: '/Users/luoshuneng/Downloads',
    name: '危险父目录无改动测试',
    createdAt: 0,
    missing: false,
    members: [
      {
        repoPath: `${previewRoot}/repos/nimbus-pay`,
        checkoutPath: '/Users/luoshuneng/Downloads/nimbus-pay',
        branch: 'main',
        repoName: 'nimbus-pay',
        dirty: false,
        missing: false,
        shortHead: '9b8a7c6'
      },
      {
        repoPath: `${previewRoot}/repos/folio-docs`,
        checkoutPath: '/Users/luoshuneng/Downloads/folio-docs',
        branch: 'main',
        repoName: 'folio-docs',
        dirty: false,
        missing: false,
        shortHead: '5d4c3b2'
      }
    ]
  },
  {
    path: '/Users/luoshuneng/Pictures',
    name: '双危险路径测试',
    createdAt: 0,
    missing: false,
    members: [
      {
        repoPath: `${previewRoot}/repos/cedar-ui`,
        checkoutPath: '/Users/luoshuneng/Music',
        branch: 'main',
        repoName: 'cedar-ui',
        dirty: false,
        missing: false,
        shortHead: '2e1f0a9'
      },
      {
        repoPath: `${previewRoot}/repos/lumen-kit`,
        checkoutPath: '/Users/luoshuneng/Movies',
        branch: 'main',
        repoName: 'lumen-kit',
        dirty: false,
        missing: false,
        shortHead: '8c7b6a5'
      }
    ]
  },
  {
    path: `${previewRoot}/workspaces/leftover-demo`,
    name: '残留文件测试',
    createdAt: 0,
    missing: false,
    members: [
      {
        repoPath: `${previewRoot}/repos/nimbus-pay`,
        checkoutPath: `${previewRoot}/workspaces/leftover-demo/nimbus-pay`,
        branch: 'main',
        repoName: 'nimbus-pay',
        dirty: false,
        missing: false,
        shortHead: '9b8a7c6'
      },
      {
        repoPath: `${previewRoot}/repos/folio-docs`,
        checkoutPath: `${previewRoot}/workspaces/leftover-demo/folio-docs`,
        branch: 'main',
        repoName: 'folio-docs',
        dirty: false,
        missing: false,
        shortHead: '5d4c3b2'
      }
    ]
  }
]

export function isPreviewDangerousWorktree(worktreePath: string): boolean {
  return previewDangerousWorktrees.some((item) => item.path === worktreePath)
}

export function previewDangerousMemberBranch(worktreePath: string, checkoutPath: string): string {
  const worktree = previewDangerousWorktrees.find((item) => item.path === worktreePath)
  return worktree?.members.find((member) => member.checkoutPath === checkoutPath)?.branch ?? 'HEAD'
}

export function previewDangerousIssues(worktreePath: string): WorktreeIssue[] {
  const worktree = previewDangerousWorktrees.find((item) => item.path === worktreePath)
  if (!worktree) {
    return []
  }
  return worktree.members.flatMap((member): WorktreeIssue[] => {
    if (member.missing) {
      return [{ name: member.repoName, path: member.checkoutPath, reason: 'missing' }]
    }
    if (member.dirty) {
      return [{ name: member.repoName, path: member.checkoutPath, reason: 'dirty' }]
    }
    return []
  })
}

export function previewDangerousLeftovers(worktreePath: string): string[] {
  if (worktreePath === `${previewRoot}/workspaces/northstar`) {
    return ['/Users/luoshuneng/Desktop', `${previewRoot}/workspaces/northstar/notes.txt`]
  }
  if (worktreePath === `${previewRoot}/workspaces/leftover-demo`) {
    return [
      `${previewRoot}/workspaces/leftover-demo/.DS_Store`,
      `${previewRoot}/workspaces/leftover-demo/notes.txt`
    ]
  }
  return []
}
