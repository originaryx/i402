import express from "express";
import {
  buildI402Requirement,
  generateKeyPair,
  generateIdempotencyKey,
  exportJWKS,
  I402_VERSION,
  type I402Requirement,
  type I402Receipt,
  type I402KeyPair,
} from "@i402/core";
import {
  i402Middleware,
  rawBodyMiddleware,
  createWebhookHandler,
  createProviderRegistry,
  createMockProvider,
  createInMemoryReplayCache,
  type I402Request,
  type I402Response,
  type WebhookStorage,
  type KeyPairProvider,
  type WebhookContext,
} from "@i402/node";

const PORT = process.env.PORT ?? 3000;
const BASE_URL = process.env.BASE_URL ?? `http://localhost:${PORT}`;

// =============================================================================
// DEMO STORAGE - Replace with your database in production
// =============================================================================
// This example uses in-memory Maps for simplicity. In production:
// - Use a persistent database (PostgreSQL, MongoDB, etc.)
// - Store requirements with their creation timestamps for expiry checks
// - Index receipts by requirementId for quick lookups
// - See README.md "Production Integration" section for examples
// =============================================================================
const requirements = new Map<string, I402Requirement>();
const receipts = new Map<string, I402Receipt>();
let serverKeyPair: I402KeyPair;

// =============================================================================
// KEY MANAGEMENT - In production, load from secure storage
// =============================================================================
// This generates an ephemeral key on each restart. In production:
// - Store private key in a secrets manager (AWS Secrets Manager, Vault, etc.)
// - Use importKeyPair() to load from environment/secrets
// - Rotate keys periodically and publish old keys in JWKS during transition
// - See docs/keys-and-jwks.md for detailed guidance
// =============================================================================
async function initKeyPair() {
  serverKeyPair = await generateKeyPair("i402-demo-key");
  console.log("Server key pair initialized");
}

// Storage adapter
const storage: WebhookStorage = {
  async findRequirement(correlationId: string) {
    return requirements.get(correlationId) ?? null;
  },
  async saveReceipt(receipt: I402Receipt) {
    receipts.set(receipt.id, receipt);
    console.log(`Receipt saved: ${receipt.id}`);
  },
  async markRequirementFulfilled(requirementId: string, receipt: I402Receipt) {
    console.log(`Requirement ${requirementId} fulfilled with receipt ${receipt.id}`);
  },
};

// Key pair provider
const keyPairProvider: KeyPairProvider = {
  async getKeyPair() {
    return serverKeyPair;
  },
  getIssuer() {
    return "i402-demo-server";
  },
};

// =============================================================================
// PROVIDER SETUP - Add real providers for production
// =============================================================================
// This demo uses mock provider. For production, register real providers:
// providerRegistry.register(createRazorpayProvider({ ... }));
// providerRegistry.register(createCashfreeProvider({ ... }));
// =============================================================================
const providerRegistry = createProviderRegistry();
providerRegistry.register(createMockProvider());

// =============================================================================
// WEBHOOK HANDLER CONFIGURATION
// =============================================================================
// The replay cache prevents duplicate webhook processing. For production:
// - Use Redis or another distributed cache for multi-instance deployments
// - See README.md "Production Integration" section for Redis example
// =============================================================================
const handleWebhook = createWebhookHandler({
  providers: providerRegistry,
  storage,
  keyPairProvider,
  replayCache: createInMemoryReplayCache(), // Use Redis in production
  logger: {
    debug: (msg, data) => console.log(`[DEBUG] ${msg}`, data ?? ""),
    info: (msg, data) => console.log(`[INFO] ${msg}`, data ?? ""),
    warn: (msg, data) => console.warn(`[WARN] ${msg}`, data ?? ""),
    error: (msg, data) => console.error(`[ERROR] ${msg}`, data ?? ""),
  },
});

const app = express();

// Parse JSON for regular routes
app.use(express.json());

// Apply i402 middleware
app.use(i402Middleware());

// Health check
app.get("/health", (_req, res) => {
  res.json({ status: "ok", providers: providerRegistry.list() });
});

// =============================================================================
// DISCOVERY ENDPOINTS
// =============================================================================
// These well-known endpoints allow clients to discover i402 capabilities
// =============================================================================

// i402 discovery document
app.get("/.well-known/i402.json", (_req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.json({
    version: I402_VERSION,
    providers: providerRegistry.list(),
    schemes: ["i402:upi", "i402:inr"],
    callback: `${BASE_URL}/i402/webhook`,
    jwksUri: `${BASE_URL}/.well-known/jwks.json`,
  });
});

