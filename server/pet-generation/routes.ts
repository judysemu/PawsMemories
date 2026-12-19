import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import type mysql from "mysql2/promise";
import type { AuthedRequest } from "../../auth";
import { PetGlbService, type PetGlbServiceDeps } from "./service";
import { PetGenerationError } from "./provider";
import {
  canonicalHash,
  CreatePetGlbOrderSchema,
  FACIAL_RIG_POLICY,
  FullOrderRetrySchema,
  meshProfilePolicy,
  ReferenceSubmissionSchema,
  rigGenerationAvailability,
  StageApprovalSchema,
  StageKindSchema,
  StageRejectionSchema,
  StageRetrySchema,
} from "./contracts";
import { PET_GLB_STAGE_PRICES } from "../../src/pricing";
import {
  assertPetGlbConfigurationSupported,
  petGlbProductCapabilities,
} from "./capabilities";

function phoneOf(req: Request): string | null {
  return (req as AuthedRequest).user?.phone || null;
}

function fail(res: Response, err: unknown) {
  if (err instanceof PetGenerationError) {
    const status =
      err.code === "ORDER_NOT_FOUND" || err.code === "JOB_NOT_FOUND" ? 404 :
      err.code === "FORBIDDEN" || err.code === "NOT_OPERATOR" || err.code === "OPERATOR_ROLE_UNCONFIGURED" ? 403 :
      err.code === "INSUFFICIENT_CREDITS" ? 402 :
      err.code === "ILLEGAL_TRANSITION" || err.code === "CONCURRENT_TRANSITION" ||
      err.code === "ALREADY_DELIVERED" || err.code === "APPROVAL_REJECTED" ||
      err.code === "STALE_STAGE" || err.code === "IDEMPOTENCY_CONFLICT" ||
      err.code === "STAGE_NOT_APPROVABLE" ? 409 :
      400;
    return res.status(status).json({ error: err.code, message: err.message });
  }
  console.error("[pet-generation] unhandled:", err);
  return res.status(500).json({ error: "INTERNAL_ERROR" });
}

