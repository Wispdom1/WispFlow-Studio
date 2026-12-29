# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **WispFlow Studio**, please **do not** disclose it in a public GitHub issue.

Instead, report it privately using GitHub's **Private Vulnerability Reporting** ("Security" tab → "Report a vulnerability") or contact the repository maintainer directly.

Please include:
- A clear description of the vulnerability and its potential impact.
- Step-by-step reproduction instructions or a minimal proof-of-concept.
- Affected files, versions, or configurations.

## Scope & Security Model Notes

- WispFlow Studio is a local-first desktop application built on Electron.
- By default in open-source builds, no external cloud database or telemetry endpoint is enabled.
- Maintainers deploying optional Firebase Realtime Database device/update services must enforce authenticated Firebase Security Rules and signed update artifacts.
