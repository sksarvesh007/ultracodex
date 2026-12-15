# Contributing

Use Node 24, Git and Codex CLI 0.177.4. Run npm ci, npm run format, npm run lint and npm test. Tests use loopback fixtures. Keep live credentials and personal sessions out of fixtures. Use an isolated CODEX_HOME for manual installation checks.

Explain the behavior being changed and add regression coverage for failure paths. For process changes include cancellation and cleanup evidence. For UI changes include the source revision and terminal snapshots with sensitive data removed. Preserve upstream policy boundaries and user edits.

Use semantic versioning. Before a release update package.json, its lockfile and CHANGELOG.md together. Verify a clean packed installation on each supported platform. The release workflow expects a matching v-prefixed tag and npm trusted publishing configured for the repository. Set the NPM_TRUSTED_PUBLISHING repository variable to true only after configuring the registry identity. Preview archives can be attached manually to GitHub releases.

The standalone package uses MIT. The Codex compatibility patch is distributed under Apache-2.0 with the attribution in patches/NOTICE.
