import type { Request, Response, NextFunction, RequestHandler } from "express";
import {
  signReceipt,
  buildReceiptPayload,
  type I402Requirement,
  type I402Receipt,
  type I402KeyPair,
  type I402PaymentProofPayload,
} from "@i402/core";
import type {
  Provider,
  ProviderRegistry,
  WebhookContext,
  WebhookResult,
} from "./providers/interface.js";
import type { ReplayCache } from "./replay-cache.js";
import type { Logger } from "./logger.js";
import { noopLogger } from "./logger.js";
import { createNoOpReplayCache } from "./replay-cache.js";

/**
 * Storage adapter for requirements and receipts
 */
export interface WebhookStorage {
  /**
   * Look up a requirement by its ID or correlation ID
   */
  findRequirement(correlationId: string): Promise<I402Requirement | null>;

  /**
   * Store a receipt
   */
  saveReceipt(receipt: I402Receipt): Promise<void>;

  /**
   * Optional: Mark a requirement as fulfilled
   */
  markRequirementFulfilled?(requirementId: string, receipt: I402Receipt): Promise<void>;
}

/**
 * Key pair provider for signing receipts
 */
export interface KeyPairProvider {
  /**
   * Get the current key pair for signing
   */
  getKeyPair(): Promise<I402KeyPair>;

  /**
   * Get the issuer identifier
   */
  getIssuer(): string;
}

/**
 * Webhook handler configuration
 */
export interface WebhookHandlerConfig {
  /** Provider registry */
  providers: ProviderRegistry;
  /** Storage adapter */
  storage: WebhookStorage;
  /** Key pair provider for signing receipts */
  keyPairProvider: KeyPairProvider;
  /** Replay cache (optional) */
  replayCache?: ReplayCache;
  /** Logger (optional) */
  logger?: Logger;
  /** Receipt TTL in seconds (default: 300) */
  receiptTtlSeconds?: number;
  /** Custom clock for testing */
  clock?: () => Date;
}

/**
 * Webhook handler result
 */
export interface WebhookHandlerResult {
  /** Whether the webhook was processed successfully */
  success: boolean;
  /** The generated receipt (if successful) */
  receipt?: I402Receipt;
  /** Error message (if failed) */
  error?: string;
  /** The parsed proof (if available) */
  proof?: I402PaymentProofPayload;
}

/**
 * Create a webhook handler function
 *
 * This handles webhook callbacks from payment providers,
 * verifies signatures, generates receipts, and stores them.
 */
export function createWebhookHandler(config: WebhookHandlerConfig) {
  const {
    providers,
    storage,
    keyPairProvider,
    replayCache = createNoOpReplayCache(),
    logger = noopLogger,
    receiptTtlSeconds = 300,
    clock = () => new Date(),
  } = config;

  return async function handleWebhook(ctx: WebhookContext): Promise<WebhookHandlerResult> {
    logger.debug("Processing webhook", { path: ctx.path });

    // Try to determine provider from path or headers
    let provider: Provider | undefined;
    let webhookResult: WebhookResult | null = null;

    // Try each provider until one successfully parses the webhook
    for (const providerName of providers.list()) {
      const p = providers.get(providerName);
      if (!p) continue;

      try {
        webhookResult = await p.parseWebhook(ctx);
        if (webhookResult) {
          provider = p;
          break;
        }
      } catch (error) {
        logger.debug("Provider failed to parse webhook", {
          provider: providerName,
          error: String(error),
        });
      }
    }

    if (!provider || !webhookResult) {
      logger.warn("No provider could parse webhook");
      return {
        success: false,
        error: "No provider could process this webhook",
      };
    }

    const { proof, correlationId, eventType } = webhookResult;

    logger.info("Webhook parsed", {
      provider: provider.name,
      eventType,
      correlationId,
      status: proof.status,
    });

    // Check for replay
    const replayCacheKey = `webhook:${proof.idempotencyKey}`;
    if (await replayCache.has(replayCacheKey)) {
      logger.warn("Replay detected", { idempotencyKey: proof.idempotencyKey });
      return {
        success: false,
        error: "Replay detected",
        proof,
      };
    }

    // Look up the requirement
    const requirement = await storage.findRequirement(correlationId);
    if (!requirement) {
      logger.warn("Requirement not found", { correlationId });
      return {
        success: false,
        error: `Requirement not found for correlation ID: ${correlationId}`,
        proof,
      };
    }

    // Skip receipt generation for failed payments
    if (proof.status === "failed") {
      logger.info("Payment failed, skipping receipt", { correlationId });
      return {
        success: true,
        proof,
      };
    }

    // Generate receipt
    try {
      const keyPair = await keyPairProvider.getKeyPair();
      const issuer = keyPairProvider.getIssuer();

      const receiptPayload = buildReceiptPayload({
        requirement,
        proof,
        issuer,
        ttlSeconds: receiptTtlSeconds,
        issuedAt: clock(),
      });

      const receipt = await signReceipt(receiptPayload, keyPair);

      // Store receipt
      await storage.saveReceipt(receipt);

      // Mark requirement as fulfilled if supported
      if (storage.markRequirementFulfilled) {
        await storage.markRequirementFulfilled(requirement.id, receipt);
      }

      // Add to replay cache
      const ttlMs = (requirement.maxTimeoutSeconds ?? 300) * 1000;
      await replayCache.set(replayCacheKey, { receiptId: receipt.id }, ttlMs);

      logger.info("Receipt generated", {
        receiptId: receipt.id,
        requirementId: requirement.id,
      });

      return {
        success: true,
        receipt,
        proof,
      };
    } catch (error) {
      logger.error("Failed to generate receipt", { error: String(error) });
      return {
        success: false,
        error: `Failed to generate receipt: ${error}`,
        proof,
      };
    }
  };
}

/**
 * Create an Express middleware for handling webhooks
 */
export function createWebhookMiddleware(config: WebhookHandlerConfig): RequestHandler {
  const handler = createWebhookHandler(config);
  const logger = config.logger ?? noopLogger;

  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      // Build webhook context
      const rawBody = (req as any).rawBody ?? JSON.stringify(req.body);
      const ctx: WebhookContext = {
        rawBody,
        headers: req.headers as Record<string, string | string[] | undefined>,
        path: req.path,
      };

      const result = await handler(ctx);

      if (result.success) {
        res.status(200).json({
          success: true,
          receiptId: result.receipt?.id,
        });
      } else {
        res.status(400).json({
          success: false,
          error: result.error,
        });
      }
    } catch (error) {
      logger.error("Webhook middleware error", { error: String(error) });
      next(error);
    }
  };
}
