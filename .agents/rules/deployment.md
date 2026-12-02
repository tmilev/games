# Deployment Guidelines

## 1. Script Location

If available, deployment is handled by the personal script:

```bash
./.agents/rules/personal/deploy.sh
```

## 2. Prerequisites

- Deployment requires credentials and authorization that is not covered in the present repository.

- The `games/` git working tree **must be clean** (no uncommitted or untracked files). Commit or stash any pending changes before running `deploy.sh`.

## 3. What `deploy.sh` Does

1. Pushes `main` to `origin`.
2. Creates or updates the dated deployment branch `deployed-YYYY-MM-DD` and pushes it to `origin`.
3. Connects to the remote server and checks out/pulls `deployed-YYYY-MM-DD`.
