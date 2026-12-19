import {zipSync} from "three/examples/jsm/libs/fflate.module.js";
import {readSheet} from '../../shared/woodland/blueprint.js';
import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  authedFetch,
  createReferenceSession,
  retryReferenceAttempt,
  startReferenceAttempt,
} from "../api";
import PetModelViewer from "./PetModelViewer";
import { CLAIMED_PHOTO_KEY } from "./ClaimPhoto";
import CreativeDashboard from "./studio/CreativeDashboard";
import {
  liveBuildAction,
  livePreviewIdentity,
  SerializedLiveRefresh,
} from "./pet-model/livePetBuild";

type MeshProfile = "hd" | "smart_mesh";
type SubjectProfile = "pet" | "humanoid";
type TextureQuality = "standard" | "detailed";
type StageKind = "reference" | "base" | "texture" | "rig_check" | "rig";
type RequiredReferenceViewKind = "front" | "left" | "right" | "rear";
type CollarSizeClass = "kitten_toy" | "cat_mini" | "medium_dog" | "large_dog";

interface Product {
  name: string;
  deliverables: string[];
  prices: { base: number; texture: number; rig: number; currency: string };
  providerId: string;
  textureGeneration: {
    includedInBase: boolean;
    separateStageAvailable: boolean;
    defaultSelected: boolean;
    priceCredits: number;
    styleDirectionAvailable: boolean;
    reason: string | null;
  };
  meshProfiles: Record<MeshProfile, {
    faceLimit: number;
    maxTriangles: number;
    modelVersion: string;
  }>;
  facialRig: {
    available: false;
    minimumSuccessRate: number;
    reason: string;
  };
  rigGeneration: {
    available: boolean;
    requestCap: number;
    costCapMicroUsd: number;
    reason: string | null;
  };
  referenceRequirements: {
    requiredSourceUploads: number;
    optionalSourceAngles: string[];
    generatedForApproval: string[];
    requiredViewKinds: RequiredReferenceViewKind[];
    canRegenerate: boolean;
    guidance: string[];
  };
}

interface ValidationReport {
  operatorReady: boolean;
  triangleCount?: number;
  checks: Array<{
    id: string;
    passed: boolean | null;
    detail: string;
  }>;
  reasonCodes: string[];
}

interface StageAttempt {
  attemptUuid: string;
  stage: StageKind;
  attemptNumber: number;
  state: "awaiting_customer_approval" | "queued" | "processing" | "persisting" | "recovery_required" | "approved" | "rejected" | "failed";
  artifactSha256: string | null;
  assetVersionId: number | null;
  validationReport: ValidationReport | null;
  validationReportSha256: string | null;
  capabilityReport: { riggable: boolean; rigType: string | null } | null;
  priceCredits: number;
  creditsDisposition: "none" | "charged" | "refunded";
  rejectionReason: string | null;
  failureCode: string | null;
}

interface Order {
  id?: number;
  orderUuid: string;
  state: string;
  meshProfile: MeshProfile;
  subjectProfile: SubjectProfile;
  includeTexture: boolean;
  includeRig: boolean;
  textureQuality: TextureQuality;
  styleDirection: string | null;
  referenceManifest: Record<string, string> | null;
  creditsReserved: number;
  approvedVersionId: number | null;
  finalCustomerVersionId: number | null;
}

interface OrderView {
  order: Order;
  currentStage: StageAttempt | null;
  progress?: number;
  quote: { base: number; texture: number; rig: number; total: number };
  meshPolicy: { faceLimit: number; maxTriangles: number };
  facialRig: Product["facialRig"];
  referenceSession: { sessionUuid: string; attemptsUsed: number; canRegenerate: boolean } | null;
}

interface GeneratedReferenceView {
  viewKind: "front" | "left" | "right" | "rear" | "front_three_quarter";
  signedUrl: string;
}

const REFERENCE_FIELD_BY_KIND = {
  front: "frontUrl",
  left: "leftUrl",
  right: "rightUrl",
  rear: "rearUrl",
} as const;

export function manifestFromRequiredReferenceViews(
  views: GeneratedReferenceView[],
  requiredViewKinds: RequiredReferenceViewKind[],
): Record<string, string> {
  const byKind = new Map(views.map((item) => [item.viewKind, item.signedUrl]));
  const manifest: Record<string, string> = {};
  for (const kind of requiredViewKinds) {
    const url = byKind.get(kind);
    if (!url) throw new Error(`The prepared reference set is missing its required ${kind} view.`);
    manifest[REFERENCE_FIELD_BY_KIND[kind]] = url;
  }
  return manifest;
}

export interface CollarReadiness {
  ready: boolean;
  blockers: string[];
}

type AuthenticatedFetcher = (input: string, init?: RequestInit) => Promise<Response>;

type CollarBuildResult<T> =
  | { status: "created"; readiness: CollarReadiness; job: T }
  | { status: "unready" | "stale"; readiness: CollarReadiness };

const PUBLIC_COLLAR_READINESS_BLOCKERS = new Set([
  "feature_flag",
  "layer8",
  "pixel_worker",
  "blender_worker",
  "orchestrator",
  "readiness_check_failed",
  "readiness_unconfirmed",
  "readiness_unavailable",
  "readiness_stale",
]);

function unavailableCollarReadiness(blocker = "readiness_unavailable"): CollarReadiness {
  return { ready: false, blockers: [blocker] };
}

export async function fetchCollarReadiness(
  fetcher: AuthenticatedFetcher = authedFetch,
): Promise<CollarReadiness> {
  try {
    const response = await fetcher("/api/spatial-generator/health");
    const body = await response.json().catch(() => ({}));
    const blockers = Array.isArray(body?.blockers)
      ? body.blockers.filter(
        (item: unknown): item is string =>
          typeof item === "string" && PUBLIC_COLLAR_READINESS_BLOCKERS.has(item),
      )
      : [];
    const ready = response.ok
      && body?.ready === true
      && body?.featureEnabled === true
      && body?.layer8Configured === true
      && body?.pixelWorkerOnline === true
      && body?.blenderWorkerHealthy === true
      && body?.orchestratorReady === true
      && blockers.length === 0;
    return ready
      ? { ready: true, blockers: [] }
      : { ready: false, blockers: blockers.length > 0 ? blockers : ["readiness_unavailable"] };
  } catch {
    return unavailableCollarReadiness();
  }
}

