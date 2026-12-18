/**
 * Generation / vision model registry.
 *
 * This is a ROUTER over backend inference providers - it is NOT a list of
 * third-party public APIs to proxy. Deliberate policy for this application:
 *
 *  - We never wire in external "NSFW generator" services or unrestricted
 *    public endpoints. Those providers cannot honor our mandatory constraints
 *    (age verification, provenance attestations, blocklist hashing, refusal
 *    of minor-presenting / non-consent / real-person-likeness requests), and
 *    routing user media through them would leak content we are responsible
 *    for under law.
 *  - All img2img / img2video inference MUST run on backends we control or
 *    that are contractually bound to the same safety policy. Open-weights
 *    models that can be self-hosted are the practical way to do that; each
 *    entry below must still be served behind the internal, policy-guarded
 *    endpoint (GENERATION_MODEL_ENDPOINT) with server-side guardrails:
 *      * an age-checkpoint / NSFW filter on both input and output
 *      * CSAM hash screening (PhotoDNA-class service) before any processing
 *      * refusal of prohibited categories regardless of model "uncensored"
 *        status - being uncensored is never a reason to route to a model
 *  - Vision LLMs used for moderation/classification are configured via
 *    NSFW_CLASSIFIER_ENDPOINT (see services/upload.js). Prefer models with
 *    documented safety evaluation; the classifier is fail-closed: if it is
 *    unreachable nothing gets auto-approved.
 *
 * Each provider entry:
 *   id          - stable identifier clients may request via options.provider
 *   tasks       - ['img2img', 'img2video', 'classify']
 *   hosting     - 'self-hosted' only for generation; hosted entries are
 *                 classification-only and require a DPA + safety addendum
 *   cost        - 'free (open weights)' | 'free tier' | ...
 *   guardrails  - required server-side filters when this backend is enabled
 *   endpointEnv - env var pointing at OUR deployment of the model
 */

const PROVIDERS = [
  {
    id: 'internal-sdxl-img2img',
    tasks: ['img2img'],
    hosting: 'self-hosted',
    cost: 'free (open weights)',
    notes: 'SDXL-based img2img deployment. Must run with the standard safety checker re-enabled plus our category refusals; "unrestricted" community checkpoints are not permitted without legal review.',
    guardrails: ['input-hash-screen', 'prompt-policy', 'output-nsfw-classify', 'watermark'],
    endpointEnv: 'GENERATION_MODEL_ENDPOINT',
  },
  {
    id: 'internal-svd-img2video',
    tasks: ['img2video'],
    hosting: 'self-hosted',
    cost: 'free (open weights)',
    notes: 'SVD/Wan-class image-to-video deployment behind the same gate as img2img. Every frame set is re-screened before persisting.',
    guardrails: ['input-hash-screen', 'prompt-policy', 'output-nsfw-classify', 'watermark'],
    endpointEnv: 'GENERATION_MODEL_ENDPOINT',
  },
  {
    id: 'internal-flux-kontext',
    tasks: ['img2img'],
    hosting: 'self-hosted',
    cost: 'free (open weights, dev license)',
    notes: 'Flux-dev/Kontext editing pipeline. License restricts some hosted uses - keep it self-hosted.',
    guardrails: ['input-hash-screen', 'prompt-policy', 'output-nsfw-classify', 'watermark'],
    endpointEnv: 'GENERATION_MODEL_ENDPOINT',
  },
  {
    id: 'vision-classifier',
    tasks: ['classify'],
    hosting: 'self-hosted or contracted host',
    cost: 'free (open weights) recommended (e.g. LLaVA/Qwen-VL fine-tunes) or API with DPA',
    notes: 'Used by services/upload.js and the moderation gate. Not a generation path.',
    guardrails: [],
    endpointEnv: 'NSFW_CLASSIFIER_ENDPOINT',
  },
];

/** Providers that are actually configured (env endpoint present) and usable. */
exports.listAvailable = () =>
  PROVIDERS.filter((p) => !!process.env[p.endpointEnv]).map(({ endpointEnv, ...pub }) => pub);

/** Full catalog including unconfigured entries (for admin/diagnostics). */
exports.listAll = () => PROVIDERS.map(({ endpointEnv, ...pub }) => ({
  ...pub,
  configured: !!process.env[endpointEnv],
}));

/**
 * Resolve a requested provider for a task. Fail-closed: unknown/unconfigured/
 * wrong-task providers throw instead of silently falling back.
 */
exports.resolve = (taskId, requestedProvider) => {
  const candidates = PROVIDERS.filter(
    (p) => p.tasks.includes(taskId) && !!process.env[p.endpointEnv],
  );
  if (!candidates.length) {
    throw Object.assign(
      new Error(`No configured generation backend for task '${taskId}' (GENERATION_MODEL_ENDPOINT missing)`),
      { status: 503 },
    );
  }
  if (requestedProvider) {
    const match = candidates.find((c) => c.id === requestedProvider);
    if (!match) throw Object.assign(new Error('Requested provider unavailable for this task'), { status: 422 });
    return match;
  }
  return candidates[0];
};