export function createPetGenerationRouter(deps: PetGlbServiceDeps): Router {
  const router = Router();
  const service = new PetGlbService(deps);

  const writeLimiter = rateLimit({
    windowMs: 60_000, max: 10, standardHeaders: true, legacyHeaders: false,
    message: { error: "RATE_LIMITED" },
  });
  const pollLimiter = rateLimit({
    windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false,
    message: { error: "RATE_LIMITED" },
  });

  // ── Product / quote ───────────────────────────────────────────────────────
  router.get("/product", (_req, res) => {
    const rigGeneration = rigGenerationAvailability();
    const capabilities = petGlbProductCapabilities();
    res.json({
      sku: "CUSTOM_RIGGED_PET_GLB_V1",
      name: "Custom 3D Model",
      deliverables: ["Fur Bin GLB", "measured mesh report", "secure private download"],
      customerModelApprovalRequired: true,
      operatorApprovalRequired: false,
      prices: {
        base: PET_GLB_STAGE_PRICES.BASE,
        texture: capabilities.texture.priceCredits,
        rig: PET_GLB_STAGE_PRICES.RIG,
        currency: "PupCoins",
      },
      providerId: capabilities.providerId,
      textureGeneration: capabilities.texture,
      meshProfiles: {
        hd: meshProfilePolicy("hd"),
        smart_mesh: meshProfilePolicy("smart_mesh"),
      },
      subjectProfiles: capabilities.subjectProfiles,
      facialRig: FACIAL_RIG_POLICY,
      rigGeneration,
      styleDirection: {
        available: capabilities.texture.styleDirectionAvailable,
        stage: capabilities.texture.styleDirectionAvailable ? "texture" : null,
        maxCharacters: 400,
        presets: ["reference-faithful", "soft-stylized", "toy-collectible", "studio-realistic"],
      },
      referenceRequirements: {
        requiredSourceUploads: 1,
        optionalSourceAngles: [],
        requiredViewKinds: capabilities.reference.requiredViewKinds,
        generatedForApproval: capabilities.reference.generatedForApproval,
        canRegenerate: capabilities.reference.canRegenerate,
        guidance: [
          "Upload one clear, full-body pet photo.",
          ...(capabilities.reference.generatedForApproval.length
            ? [
                "Pawsome3D generates the left, right, and rear views before model building.",
                "Approve the views or request one free remake.",
              ]
            : ["Approve the exact uploaded front photo before model building."]),
          "Avoid filters and motion blur.",
          "Include clear views of distinctive markings.",
          "Measurements improve scale confidence.",
          "Generated GLB versions are saved automatically in your Fur Bin.",
          "Use Retry full build or Delete from Fur Bin after generation.",
        ],
      },
    });
  });

  // ── Order lifecycle ───────────────────────────────────────────────────────
  router.post("/orders", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    const parsed = CreatePetGlbOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "INVALID_CONFIGURATION",
        issues: parsed.error.issues.map((issue) => ({ path: issue.path, message: issue.message })),
      });
    }
    try {
      const configuration = {
        meshProfile: parsed.data.meshProfile,
        subjectProfile: parsed.data.subjectProfile,
        includeTexture: parsed.data.includeTexture,
        includeRig: parsed.data.includeRig,
        textureQuality: parsed.data.textureQuality,
        styleDirection: parsed.data.styleDirection || null,
      };
      assertPetGlbConfigurationSupported(configuration);
      if (parsed.data.includeRig && !rigGenerationAvailability().available) {
        return res.status(503).json({
          error: "RIG_GENERATION_DISABLED",
          message: rigGenerationAvailability().reason,
        });
      }
      res.json(await service.createConfiguredOrder(phone, configuration));
    } catch (err) { fail(res, err); }
  });

  router.get("/orders", pollLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    try {
      res.json(await service.listOrderViews(phone, Number(req.query.limit || 20)));
    } catch (err) { fail(res, err); }
  });

  // Credits-only payment: charge the reserved credits and advance the order.
  // No Stripe session — this SKU is paid from the wallet the credit-purchase
  // flow already funds.
  router.post("/orders/:orderUuid/pay", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    try {
      res.json(await service.payWithCredits(req.params.orderUuid, phone));
    } catch (err) { fail(res, err); }
  });

  router.get("/orders/:orderUuid", pollLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    try {
      res.json(await service.getOrderView(req.params.orderUuid, phone));
    } catch (err) { fail(res, err); }
  });

  router.post("/orders/:orderUuid/retry-full", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    const parsed = FullOrderRetrySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "INVALID_RETRY" });
    try {
      res.status(201).json(await service.retryFullOrder(req.params.orderUuid, phone, parsed.data.idempotencyKey));
    } catch (err) { fail(res, err); }
  });

  router.get("/orders/:orderUuid/references/:field", async(req,res)=>{
    const phone=phoneOf(req);
    if(!phone)return res.sendStatus(401);
    try{
      const image=await service.downloadReference(req.params.orderUuid,phone,req.params.field);
      if(!image)return res.sendStatus(404);
      res.set("Cache-Control","private, no-store").type(image.mime).send(image.bytes);
    }catch(err){fail(res,err)}
  });

  router.post("/orders/:orderUuid/references", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    const parsed = ReferenceSubmissionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "INCOMPLETE_REFERENCES",
        issues: parsed.error.issues.map((issue) => ({ path: issue.path, message: issue.message })),
      });
    }
    try {
      res.json(await service.submitReferenceManifest(
        req.params.orderUuid,
        phone,
        parsed.data.references,
        parsed.data.referenceSessionUuid,
      ));
    } catch (err) { fail(res, err); }
  });

  // Reference approval remains the single decision that can queue the first
  // paid model stage. The legacy generate endpoint cannot bypass that gate.
  router.post("/orders/:orderUuid/generate", writeLimiter, async (req, res) => {
    if (!phoneOf(req)) return res.status(401).json({ error: "UNAUTHORIZED" });
    res.status(409).json({
      error: "GATED_FLOW_REQUIRED",
      message: "Save and approve the generated reference set before starting the model build.",
    });
  });

  /**
   * Zod issue paths for a rejected body — field names and codes only, never
   * values. A bare error code tells the operator a request was refused but not
   * which field was wrong, which turns a one-line client bug into an
   * afternoon of guessing at the server.
   */
  const invalidFields = (...results: Array<{ success: boolean; error?: any }>): string[] => {
    const out: string[] = [];
    for (const r of results) {
      if (r.success) continue;
      for (const issue of r.error?.issues ?? []) {
        const at = (issue.path ?? []).join(".") || "(body)";
        out.push(`${at}: ${issue.code}`);
      }
    }
    return out;
  };

  router.post("/orders/:orderUuid/stages/:stage/approve", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    const stage = StageKindSchema.safeParse(req.params.stage);
    const parsed = StageApprovalSchema.safeParse(req.body);
    if (!stage.success || !parsed.success) {
      return res.status(400).json({
        error: "INVALID_STAGE_APPROVAL",
        fields: invalidFields(stage, parsed),
      });
    }
    try {
      const view = await service.getOrderView(req.params.orderUuid, phone);
      if (view.currentStage?.stage !== stage.data) {
        return res.status(409).json({ error: "STALE_STAGE" });
      }
      res.json(await service.approveCustomerStage(req.params.orderUuid, phone, {
        idempotencyKey: parsed.data.idempotencyKey,
        attemptUuid: parsed.data.attemptUuid,
        artifactSha256: parsed.data.artifactSha256,
        assetVersionId: parsed.data.assetVersionId ?? null,
        reportSha256: parsed.data.reportSha256 ?? null,
        approvalHash: canonicalHash({ orderUuid: req.params.orderUuid, stage: stage.data, ...parsed.data }),
        visualReviewConfirmed: parsed.data.visualReviewConfirmed,
      }));
    } catch (err) { fail(res, err); }
  });

  router.post("/orders/:orderUuid/stages/:stage/reject", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    const stage = StageKindSchema.safeParse(req.params.stage);
    const parsed = StageRejectionSchema.safeParse(req.body);
    if (!stage.success || !parsed.success) {
      return res.status(400).json({
        error: "INVALID_STAGE_REJECTION",
        fields: invalidFields(stage, parsed),
      });
    }
    try {
      const view = await service.getOrderView(req.params.orderUuid, phone);
      if (view.currentStage?.stage !== stage.data) {
        return res.status(409).json({ error: "STALE_STAGE" });
      }
      res.json(await service.rejectCustomerStage(req.params.orderUuid, phone, parsed.data));
    } catch (err) { fail(res, err); }
  });

  router.post("/orders/:orderUuid/stages/:stage/retry", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    const stage = StageKindSchema.safeParse(req.params.stage);
    const parsed = StageRetrySchema.safeParse(req.body);
    if (!stage.success || !parsed.success || stage.data === "reference") {
      return res.status(400).json({ error: "INVALID_STAGE_RETRY" });
    }
    try {
      const view = await service.getOrderView(req.params.orderUuid, phone);
      if (view.currentStage?.stage !== stage.data) {
        return res.status(409).json({ error: "STALE_STAGE" });
      }
      res.json(await service.retryCustomerStage(req.params.orderUuid, phone, parsed.data));
    } catch (err) { fail(res, err); }
  });

  router.post("/orders/:orderUuid/stages/:stage/poll", pollLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    const stage = StageKindSchema.safeParse(req.params.stage);
    if (!stage.success || stage.data === "reference") {
      return res.status(400).json({ error: "INVALID_POLL_STAGE" });
    }
    try {
      res.json(await service.pollCustomerStage(req.params.orderUuid, phone, stage.data));
    } catch (err) { fail(res, err); }
  });

  router.get("/orders/:orderUuid/stages/current/preview", pollLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    try {
      res.json(await service.previewCurrentStage(req.params.orderUuid, phone));
    } catch (err) { fail(res, err); }
  });

  // Legacy poll route is read-compatible but can no longer advance the
  // automatic pipeline.
  router.post("/orders/:orderUuid/poll", pollLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    try {
      const view = await service.getOrderView(req.params.orderUuid, phone);
      if (!view.currentStage || view.currentStage.stage === "reference") {
        return res.json(view);
      }
      res.json(await service.pollCustomerStage(req.params.orderUuid, phone, view.currentStage.stage));
    } catch (err) { fail(res, err); }
  });

  // ── Customer delivery ─────────────────────────────────────────────────────
  router.post("/orders/:orderUuid/download", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    try {
      res.json(await service.deliver(req.params.orderUuid, phone));
    } catch (err) { fail(res, err); }
  });

  // ── Operator surfaces — role-gated, separate from customer review ─────────
  router.get("/operator/queue", async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    try {
      res.json(await service.operatorQueue(phone));
    } catch (err) { fail(res, err); }
  });

  router.get("/operator/orders/:orderUuid/recovery-evidence", pollLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    try {
      if (!deps.isOperator || !(await deps.isOperator(phone))) return res.status(403).json({ error: "NOT_OPERATOR" });
      const order = await service.repository.findByUuid(req.params.orderUuid);
      if (!order) return res.status(404).json({ error: "ORDER_NOT_FOUND" });
      res.json(await service.stageRepository.listRecoveryEvidence(order.id));
    } catch (err) { fail(res, err); }
  });

  router.get("/operator/orders/:orderUuid/preview", pollLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    try {
      res.json(await service.operatorPreview(req.params.orderUuid, phone));
    } catch (err) { fail(res, err); }
  });

  router.post("/operator/orders/:orderUuid/approve", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    const versionId = Number(req.body?.versionId);
    if (!Number.isInteger(versionId) || versionId <= 0) {
      return res.status(400).json({ error: "INVALID_VERSION_ID" });
    }
    try {
      res.json(await service.approve(req.params.orderUuid, phone, versionId, req.body?.note));
    } catch (err) { fail(res, err); }
  });

  router.post("/operator/orders/:orderUuid/repair", writeLimiter, async (req, res) => {
    const phone = phoneOf(req);
    if (!phone) return res.status(401).json({ error: "UNAUTHORIZED" });
    const reason = String(req.body?.reasonCode || "").trim();
    if (!reason) return res.status(400).json({ error: "REASON_REQUIRED" });
    try {
      res.json(await service.requestRepair(req.params.orderUuid, phone, reason));
    } catch (err) { fail(res, err); }
  });

  router.get("/health", (_req, res) => res.json({ ok: true, module: "pet-generation" }));

  return router;
}

