# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | :white_check_mark: |

## Reporting a Vulnerability

If you discover a security vulnerability in i402, please report it responsibly:

1. **Do not** open a public GitHub issue
2. Email security concerns to the maintainers (contact information in package.json)
3. Include:
   - Description of the vulnerability
   - Steps to reproduce
   - Potential impact
   - Any suggested fixes

We will acknowledge receipt within 48 hours and provide a detailed response within 7 days.

## Security Considerations

### Webhook Verification

Always verify webhook signatures before processing payment notifications. Each provider has its own signature scheme:

- **Razorpay**: HMAC-SHA256 in `X-Razorpay-Signature`
- **Cashfree**: HMAC-SHA256 in `X-Cf-Signature`

### Key Management

- Rotate signing keys regularly
- Store private keys securely (environment variables, secret managers)
- Publish public keys via JWKS for verification

### Replay Prevention

- Use idempotency keys to prevent duplicate payments
- Cache processed webhooks for the timeout period
- Validate requirement expiry before accepting payments

### Transport Security

- All callbacks and webhooks must use HTTPS
- Verify TLS certificates in production
- Do not disable certificate verification

## Best Practices

1. **Environment Variables**: Never commit API keys or secrets
2. **Logging**: Avoid logging sensitive payment data
3. **Validation**: Always validate and sanitize inputs
4. **Updates**: Keep dependencies updated for security patches