export async function runReadyCollarBuild<T>(
  submit: () => Promise<T>,
  fetcher: AuthenticatedFetcher = authedFetch,
): Promise<CollarBuildResult<T>> {
  const readiness = await fetchCollarReadiness(fetcher);
  if (!readiness.ready) return { status: "unready", readiness };

  try {
    return { status: "created", readiness, job: await submit() };
  } catch (cause) {
    const error = cause as { status?: unknown; code?: unknown } | null;
    if (error?.status === 503 || error?.code === "SPATIAL_PIPELINE_NOT_READY") {
      return {
        status: "stale",
        readiness: unavailableCollarReadiness("readiness_stale"),
      };
    }
    throw cause;
  }
}

const REFERENCE_FIELDS = [
  ["frontUrl", "Front"],
  ["leftUrl", "Left side"],
  ["rearUrl", "Rear"],
  ["rightUrl", "Right side"],
] as const;

const UPLOAD_FIELDS = [
  ["frontUrl", "Front photo"],
] as const;

const STYLE_PRESETS = [
  { id: "reference", label: "Reference-faithful", text: "" },
  { id: "soft", label: "Soft stylized", text: "Soft stylized finish while preserving the reference colors and markings." },
  { id: "toy", label: "Toy collectible", text: "Premium collectible toy finish with clean color separation and soft material response." },
  { id: "studio", label: "Studio realistic", text: "Studio-realistic fur and material finish faithful to the reference photography." },
] as const;

const STAGE_LABELS: Record<StageKind, string> = {
  reference: "Reference photo review",
  base: "Blank base mesh",
  texture: "Texture",
  rig_check: "Body-rig readiness",
  rig: "Animation-ready body rig",
};

function idempotencyKey(): string {
  return crypto.randomUUID();
}

async function requestJson(path: string, init?: RequestInit): Promise<any> {
  const response = await authedFetch(path, init);
  const text = await response.text();
  let body: any = {};
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`Server returned an unreadable response (${response.status}).`);
  }
  if (!response.ok) {
    const error = new Error(body?.message || body?.error || "Request failed.") as Error & {
      status?: number;
      code?: string;
    };
    error.status = response.status;
    if (typeof body?.error === "string") error.code = body.error;
    throw error;
  }
  return body;
}