/**
 * Webhook handler — mounted OUTSIDE the auth router; Stripe is not a user.
 *
 * The body arrives as raw bytes (express.raw) because signature verification
 * must run over the exact payload Stripe signed — any JSON re-serialisation
 * invalidates it. Only a signature-verified event may mark an order paid.
 */
export function createPetGlbWebhookHandler(deps: PetGlbServiceDeps) {
  const service = new PetGlbService(deps);
  const secret = process.env.PET_GLB_STRIPE_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET || "";
  const apiKey = process.env.STRIPE_SECRET_KEY || "";

  return async (req: Request, res: Response) => {
    const raw = req.body;
    if (!Buffer.isBuffer(raw)) {
      console.error("[pet-glb] webhook body is not raw bytes — check express.raw() mount order");
      return res.status(400).json({ error: "RAW_BODY_REQUIRED" });
    }

    let event: any;
    if (secret && apiKey) {
      const signature = req.headers["stripe-signature"];
      if (typeof signature !== "string" || !signature) {
        return res.status(400).json({ error: "MISSING_SIGNATURE" });
      }
      try {
        const { default: Stripe } = await import("stripe");
        const stripe = new Stripe(apiKey);
        event = stripe.webhooks.constructEvent(raw, signature, secret);
      } catch (err: any) {
        console.error("[pet-glb] webhook signature verification failed:", err.message);
        return res.status(400).json({ error: "INVALID_SIGNATURE" });
      }
    } else {
      // No secret configured => sandbox simulation. Refuse in production so a
      // missing secret can never become an unauthenticated "mark as paid" hole.
      if (process.env.NODE_ENV === "production") {
        return res.status(503).json({ error: "WEBHOOK_SECRET_NOT_CONFIGURED" });
      }
      console.warn("[pet-glb] no webhook secret — accepting UNVERIFIED event (non-production only)");
      try { event = JSON.parse(raw.toString("utf8")); }
      catch { return res.status(400).json({ error: "MALFORMED_EVENT" }); }
    }

    const eventId = String(event?.id || "");
    const eventType = String(event?.type || "");
    const orderUuid = String(event?.data?.object?.metadata?.order_uuid || "");

    if (eventType !== "checkout.session.completed" && eventType !== "payment_intent.succeeded") {
      return res.json({ received: true, ignored: eventType });
    }
    if (!eventId || !orderUuid) return res.status(400).json({ error: "MALFORMED_EVENT" });

    try {
      const result = await service.handlePaymentSucceeded(eventId, eventType, orderUuid);
      res.json({ received: true, duplicate: result === null });
    } catch (err) { fail(res, err); }
  };
}

export type { mysql };