// JWKS endpoint for signature verification
app.get("/.well-known/jwks.json", (_req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.json(exportJWKS([serverKeyPair]));
});

// Protected endpoint - returns 402 if no valid proof
app.get("/api/report", (req, res) => {
  const i402Req = req as I402Request;
  const i402Res = res as I402Response;

  // Check for valid proof
  if (i402Req.i402Proof) {
    // Verify the proof matches a valid receipt
    const receipt = [...receipts.values()].find(
      (r) => r.proof.requirementId === i402Req.i402Proof?.requirementId
    );

    if (receipt) {
      console.log(`Access granted with receipt: ${receipt.id}`);
      res.json({
        success: true,
        data: {
          report: "Premium Analytics Report",
          generatedAt: new Date().toISOString(),
          metrics: {
            users: 12345,
            revenue: 98765,
            growth: "15%",
          },
        },
      });
      return;
    }
  }

  // No valid proof - create requirement and return 402
  const requirement = buildI402Requirement({
    amountPaise: 50000, // ₹500
    resource: "/api/report",
    payTo: "demo_merchant",
    callback: `${BASE_URL}/i402/webhook`,
    description: "Premium Analytics Report",
    provider: "mock",
    metadata: {
      purpose: "api_access",
    },
  });

  // Store requirement
  requirements.set(requirement.id, requirement);
  console.log(`Created requirement: ${requirement.id}`);

  // Return 402 with requirement
  i402Res.i402PaymentRequired([requirement]);
});

// Webhook endpoint for payment notifications
app.post("/i402/webhook", rawBodyMiddleware(), async (req, res) => {
  const ctx: WebhookContext = {
    rawBody: (req as any).rawBody ?? JSON.stringify(req.body),
    headers: req.headers as Record<string, string>,
    path: req.path,
  };

  const result = await handleWebhook(ctx);

  if (result.success) {
    res.json({
      success: true,
      receiptId: result.receipt?.id,
    });
  } else {
    res.status(400).json({
      success: false,
      error: result.error,
    });
  }
});

// Manual payment simulation endpoint (for demo purposes)
app.post("/demo/pay/:requirementId", async (req, res) => {
  const { requirementId } = req.params;
  const requirement = requirements.get(requirementId);

  if (!requirement) {
    res.status(404).json({ error: "Requirement not found" });
    return;
  }

  // Simulate webhook from payment provider
  const mockWebhookBody = {
    event: "payment.captured",
    payment: {
      requirementId,
      orderId: requirementId,
      providerPaymentId: `mock_pay_${Date.now()}`,
      status: "captured",
      amountPaid: requirement.maxAmountRequired,
      paidAt: new Date().toISOString(),
      idempotencyKey: await generateIdempotencyKey({
        requirementId,
        payTo: requirement.payTo,
        amount: requirement.maxAmountRequired,
      }),
      method: "upi",
      vpa: "user@upi",
    },
  };

  const ctx: WebhookContext = {
    rawBody: JSON.stringify(mockWebhookBody),
    headers: { "content-type": "application/json" },
    path: "/i402/webhook",
  };

  const result = await handleWebhook(ctx);

  if (result.success && result.receipt) {
    res.json({
      success: true,
      message: "Payment simulated successfully",
      receipt: result.receipt,
      proofForHeader: Buffer.from(JSON.stringify(result.proof)).toString("base64url"),
    });
  } else {
    res.status(400).json({
      success: false,
      error: result.error,
    });
  }
});

// Start server
async function start() {
  await initKeyPair();

  app.listen(PORT, () => {
    console.log(`\ni402 Demo Server running at ${BASE_URL}`);
    console.log(`\nEndpoints:`);
    console.log(`  GET  /health                  - Health check`);
    console.log(`  GET  /.well-known/i402.json   - i402 discovery document`);
    console.log(`  GET  /.well-known/jwks.json   - JWKS for signature verification`);
    console.log(`  GET  /api/report              - Protected endpoint (returns 402)`);
    console.log(`  POST /i402/webhook            - Webhook for payment notifications`);
    console.log(`  POST /demo/pay/:id            - Simulate payment (for demo)\n`);
    console.log(`Try: curl ${BASE_URL}/api/report\n`);
  });
}

start().catch(console.error);
