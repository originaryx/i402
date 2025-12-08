# Contributing to i402

Thank you for your interest in contributing to i402! This document provides guidelines and information for contributors.

## Code of Conduct

By participating in this project, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).

## How to Contribute

### Reporting Issues

- Check existing issues before creating a new one
- Use issue templates when available
- Include reproduction steps for bugs
- Be clear about expected vs actual behavior

### Pull Requests

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/my-feature`)
3. Make your changes
4. Run tests (`pnpm test`)
5. Run linting (`pnpm lint`)
6. Commit with a clear message
7. Push and create a Pull Request

### Development Setup

```bash
# Clone the repo
git clone https://github.com/originaryx/i402.git
cd i402

# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run tests
pnpm test

# Run linting
pnpm lint
```

### Project Structure

```
i402/
├── packages/
│   ├── core/     # Core library (types, validation, crypto)
│   ├── node/     # Node.js server library (providers, middleware)
│   └── client/   # Client library (resolver, intent, agent)
├── examples/
│   ├── express-basic/
│   ├── nextjs-api-route/
│   └── langchain-agent/
└── docs/
```

### Adding a New Provider

To add a new payment provider:

1. Create a new file in `packages/node/src/providers/`
2. Implement the `Provider` interface
3. Add tests in `packages/node/test/providers/`
4. Export from `packages/node/src/providers/index.ts`
5. Update documentation

Example provider structure:

```typescript
import type { Provider, ProviderConfig } from "./interface.js";

export interface MyProviderConfig extends ProviderConfig {
  // Provider-specific config
}

export function createMyProvider(config: MyProviderConfig): Provider {
  return {
    name: "myprovider",

    async createPayment(input) {
      // Implementation
    },

    verifyWebhookSignature(ctx) {
      // Implementation
    },

    async parseWebhook(ctx) {
      // Implementation
    },
  };
}
```

## Coding Standards

- Use TypeScript with strict mode
- Follow existing code style (enforced by ESLint/Prettier)
- Write tests for new functionality
- Document public APIs with JSDoc comments
- Keep changes focused and atomic

## Commit Messages

Use clear, descriptive commit messages:

- `feat: add Paytm provider adapter`
- `fix: handle timeout in webhook handler`
- `docs: update README with new examples`
- `test: add tests for idempotency key generation`

## Licensing

By contributing, you agree that your contributions will be licensed under the Apache 2.0 License.

## Questions?

Open an issue or reach out to the maintainers.
