# Contributing to WispFlow Studio

Thank you for your interest in contributing to **WispFlow Studio**!

## Development Setup

1. Fork the repository and clone your fork locally.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run the application in desktop development mode:
   ```bash
   npm run desktop
   ```

## Before Submitting a Pull Request

Please make sure all local checks pass before opening a PR:

```bash
npm run lint
npm test
npm run build
```

## Coding Guidelines

- Keep functions small, focused, and easy to follow.
- Never commit secrets, API keys, `.env`, `cloud-config.json`, or large binary/media files (`assets/library/`).
- Preserve existing project architecture and add unit tests in `tests/` for new library or engine logic.
- Test timeline and export changes carefully against both `16:9` and `9:16` project formats.

## Pull Request Process

1. Create a descriptive branch name (e.g., `fix/timeline-snap` or `feat/audio-ducking`).
2. Fill out the Pull Request template with a clear summary of your changes and how you tested them.
3. Wait for maintainer review and address any feedback.
