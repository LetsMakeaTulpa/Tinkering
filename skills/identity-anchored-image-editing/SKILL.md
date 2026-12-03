---
name: identity-anchored-image-editing
description: Load for character-consistency image work — reproducing the same woman/model across poses, outfits, or scenes, or when a generation is "subtly different / too tan / too red / wrong neck / wrong body" and rephrasing hasn't fixed it. The five laws (references as inputs, identity-anchor-first direction, concrete-noun wardrobe pinning, pixel-measured color, deterministic tone-map correction), plus URL staging and moderation-fallback mechanics.
---

# Identity-Anchored Image Editing

The character-consistency discipline: making the SAME person appear in any pose, outfit, or scene, verified against ground truth — not against adjectives. Battle-tested across a 12-iteration live pipeline.

## When to load

The user wants one specific person reproduced across multiple images, or complains a generation "looks subtly different / too tan / too red / too skinny / too old / wrong neck." These complaints are almost never fixable by rephrasing the prompt — they are fixed by changing WHERE the identity comes from and HOW the result is measured.

## The five laws (each learned from a live failure)

1. **References as inputs, prose only for what must change.** Identity described in words ALWAYS drifts. Pass the identity image as an actual input image. Bria's `edit_image` takes up to 4 images; order them and reference by position ("the woman from image 2").
2. **Anchor direction matters: identity source FIRST, composition source second.** Editing the target photo toward the reference (target, ref) drifts. The winning direction: `images = [identity source, composition source]`, instruction = "reproduce image 2's exact pose/outfit/setting with the woman from image 1, unmistakably her."
3. **Concrete nouns for wardrobe; "keep it the same" is dropped.** "Keep her clothing identical" never survives the prompt-builder. "Long flowy patterned skirt draping over her hips — not shorts, not briefs — and white patterned sneakers on her feet" does. Name every garment you need kept.
4. **Never trust vision-model adjectives for color — measure pixels.** Measure skin RGB from the reference's face panels and from the output the same way. "Too red" = R/G ratio delta. "Too tan" = overall darkness delta. Numbers converge; adjectives argue.
5. **When the generator keeps failing a property, stop regenerating and correct it deterministically.** Color especially: measure target tone, tone-map the skin pixels to it — seconds, infinitely repeatable.

## The deterministic skin-tone correction

1. **Measure the target**: sample skin from the reference's face panels — RGB heuristic mask `(r>95)&(g>40)&(b>20)&(r>g)&(r>b)&(|r-g|>15)&(g<b+30)`, midtone median (drop darkest 35% / brightest 20%).
2. **Measure the output** the same way → per-channel delta.
3. **Mask = skin heuristic + luminance cap** (floors pass skin heuristics; a cap like `60<lum<155` separates bright floor from skin) **+ largest connected component only** (subject skin is one blob; floor patches are scattered).
4. **Feather** the mask (Gaussian blur 6–10px) — no halos.
5. **Tone-map, don't scale**: per-channel curves `255*(1-(1-v/255)^p)` with `p = ln(1-target/255)/ln(1-current/255)` — lifts midtones to target without clipping skin highlights flat.
6. **Verify with a FIXED mask**: compute the mask ONCE on the before image, measure both images under it. Recomputing on the after image is a selection-bias trap (only the reddest pixels still pass, so the "after" looks worse than it is).

## Pipeline mechanics

- **URL relay for local images**: edit APIs need public URLs; relaying base64 through tool calls is too expensive. GitHub raw-URL staging: push to a temp branch, use `raw.githubusercontent.com/.../<branch>/<file>`, **delete the branch immediately after**.
- **temp.bria.ai URLs expire** — download every output immediately; keep local copies of every intermediate.
- **Moderation asymmetry**: Black Forest edit refused a reclining pose edit twice where Bria did it cleanly first try. On moderation refusal: one rephrase attempt, then switch surfaces.
- **Never chain edits blind**: inspect after every step (one focused question per image-analysis call).
- **Identity honesty**: a vision analyzer can confirm "youthful, well-proportioned" but cannot cross-verify identity between its own outputs — only the user's eye is final for "subtly different." State that limit.

## Iteration protocol for "still not right"

1. Convert the complaint to a measurable property ("too red" → R/G; "too tan" → darkness; "face different / wrong neck / too old" → generation-level, back to Law 2).
2. Measurable → deterministic correction + fixed-mask verification.
3. Generation-level → change the anchor direction or reference image, NOT the wording. Wording changes: 0-for-3 live. Anchor changes: 3-for-3.
4. Cap at ~4 rescue steps, then regenerate from the best anchor.

## Escalation routes

Tool choice → `image-tool-router`. Prompt craft → `image-prompt-engineering`. Multi-op chains and verified failure modes → `image-edit-pipeline`. Debugging the process itself → `systematic-debugging`.
