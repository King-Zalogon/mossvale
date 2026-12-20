# 454 Guardian simulation

Issue: #454
Branch: codex/454-guardian-simulation
Status: in-review
PR: pending
Owner lane: tooling

Created from origin/main 0e8451e and fast-forwarded to origin/integration a2c1f7c. Adds a local CLI and npm script. See README for reproduction. No runtime assets or save changes. Owner handles integration merge.

Gate evidence in docs/handoffs/evidence/109e63394b8b.json covers the simulator and four transitive dependency fixes. Art and browser stages skipped for offline tooling. Seeds 1–10 yielded 115/210 intent-responsive clears with reset supplies. Run npm run simulate:guardians to reproduce.