export default function PetModelStudio() {
  const [product, setProduct] = useState<Product | null>(null);
  const [view, setView] = useState<OrderView | null>(null);
  const [recentOrders, setRecentOrders] = useState<OrderView[]>([]);
  const [meshProfile, setMeshProfile] = useState<MeshProfile>("hd");
  const [subjectProfile, setSubjectProfile] = useState<SubjectProfile>("pet");
  const [includeTexture, setIncludeTexture] = useState(false);
  const [includeRig, setIncludeRig] = useState(false);
  const [textureQuality, setTextureQuality] = useState<TextureQuality>("standard");
  const [stylePreset, setStylePreset] = useState("reference");
  const [styleDirection, setStyleDirection] = useState("");
  const [collarSizeClass, setCollarSizeClass] = useState<CollarSizeClass>("medium_dog");
  const [neckCircumferenceMm, setNeckCircumferenceMm] = useState(400);
  const [collarWidthMm, setCollarWidthMm] = useState(25);
  const [collarClearanceMm, setCollarClearanceMm] = useState(10);
  const [collarColor, setCollarColor] = useState("#2563eb");
  const [collarJob, setCollarJob] = useState<{ jobUuid?: string; state?: string } | null>(null);
  const [collarReadiness, setCollarReadiness] = useState<CollarReadiness | null>(null);
  const [sheetOriginal,setSheetOriginal]=useState('');
  const [references, setReferences] = useState<Record<string, string>>({});
  const [referenceSessionUuid, setReferenceSessionUuid] = useState<string | null>(null);

  // A photo claimed from an X DM arrives here already chosen. Filling the front
  // slot is the whole handoff -- everything after it is the normal flow, so the
  // finish choice, the PupCoin reservation, and the view approval are all still
  // ahead of the customer exactly as if they had picked the file themselves.
  useEffect(() => {
    let claimed: string | null = null;
    try {
      claimed = sessionStorage.getItem(CLAIMED_PHOTO_KEY);
    } catch {
      return;
    }
    if (!claimed) return;
    // Read once. A refresh should not silently resurrect a photo the customer
    // has since removed.
    try {
      sessionStorage.removeItem(CLAIMED_PHOTO_KEY);
    } catch {
      // Nothing further to do if storage is unavailable.
    }
    const photo = claimed;
    setReferences((current) => (current.frontUrl ? current : { frontUrl: photo }));
  }, []);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [rigReviewConfirmed, setRigReviewConfirmed] = useState(false);
  // MG-5: the live P0 from the production sweep — the preview stayed blank but
  // the customer could still approve (and pay for) the stage. Approval is now
  // bound to <model-viewer> actually having fetched and parsed the GLB.
  const [viewerLoaded, setViewerLoaded] = useState(false);
  const [viewerFailed, setViewerFailed] = useState(false);
  const handleViewerLoadState = useCallback(
    (state: { loaded: boolean; failed: boolean; thumbnail: boolean }) => {
      setViewerLoaded((current) => (current === state.loaded ? current : state.loaded));
      setViewerFailed((current) => (current === state.failed ? current : state.failed));
    },
    [],
  );
  const [busy, setBusy] = useState(false);
  const [generationMessage, setGenerationMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [autoRefreshPaused, setAutoRefreshPaused] = useState(false);
  const downloadRequestIdRef = useRef(0);
  const liveRefreshRef = useRef(new SerializedLiveRefresh());
  const previewRequestIdRef = useRef(0);
  const startInFlightRef = useRef(false);
  const downloadIdentity = view
    ? `${view.order.orderUuid}:${view.order.approvedVersionId ?? "none"}`
    : "none";
  const activeDownloadIdentityRef = useRef(downloadIdentity);
  activeDownloadIdentityRef.current = downloadIdentity;

  useEffect(() => {
    Promise.all([
      authedFetch("/api/pet-glb/product"),
      authedFetch("/api/pet-glb/orders?limit=12"),
    ])
      .then(async ([productResponse, ordersResponse]) => {
        const productBody = await productResponse.json();
        if (!productResponse.ok) throw new Error(productBody?.message || "Model generator is unavailable.");
        const nextProduct = productBody as Product;
        setProduct(nextProduct);
        setIncludeTexture(nextProduct.textureGeneration.defaultSelected);
        setIncludeRig(nextProduct.rigGeneration.available);
        if (ordersResponse.ok) {
          const orders = await ordersResponse.json() as OrderView[];
          setRecentOrders(orders);
          const requestedOrder = new URLSearchParams(window.location.search).get("order");
          const requestedView = requestedOrder
            ? orders.find((candidate) => candidate.order.orderUuid === requestedOrder)
            : undefined;
          if (requestedView) {
            setView(requestedView);
            if (requestedView.order.referenceManifest) setReferences(requestedView.order.referenceManifest);
            setReferenceSessionUuid(requestedView.referenceSession?.sessionUuid || null);
          }
        }
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Model generator is unavailable."));
  }, []);

  useEffect(() => {
    setPreviewUrl(null);
    setRejectionReason("");
    setRigReviewConfirmed(false);
  }, [view?.currentStage?.attemptUuid]);

  useEffect(() => {
    // A signed URL belongs to one exact order/version. Changing either
    // invalidates both the visible link and any response still in flight.
    downloadRequestIdRef.current += 1;
    setDownloadUrl(null);
  }, [downloadIdentity]);

  useEffect(() => {
    if (!view?.order.approvedVersionId) {
      setCollarReadiness(null);
      return;
    }
    let cancelled = false;
    setCollarReadiness(null);
    fetchCollarReadiness()
      .then((readiness) => {
        if (cancelled) return;
        setCollarReadiness(readiness);
      })
      .catch(() => {
        if (!cancelled) setCollarReadiness({ ready: false, blockers: ["readiness_unavailable"] });
      });
    return () => {
      cancelled = true;
    };
  }, [view?.order.approvedVersionId]);

  useEffect(() => {
    if (!includeTexture) {
      setStylePreset("reference");
      setStyleDirection("");
    }
  }, [includeTexture]);

  const call = useCallback(async (path: string, init?: RequestInit) => {
    setBusy(true);
    setError(null);
    try {
      return await requestJson(path, init);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Request failed.";
      setError(message);
      throw cause;
    } finally {
      setBusy(false);
    }
  }, []);

  const selectedStyle = includeTexture && product?.textureGeneration.styleDirectionAvailable
    ? sheetOriginal ? "Miniature golf. Preserve the single course, materials and landmarks as shown. Omit lettering and diagrams." : styleDirection.trim() || STYLE_PRESETS.find((preset) => preset.id === stylePreset)?.text || ""
    : "";

  const effectiveRig = includeRig && !sheetOriginal;
  const total = useMemo(() => {
    if (!product) return 0;
    return product.prices.base
      + (includeTexture ? product.prices.texture : 0)
      + (effectiveRig ? product.prices.rig : 0);
  }, [product, includeTexture, effectiveRig]);

  const selectOrder = useCallback((next: OrderView) => {
    const nextIdentity = `${next.order.orderUuid}:${next.order.approvedVersionId ?? "none"}`;
    activeDownloadIdentityRef.current = nextIdentity;
    downloadRequestIdRef.current += 1;
    setDownloadUrl(null);
    setView(next);
    if (next.order.referenceManifest) {
      setReferences(next.order.referenceManifest);
    }
    setReferenceSessionUuid(next.referenceSession?.sessionUuid || null);
  }, []);

  const applyView = useCallback((next: OrderView) => {
    selectOrder(next);
    setRecentOrders((current) => [
      next,
      ...current.filter((item) => item.order.orderUuid !== next.order.orderUuid),
    ]);
  }, [selectOrder]);

  useEffect(() => {
    setAutoRefreshPaused(false);
  }, [view?.order.orderUuid, view?.currentStage?.attemptUuid]);

  useEffect(() => {
    const orderUuid = view?.order.orderUuid;
    if (!orderUuid || autoRefreshPaused) return;
    const runner = liveRefreshRef.current;
    runner.select(orderUuid);
    const action = liveBuildAction(view);
    if (action === "stop") return;

    let cancelled = false;
    let timer: number | undefined;
    const refresh = async () => {
      const next = await runner.run(orderUuid, async () => {
        const currentAction = liveBuildAction(view);
        const stage = view.currentStage;
        if (currentAction === "poll" && stage && stage.stage !== "reference") {
          return await requestJson(`/api/pet-glb/orders/${orderUuid}/stages/${stage.stage}/poll`, { method: "POST" }) as OrderView;
        }
        return await requestJson(`/api/pet-glb/orders/${orderUuid}`) as OrderView;
      }).catch((cause) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Could not refresh this build.");
          setAutoRefreshPaused(true);
        }
        return undefined;
      });
      if (!cancelled && next) applyView(next);
    };

    timer = window.setTimeout(() => void refresh(), 900);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [applyView, autoRefreshPaused, view]);

  const previewIdentity = livePreviewIdentity(view);
  useEffect(() => {
    const orderUuid = view?.order.orderUuid;
    const stage = view?.currentStage;
    if (!orderUuid || !stage || stage.stage === "reference") return;
    const requestId = ++previewRequestIdRef.current;
    requestJson(`/api/pet-glb/orders/${orderUuid}/stages/current/preview`)
      .then((body) => {
        if (requestId === previewRequestIdRef.current && Number(body.versionId) > 0) {
          setPreviewUrl(String(body.url));
        }
      })
      .catch((cause) => {
        if (requestId === previewRequestIdRef.current) {
          setError(cause instanceof Error ? cause.message : "The live model preview could not be refreshed.");
        }
      });
    return () => {
      if (requestId === previewRequestIdRef.current) previewRequestIdRef.current += 1;
    };
  }, [previewIdentity, view?.currentStage?.stage, view?.order.orderUuid]);

  const [draft,setDraft]=useState<{id:string;images:Record<string,string>}|null>(null);
  const draftId=view?.order.orderUuid||"new";
  const editing=draft?.id===draftId;
  const images=editing?draft.images:(view?.order.referenceManifest||references);
  const complete=REFERENCE_FIELDS.every(([key])=>Boolean(images[key]));
  function changeAngle(key:string,value:string){
    setDraft({id:draftId,images:{...images,[key]:value}});
  }
  async function angleBlob(key:string){
    const src=images[key];
    if(!src)throw Error("Replace the missing view first.");
    if(src.startsWith("data:"))return (await fetch(src)).blob();
    if(!view)throw Error("Select a local photo.");
    const r=await authedFetch("/api/pet-glb/orders/"+view.order.orderUuid+"/references/"+key);
    if(!r.ok||!r.headers.get("Content-Type")?.startsWith("image/"))throw Error("Could not load the saved view. Replace it with a local image or refresh the order.");
    return r.blob();
  }
  async function downloadAngles(only?:string){
    setBusy(true);setError(null);
    try{
      const files:Record<string,Uint8Array>={};
      let blob:Blob|undefined;
      for(const [key] of REFERENCE_FIELDS){
        if(!images[key]||(only&&only!==key))continue;
        blob=await angleBlob(key);
        files[key.replace("Url","")+"."+blob.type.split("/")[1]]=new Uint8Array(await blob.arrayBuffer());
      }
      if(!blob)return;
      const a=document.createElement("a");
      a.href=URL.createObjectURL(only?blob:new Blob([zipSync(files,{level:0}).slice().buffer as ArrayBuffer],{type:"application/zip"}));
      a.download=only?Object.keys(files)[0]:"Pawsome3D-views.zip";
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }catch(e){setError((e as Error).message)}finally{setBusy(false)}
  }
  const start = async () => {
    if (startInFlightRef.current) return;
    startInFlightRef.current = true;
    setBusy(true);
    setError(null);
    setGenerationMessage("Preparing your reference session…");
    try {
      const manual:Record<string,string>={};
      if(editing){
        if(!complete)throw Error("Provide front, left, rear and right views before saving.");
        for(const [key] of REFERENCE_FIELDS){
          const blob=await angleBlob(key);
          manual[key]=await new Promise<string>((resolve,reject)=>{
            const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));
            reader.onerror=()=>reject(Error("Could not read image"));reader.readAsDataURL(blob)
          });
        }
      }
      const sourceImage = editing?manual.frontUrl:references.frontUrl;
      if (!sourceImage) {
        throw new Error("Add one clear pet photo to prepare the model reference.");
      }
      const session = await createReferenceSession(
        "photo",
        undefined,
        subjectProfile,
        sourceImage,
      );
      if(!view)setReferenceSessionUuid(session.sessionUuid);
      const requiredViewKinds = product.referenceRequirements.requiredViewKinds;
      setGenerationMessage(editing?"Preparing your four uploaded views…":product.referenceRequirements.generatedForApproval.length
        ? "Generating left, right, and rear views…"
        : "Preparing your uploaded photo inside Pawsome3D…");
      const generated = await startReferenceAttempt(session.sessionUuid, `views_${crypto.randomUUID()}`,editing?{left:manual.leftUrl,right:manual.rightUrl,rear:manual.rearUrl}:undefined);
      const generatedViews = (generated.session.views || []) as GeneratedReferenceView[];
      const manifestHash = String(generated.session.manifestHash || "");
      if (generatedViews.length !== requiredViewKinds.length || !manifestHash) {
        throw new Error("Reference preparation did not return the selected provider's complete view set.");
      }
      const generatedManifest = manifestFromRequiredReferenceViews(generatedViews, requiredViewKinds);
      setGenerationMessage("Creating your private model build…");
      const created = view || await requestJson("/api/pet-glb/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meshProfile,
          subjectProfile,
          includeTexture,
          includeRig:effectiveRig,
          textureQuality,
          styleDirection: selectedStyle || null,
          facialRig: false,
        }),
      }) as OrderView;
      if(!view&&!editing)applyView(created);
      if(view?.currentStage?.state==="awaiting_customer_approval"){
        await requestJson("/api/pet-glb/orders/"+view.order.orderUuid+"/stages/reference/reject",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({idempotencyKey:idempotencyKey(),attemptUuid:view.currentStage.attemptUuid,reason:"Replacing with manually reviewed views."})
        });
      }
      setGenerationMessage("Saving the generated views for your review…");
      const awaitingApproval = await requestJson(`/api/pet-glb/orders/${created.order.orderUuid}/references`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          references: generatedManifest,
          referenceSessionUuid: session.sessionUuid,
        }),
      }) as OrderView;
      setReferences(generatedManifest as Record<string, string>);
      setDraft(null);applyView(awaitingApproval);
      setGenerationMessage("Review the views, then approve them or request one free remake.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not prepare the model reference.");
      setGenerationMessage(null);
    } finally {
      startInFlightRef.current = false;
      setBusy(false);
    }
  };

  const optimizeReferenceFile = (file: File,detectSheet=true): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the reference photo."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("The reference photo could not be decoded."));
      image.onload = () => {
        const scale = Math.min(1, 2048 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
        if(image.naturalWidth*image.naturalHeight>40000000){reject(new Error("Please resize the image to 40 megapixels or less."));return}
        const sheet=detectSheet?readSheet(image):null;
        const original=canvas.toDataURL("image/jpeg",0.9);
        if(detectSheet)setSheetOriginal(sheet ? original : "");
        if(sheet){

          resolve(sheet.panels.primary.toDataURL("image/jpeg",0.94));
        }else resolve(original);
      };
      image.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });

  const loadReferenceFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void optimizeReferenceFile(file).then((dataUrl) => {
        setReferences({ frontUrl: dataUrl });
        setReferenceSessionUuid(null);
      }).catch((cause) => setError(cause instanceof Error ? cause.message : "Could not read the reference photo."));
    }
    event.target.value = "";
  };

  const removeReference = (key: string) => {
    if(key==="frontUrl")setSheetOriginal("");
    setReferences((current) => {
      const next = { ...current };
      delete next[key];
      return next;
    });
    setGenerationMessage(null);
    setError(null);
  };

  const approveCustomerStage = () => {
    const stage = view?.currentStage;
    if (!view || !stage || stage.state !== "awaiting_customer_approval" || !stage.artifactSha256) return;
    call(`/api/pet-glb/orders/${view.order.orderUuid}/stages/${stage.stage}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: idempotencyKey(),
        attemptUuid: stage.attemptUuid,
        artifactSha256: stage.artifactSha256,
        assetVersionId: stage.assetVersionId,
        reportSha256: stage.validationReportSha256,
        visualReviewConfirmed: stage.stage === "rig" ? rigReviewConfirmed : false,
      }),
    }).then((next) => {
      setGenerationMessage("Approved. Starting the next build stage…");
      applyView(next);
    }).catch(() => {});
  };

  const regenerateReferenceStage = async () => {
    const stage = view?.currentStage;
    if (!view || !stage || stage.stage !== "reference" || stage.state !== "awaiting_customer_approval") return;
    if (!referenceSessionUuid) {
      setError("This older reference set cannot be remade in place. Start a new pet build with the source photo.");
      return;
    }
    setBusy(true);
    setError(null);
    setGenerationMessage("Creating a new reference set…");
    try {
      const retried = await retryReferenceAttempt(
        referenceSessionUuid,
        `retry_${crypto.randomUUID()}`,
        "Generate a new canonical left, right, and rear view set.",
      );
      const generatedViews = (retried.session.views || []) as GeneratedReferenceView[];
      const requiredViewKinds = product.referenceRequirements.requiredViewKinds;
      if (generatedViews.length !== requiredViewKinds.length || !retried.session.manifestHash) {
        throw new Error("The remake did not return the complete reference set.");
      }
      const regeneratedManifest = manifestFromRequiredReferenceViews(generatedViews, requiredViewKinds);
      await requestJson(`/api/pet-glb/orders/${view.order.orderUuid}/stages/reference/reject`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: idempotencyKey(),
          attemptUuid: stage.attemptUuid,
          reason: "Customer requested a new reference-view set.",
        }),
      });
      const awaitingApproval = await requestJson(`/api/pet-glb/orders/${view.order.orderUuid}/references`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          references: regeneratedManifest,
          referenceSessionUuid,
        }),
      }) as OrderView;
      setReferences(regeneratedManifest as Record<string, string>);
      applyView(awaitingApproval);
      setGenerationMessage("Your new reference set is ready. Approve these views to start the model build.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The reference remake could not be completed.");
      setGenerationMessage(null);
    } finally {
      setBusy(false);
    }
  };

  const rejectCustomerStage = () => {
    const stage = view?.currentStage;
    if (!view || !stage || stage.state !== "awaiting_customer_approval") return;
    if (stage.stage === "reference") {
      void regenerateReferenceStage();
      return;
    }
    call(`/api/pet-glb/orders/${view.order.orderUuid}/stages/${stage.stage}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: idempotencyKey(),
        attemptUuid: stage.attemptUuid,
        reason: "Customer requested a remake after reviewing the generated artifact.",
      }),
    }).then(applyView).catch(() => {});
  };

  const retry = () => {
    const stage = view?.currentStage;
    if (!view || !stage || stage.stage === "reference") return;
    call(`/api/pet-glb/orders/${view.order.orderUuid}/stages/${stage.stage}/retry`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: idempotencyKey(),
        attemptUuid: stage.attemptUuid,
      }),
    }).then(applyView).catch(() => {});
  };

  const download = () => {
    if (!view?.order.approvedVersionId) return;
    const orderUuid = view.order.orderUuid;
    const approvedVersionId = view.order.approvedVersionId;
    const identity = `${orderUuid}:${approvedVersionId}`;
    const requestId = ++downloadRequestIdRef.current;
    setDownloadUrl(null);
    call(`/api/pet-glb/orders/${orderUuid}/download`, { method: "POST" })
      .then((body) => {
        if (
          requestId === downloadRequestIdRef.current
          && identity === activeDownloadIdentityRef.current
          && body.versionId === approvedVersionId
        ) {
          setDownloadUrl(body.url);
        }
      })
      .catch(() => {});
  };

  const buildCollar = async () => {
    const targetAssetVersionId = view?.order.approvedVersionId;
    if (!targetAssetVersionId || collarReadiness?.ready !== true) return;
    setCollarReadiness(null);
    try {
      const result = await runReadyCollarBuild(() => call("/api/spatial-generator/collar/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: `collar_${crypto.randomUUID()}`,
          targetAssetVersionId,
          sizeClass: collarSizeClass,
          neckCircumferenceMm,
          strapWidthMm: collarWidthMm,
          clearanceMm: collarClearanceMm,
          strapThicknessMm: 3,
          color: collarColor,
          includeBuckle: true,
          includeDRing: true,
          targetUse: "attachment",
        }),
      }));
      setCollarReadiness(result.readiness);
      if (result.status === "created") setCollarJob(result.job);
    } catch {
      setCollarReadiness({ ready: true, blockers: [] });
    }
  };

  if (!product && !error) return <div className="p-6 text-sm opacity-70">Loading model generator…</div>;
  if (!product) return <div className="p-6 text-sm text-red-500">{error}</div>;

  const stage = view?.currentStage;
  const primaryReferenceReady = Boolean(references.frontUrl?.trim());
  const stageApprovable = Boolean(
    stage
    && stage.stage !== "rig_check"
    && stage.state === "awaiting_customer_approval"
    && stage.artifactSha256
    && stage.validationReport?.operatorReady !== false
  );
  // MG-5: every stage except `reference` is approved against a 3D model, so the
  // model must be visible before approval is offered. The reference stage
  // renders a still-image grid and has no GLB to load.
  const requiresModelPreview = Boolean(stage && stage.stage !== "reference");
  const modelPreviewVisible = Boolean(previewUrl) && viewerLoaded && !viewerFailed;
  const canApprove = !editing && stageApprovable
    && (!requiresModelPreview || modelPreviewVisible)
    && (stage?.stage !== "rig" || rigReviewConfirmed);
  const approvalBlockedReason = !stageApprovable || !requiresModelPreview || modelPreviewVisible
    ? null
    : viewerFailed
      ? "This model could not be loaded in the viewer, so it cannot be approved yet. Try refreshing, or request a remake."
      : "Waiting for the 3D preview to finish loading — approval unlocks once the model is on screen.";
  const selectedStages: StageKind[] = [
    "reference",
    "base",
    ...(view?.order.includeTexture ?? includeTexture ? ["texture" as const] : []),
    ...(view?.order.includeRig ?? effectiveRig ? ["rig_check" as const, "rig" as const] : []),
  ];

  const activeStageIndex = stage ? selectedStages.indexOf(stage.stage) : -1;
  const progressPercent = view
    ? view.order.state === "approved" || view.order.state === "delivered"
      ? 100
      : Math.max(4, Math.round(((Math.max(activeStageIndex, 0) + (view.progress || 0) / 100) / Math.max(selectedStages.length, 1)) * 100))
    : 0;
  const sourcePoster = view?.order.referenceManifest?.frontUrl || references.frontUrl || null;
  const buildActive = Boolean(stage && ["queued", "processing", "persisting", "recovery_required"].includes(stage.state));
  const currentStatus = view
    ? stage
      ? STAGE_LABELS[stage.stage]
      : view.order.state.replaceAll("_", " ")
    : "Ready for a photo";

  return (
    <CreativeDashboard
      title="Build your pet in 3D"
      subtitle="One continuous workspace from photo to Fur Bin"
      metrics={[
        { label: "Stage", value: currentStatus, tone: buildActive ? "active" : view ? "success" : "neutral" },
        { label: "Overall progress", value: view ? String(progressPercent) + "%" : "Not started", tone: buildActive ? "active" : "neutral" },
        // LIVE-3 (2026-08-04 deployment review): this tile was labelled
        // "PupCoins" and sat in a row with "Saved builds", so it read
        // unmistakably as the customer's wallet balance — a shopper holding
        // 10,005 PupCoins saw "88" and could reasonably think their balance had
        // collapsed. It is in fact the quoted cost of the configured build
        // (base 45 + texture 8 + rig 35), or the amount reserved once an order
        // exists. Label it as the cost it is.
        {
          label: view ? "Reserved for this build" : "This build costs",
          value: (view ? view.order.creditsReserved : total) + " PupCoins",
          tone: "neutral",
        },
        { label: "Saved builds", value: recentOrders.length, tone: "neutral" },
      ]}
      left={(
        <div className="space-y-4">
          <section>
            <h2 className="text-xs font-black uppercase tracking-[0.16em] text-on-surface-variant">Your pet</h2>
            <label className="mt-3 flex min-h-24 cursor-pointer items-center justify-center rounded-2xl border-2 border-dashed border-primary/35 bg-primary/5 p-3 text-center">
              <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={loadReferenceFiles} disabled={Boolean(view)||editing||busy} />
              <span className="text-xs"><strong className="block text-sm">Choose one pet photo or Honey Bee blueprint</strong>Full photo or upright 4:3 technical sheet</span>
            </label>
            {sheetOriginal && !view && <div className="mt-2 text-sm">
              Technical sheet detected. Only the main view will be sent. Detail A is a close-up of the same object.
              <img className="w-full object-contain" src={references.frontUrl} alt="Isolated course reference"/>
              <button type="button" disabled={busy} className="underline" onClick={()=>{setReferences({frontUrl:sheetOriginal});setSheetOriginal("")}}>Use original instead</button>
            </div>}
            <div className="mt-2 grid grid-cols-1 gap-1.5">
              {UPLOAD_FIELDS.map(([key, label]) => (
                <div key={key} className="relative aspect-square overflow-hidden rounded-lg border border-outline-variant/30 bg-surface-container">
                  {references[key]
                    ? <img src={references[key]} alt={label} className="h-full w-full object-cover" />
                    : <span className="grid h-full place-items-center px-1 text-center text-[9px] text-on-surface-variant">{key === "frontUrl" ? "Front" : "+"}</span>}
                  {references[key] && !view && <button type="button" onClick={() => removeReference(key)} aria-label={`Remove ${label} image`} className="absolute right-1 top-1 grid h-6 w-6 place-items-center rounded-full bg-black/70 text-white">×</button>}
                </div>
              ))}
            </div>
          </section>

          <section className="border-t border-outline-variant/25 pt-4">
            <h2 className="text-xs font-black uppercase tracking-[0.16em] text-on-surface-variant">Model finish</h2>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["smart_mesh", "hd"] as const).map((profile) => (
                <button key={profile} type="button" disabled={Boolean(view)} onClick={() => setMeshProfile(profile)}
                  className={meshProfile === profile ? "rounded-xl border border-primary bg-primary/10 p-3 text-left text-xs font-black text-primary" : "rounded-xl border border-outline-variant/35 p-3 text-left text-xs font-black"}>
                  {profile === "smart_mesh" ? "SmartMesh" : "HD detail"}
                </button>
              ))}
            </div>
            {product.textureGeneration.separateStageAvailable && (
              <label className="mt-3 flex items-start gap-3 rounded-xl border border-outline-variant/30 p-3 text-xs">
                <input type="checkbox" checked={includeTexture} disabled={Boolean(view)} onChange={(event) => setIncludeTexture(event.target.checked)} />
                <span><strong className="block">Add lifelike color</strong><span className="text-on-surface-variant">Uses your pet's markings and coat colors.</span></span>
              </label>
            )}
            <label className="mt-2 flex items-start gap-3 rounded-xl border border-outline-variant/30 p-3 text-xs">
              <input type="checkbox" checked={view?.order.includeRig ?? effectiveRig} disabled={Boolean(view) || Boolean(sheetOriginal) || !product.rigGeneration.available} onChange={(event) => setIncludeRig(event.target.checked)} />
              <span><strong className="block">Make animation-ready</strong><span className="text-on-surface-variant">{product.rigGeneration.available ? "Adds a pet body skeleton after texturing." : product.rigGeneration.reason}</span></span>
            </label>
            <p className="mt-2 text-[10px] leading-relaxed text-on-surface-variant">Animation-ready body rig · {product.prices.rig} PupCoins. Facial blendshapes are separate from the body/skeletal rig above and are not for sale. AI behavior is not embedded in the GLB.</p>
            {includeTexture && product.textureGeneration.styleDirectionAvailable && (
              <div className="mt-3">
                <label className="text-xs font-bold text-on-surface-variant">Color style</label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {STYLE_PRESETS.map((preset) => (
                    <button key={preset.id} type="button" disabled={Boolean(view)} onClick={() => setStylePreset(preset.id)}
                      className={stylePreset === preset.id ? "rounded-full bg-primary px-3 py-1.5 text-[10px] font-black text-on-primary" : "rounded-full border border-outline-variant/35 px-3 py-1.5 text-[10px] font-black"}>
                      {preset.label}
                    </button>
                  ))}
                </div>
                <textarea value={styleDirection} disabled={Boolean(view)} onChange={(event) => setStyleDirection(event.target.value.slice(0, 400))}
                  className="mt-2 min-h-16 w-full resize-none rounded-xl border border-outline-variant/35 bg-surface-container-low p-2 text-xs"
                  placeholder="Optional: describe a collar, coat finish, or markings to preserve" />
              </div>
            )}
          </section>

          {(!view||stage?.stage==="reference"||view.order.referenceManifest) && (
            <section className="rounded-xl border border-primary/30 p-3 text-xs">
              <h2 id="manual-angles" tabIndex={-1} className="font-black text-sm">Multiviews</h2>
              <p className="my-2">Manual upload skips Tripo view generation. Replace removed angles before saving. The model requires four views and separate approval.</p>
              <div className="grid grid-cols-2 gap-2">
              {REFERENCE_FIELDS.map(([key,label])=>(
                <div key={key} className="rounded-lg bg-surface-container-low p-2">
                  <strong>{label}</strong>
                  {images[key]?<img className="h-24 w-full object-contain" src={images[key]} alt={label+" reference"}/>:<p className="py-3">Missing</p>}
                  <div className="flex flex-wrap gap-2 text-primary font-bold">
                  {(!view||stage?.stage==="reference")&&<>
                  <label className="cursor-pointer underline">{images[key]?"Replace":"Upload"}
                    <input type="file" aria-label={"Upload "+label} className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={async e=>{
                      const f=e.target.files?.[0];e.target.value="";if(!f)return;
                      setBusy(true);setError(null);
                      try{
                        if(f.size>15000000)throw Error("Choose an image under 15 MB.");
                        changeAngle(key,await optimizeReferenceFile(f,false));
                      }catch(err){setError((err as Error).message)}finally{setBusy(false)}
                    }}/>
                  </label>
                  {images[key]&&<button disabled={busy} onClick={()=>changeAngle(key,"")}>Remove</button>}
                  </>}
                  {images[key]&&<button disabled={busy} onClick={()=>downloadAngles(key)}>Download</button>}
                  </div>
                </div>
              ))}
              </div>
              <button disabled={busy||!Object.values(images).some(Boolean)} className="py-2 font-bold underline" onClick={()=>downloadAngles()}>Download views ZIP</button>
              {editing&&<>
                <button disabled={!complete||busy} className="block w-full rounded-lg bg-primary p-3 text-on-primary font-bold disabled:opacity-40" onClick={start}>Save four views for review · Free</button>
                <button disabled={busy} className="py-2 underline" onClick={()=>setDraft(null)}>Discard edits</button>
              </>}
            </section>
          )}
          {!view ? (
            <button type="button" onClick={start} disabled={busy || editing || !primaryReferenceReady}
              className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-black text-on-primary shadow-lg disabled:opacity-40">
              {busy ? "Starting your pet…" : "Build my pet · up to " + total + " PupCoins"}
            </button>
          ) : (
            <button type="button" onClick={() => selectOrder(view)} className="w-full rounded-2xl border border-primary/30 px-4 py-2 text-xs font-black text-primary">
              Live build connected
            </button>
          )}
        </div>
      )}
      center={(
        <div className="relative h-full min-h-[420px] overflow-hidden bg-[radial-gradient(circle_at_50%_35%,rgba(14,165,233,0.20),transparent_42%),linear-gradient(145deg,#eef2f7,#cbd5e1)]">
          <div className="absolute left-3 top-3 z-30 rounded-full bg-black/65 px-3 py-1.5 text-xs font-black text-white backdrop-blur">
            Live model viewer
          </div>
          {previewUrl ? (
            <div className="absolute inset-0">
              <PetModelViewer
                src={previewUrl}
                poster={sourcePoster || undefined}
                alt="Live model of your pet"
                animationName={stage?.stage === "rig" ? "idle" : undefined}
                autoPlayAnimation={stage?.stage === "rig" && stage.state === "awaiting_customer_approval"}
                autoRotate={false}
                thumbnail={false}
                onLoadStateChange={handleViewerLoadState}
                className="h-full w-full"
              />
            </div>
          ) : stage?.stage === "reference" && view?.order.referenceManifest ? (
            <div className="grid h-full grid-cols-2 gap-2 p-12 sm:grid-cols-3">
              {REFERENCE_FIELDS.filter(([key]) => Boolean(view.order.referenceManifest?.[key])).map(([key, label]) => (
                <figure key={key} className="overflow-hidden rounded-xl border border-white/60 bg-white/70 shadow">
                  <img src={view.order.referenceManifest?.[key]} alt={label} className="h-[calc(100%-28px)] w-full object-cover" />
                  <figcaption className="px-2 py-1 text-center text-[10px] font-black text-slate-700">{label}</figcaption>
                </figure>
              ))}
            </div>
          ) : sourcePoster ? (
            <div className="absolute inset-0 flex items-center justify-center p-12">
              <img src={sourcePoster} alt="Your pet reference" className="max-h-full max-w-full rounded-2xl object-contain shadow-2xl" />
            </div>
          ) : (
            <div className="absolute inset-0 grid place-items-center p-8 text-center text-slate-600">
              <div><div className="text-6xl">🐾</div><h2 className="mt-3 text-xl font-black">Your pet will appear here</h2><p className="mt-1 text-sm">Choose a clear photo to begin.</p></div>
            </div>
          )}

          {(busy || buildActive) && (
            <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden bg-slate-950/30 backdrop-blur-[1px]">
              <div className="absolute inset-x-[12%] bottom-0 top-0 bg-[linear-gradient(180deg,transparent,rgba(34,211,238,.18),transparent)] animate-pulse" />
              {Array.from({ length: 10 }, (_, index) => (
                <span key={index} className="absolute bottom-[-12%] h-20 w-px animate-[rise_2.6s_linear_infinite] bg-cyan-200/80 shadow-[0_0_12px_3px_rgba(34,211,238,.55)]"
                  style={{ left: String(8 + index * 9) + "%", animationDelay: String(index * 0.16) + "s" }} />
              ))}
              <div aria-live="polite" className="absolute inset-x-0 bottom-6 text-center text-white">
                <strong className="rounded-full bg-black/65 px-4 py-2 text-sm backdrop-blur">{generationMessage || currentStatus}</strong>
              </div>
            </div>
          )}

          {view && (
            <div className="absolute inset-x-4 bottom-3 z-30 h-2 overflow-hidden rounded-full bg-black/25">
              <div className="h-full rounded-full bg-cyan-400 transition-[width] duration-700" style={{ width: String(progressPercent) + "%" }} />
            </div>
          )}
        </div>
      )}
      right={(
        <div className="space-y-4">
          <section>
            <h2 className="text-xs font-black uppercase tracking-[0.16em] text-on-surface-variant">Build journey</h2>
            <ol className="mt-3 space-y-2">
              {selectedStages.map((kind, index) => {
                const active = stage?.stage === kind;
                const complete = view ? index < activeStageIndex || (active && stage?.state === "approved") : false;
                return (
                  <li key={kind} className="flex items-center gap-3 rounded-xl border border-outline-variant/20 px-3 py-2 text-xs">
                    <span className={complete ? "h-2.5 w-2.5 rounded-full bg-emerald-500" : active ? "h-2.5 w-2.5 animate-pulse rounded-full bg-primary" : "h-2.5 w-2.5 rounded-full bg-outline-variant"} />
                    <span className={active ? "font-black text-primary" : complete ? "font-bold" : "text-on-surface-variant"}>{STAGE_LABELS[kind]}</span>
                  </li>
                );
              })}
              <li className="flex items-center gap-3 rounded-xl border border-outline-variant/20 px-3 py-2 text-xs">
                <span className={view && ["approved", "delivered"].includes(view.order.state) ? "h-2.5 w-2.5 rounded-full bg-emerald-500" : "h-2.5 w-2.5 rounded-full bg-outline-variant"} />
                <span className="font-bold">Saved to Fur Bin</span>
              </li>
            </ol>
            {stage && (
              <div className="mt-3 rounded-xl bg-surface-container-low p-3 text-xs">
                <strong>{STAGE_LABELS[stage.stage]}</strong>
                <p className="mt-1 text-on-surface-variant">Attempt {stage.attemptNumber}{stage.priceCredits > 0 ? " · " + stage.priceCredits + " PupCoins " + stage.creditsDisposition : ""}</p>
                {stage.validationReport && <p className="mt-1">{stage.validationReport.operatorReady ? "Quality checks passed." : "Quality checks need attention."}</p>}
              </div>
            )}
          </section>

          {error && <div role="alert" className="rounded-xl border border-error/30 bg-error/10 p-3 text-xs font-bold text-error">{error}{autoRefreshPaused && <button type="button" onClick={() => { setError(null); setAutoRefreshPaused(false); }} className="mt-2 block w-full rounded-lg border border-error/30 px-2 py-1.5">Check status again</button>}</div>}

          {stageApprovable && (
            <section className="space-y-2 rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs">
              <strong className="block text-sm">
                {stage?.stage === "reference" ? "Check your pet from every side" : "Review this model before continuing"}
              </strong>
              <p className="text-on-surface-variant">
                {stage?.stage === "rig"
                  ? "The idle animation plays here so bent limbs or a broken rig cannot be hidden by a static preview."
                  : "Approval is bound to this exact saved version before another paid stage can start."}
              </p>
              {stage?.stage === "reference" && <div className="flex flex-wrap gap-3 font-bold text-primary">
                <button type="button" onClick={()=>document.getElementById("manual-angles")?.focus()}>Edit or upload views</button>
                <button type="button" disabled={busy} onClick={()=>downloadAngles()}>Download ZIP</button>
              </div>}
              {stage?.stage === "rig" && (
                <label className="flex items-start gap-2 rounded-lg border border-primary/25 bg-surface/70 p-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={rigReviewConfirmed}
                    onChange={(event) => setRigReviewConfirmed(event.target.checked)}
                  />
                  <span>I checked the neutral pose and idle/walk motion from multiple angles. No limb is bent, splayed, detached, or clipping through the body.</span>
                </label>
              )}
              {approvalBlockedReason && (
                <p role="status" className="rounded-lg border border-outline-variant/40 bg-surface/70 p-2 font-semibold text-on-surface-variant">
                  {approvalBlockedReason}
                </p>
              )}
              <button type="button" onClick={approveCustomerStage} disabled={busy || !canApprove} title={approvalBlockedReason || undefined} className="w-full rounded-xl bg-primary px-3 py-2 font-black text-on-primary disabled:opacity-40">
                {stage?.stage === "reference" ? `Approve reference & build · ${view?.quote.base || 0} PupCoins` : "Approve this model and continue"}
              </button>
              <button type="button" onClick={rejectCustomerStage} disabled={editing || busy || (stage?.stage === "reference" && !view.referenceSession)} className="w-full rounded-xl border border-outline-variant/40 px-3 py-2 font-black disabled:opacity-40">
                {stage?.stage === "reference"
                  ? !view.referenceSession ? "Start a new build to change photo" : "Remake these views"
                  : "This needs a remake"}
              </button>
            </section>
          )}

          {stage && ["failed", "rejected"].includes(stage.state) && stage.stage !== "reference" && (
            <button type="button" onClick={retry} disabled={busy} className="w-full rounded-xl bg-primary px-3 py-2 text-xs font-black text-on-primary">
              Retry this stage at full price
            </button>
          )}

          {view && ["approved", "delivered"].includes(view.order.state) && (
            <section className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
              <strong className="block text-sm">Your pet is ready</strong>
              <button type="button" onClick={download} disabled={busy} className="w-full rounded-xl bg-emerald-600 px-3 py-2 font-black text-white">Create download link</button>
              {downloadUrl && <a href={downloadUrl} download className="block text-center font-black underline">Download your 3D pet</a>}
              <p>Saved automatically in Fur Bin.</p>
            </section>
          )}

          {view?.order.approvedVersionId && (
            <details className="rounded-xl border border-outline-variant/30 p-3 text-xs">
              <summary className="cursor-pointer font-black">Custom-fit collars</summary>
              <div className="mt-3 space-y-2">
                <p className="text-on-surface-variant">Collar ordering stays disabled before any PupCoins can be charged unless the production worker is ready.</p>
                <select value={collarSizeClass} onChange={(event) => setCollarSizeClass(event.target.value as CollarSizeClass)} className="w-full rounded-lg border border-outline-variant/30 bg-surface p-2">
                  <option value="kitten_toy">Kitten / toy</option><option value="cat_mini">Cat / mini</option><option value="medium_dog">Medium dog</option><option value="large_dog">Large dog</option>
                </select>
                <input aria-label="Collar color" type="color" value={collarColor} onChange={(event) => setCollarColor(event.target.value)} className="h-9 w-full" />
                <button type="button" onClick={buildCollar} disabled={busy || collarReadiness?.ready !== true} className="w-full rounded-lg bg-primary px-3 py-2 font-black text-on-primary disabled:opacity-40">Build fitted collar</button>
                {collarJob && <p>Collar job {collarJob.jobUuid?.slice(0, 8)} · {collarJob.state}</p>}
              </div>
            </details>
          )}

          <section>
            <p className="mb-3 text-xs text-on-surface-variant">Choose the exact print size in Print Shop when you're ready to order a physical figurine.</p>
            <h2 className="text-xs font-black uppercase tracking-[0.16em] text-on-surface-variant">Recent model orders</h2>
            <div className="mt-2 space-y-2">
              {recentOrders.map((item) => (
                <button key={item.order.orderUuid} type="button" onClick={() => selectOrder(item)}
                  className={view?.order.orderUuid === item.order.orderUuid ? "flex w-full items-center gap-2 rounded-xl border border-primary bg-primary/10 p-2 text-left" : "flex w-full items-center gap-2 rounded-xl border border-outline-variant/25 p-2 text-left"}>
                  {item.order.referenceManifest?.frontUrl
                    ? <img src={item.order.referenceManifest.frontUrl} alt="" className="h-10 w-10 rounded-lg object-cover" />
                    : <span className="grid h-10 w-10 place-items-center rounded-lg bg-surface-container">🐾</span>}
                  <span className="min-w-0"><strong className="block truncate text-xs">{item.order.meshProfile === "smart_mesh" ? "SmartMesh pet" : "HD pet"}</strong><span className="block truncate text-[10px] capitalize text-on-surface-variant">{item.order.state.replaceAll("_", " ")}</span></span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    />
  );
}

function PriceRow({ label, value, muted, strong }: { label: string; value: number; muted?: boolean; strong?: boolean }) {
  return (
    <div className={`flex items-center justify-between text-sm ${muted ? "opacity-40" : ""} ${strong ? "font-semibold" : ""}`}>
      <span>{label}</span>
      <span>{value} PupCoins</span>
    </div>
  );
}
