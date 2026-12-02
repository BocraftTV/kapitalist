---
name: deploy
description: Deploys a merged Kapitalist version to the k3s cluster (image tag sha-<7>, kubectl apply -k, rollout status, newTag via PR). Use only when the user asks to deploy.
---

# Deploy

Running games may be lost on deploy (no migrations; a mismatching `stateVersion` ends the room cleanly).
Commands that touch the cluster run on the user's machine (kubectl context of the Pi); if this session has no
cluster access, give the user the exact commands instead of guessing.

1. **Merge:** only after the user's OK, the PR is merged into `main`.
2. **Wait for the image:** workflow `.github/workflows/image.yml` for the merge commit must be green:
   `gh api "repos/BocraftTV/kapitalist/actions/runs?head_sha=<merge sha>" --jq '.workflow_runs[] | [.name,.status,.conclusion] | @tsv'`
   Wait until `completed success`. If red: stop and report.
3. **Tag:** `sha-<first 7 chars of the merge sha>`. Check that it exists:
   `docker buildx imagetools inspect ghcr.io/bocrafttv/kapitalist:sha-<7>` (or the package page on GitHub).
4. **Set the tag:** in `deploy/k8s/kustomization.yaml` set `images[0].newTag: sha-<7>` (the only place for the tag).
   Check: `kubectl kustomize deploy/k8s | grep image:`.
   `deploy/k8s/local.env` (gitignored, from `local.env.example`) must exist locally, it provides
   `KAPITALIST_PUBLIC_URL`.
5. **Apply:** `kubectl apply -k deploy/k8s`
6. **Wait:** `kubectl -n kapitalist rollout status deployment/kapitalist`
   (a changed ConfigMap gets a new hash name via `configMapGenerator`, so the pod restarts by itself).
   Quick check: `/healthz` through the tunnel answers `ok`.
7. **newTag via PR:** commit the `newTag` change on a new branch and open a PR so the repo shows what runs.
   Merge only with the user's OK.

Rollback: set the previous `sha-…` tag, `kubectl apply -k deploy/k8s`, `rollout status`. The DB may be reset
if an old version refuses newer games.
