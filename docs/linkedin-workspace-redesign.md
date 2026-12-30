# LinkedIn workspace redesign

Verified full backup before changes: `D:/CIT-backups/CIT-before-linkedin-workspace-20261229-111948`.
See that directory's RESTORE.md and manifest.json for archive hashes and restoration instructions.

## Workspace

- `/dashboard/workspace` is the integrated entry point. Its counts, connection status, AI configuration, drafts, and feed previews come from existing authenticated APIs. Missing data is shown as unavailable, with a retry action.
- `/dashboard/studio?mode=manual`, `?mode=ai`, and `?mode=repurpose` share one creation workspace. Visited modes stay mounted while switching, retaining their in-memory drafts until the studio is left.
- The sidebar keeps discovery, creation, publishing, growth, and setup visible. More tools includes carousels, ideas, hooks, network notifications, lead overview, and eligible business tools. Original URLs continue to work.
- The carousel retains its dedicated canvas because it needs the full editing area.
- Opening the hub reads saved feed results. It does not queue feed-reading, publish posts, send messages, run agents, or invoke an AI provider.

## Style samples

Assets are in `vendor/linkedgrow/public/dashboard/image-style-previews/`.
The Realistic Image and 3D Illustration samples were generated with the built-in image_gen tool, then mechanically resized and encoded as WebP thumbnails. The diagram and minimalist examples are original, editable SVG illustrations. The custom sample represents an empty prompt, not a predicted result.
These are illustrative style guides. They are not outputs of the user's configured provider and do not promise a particular generation result. Opening the picker only loads static files and spends no image-generation quota.

Prompt set used with built-in image generation:

### Realistic sample

Create one landscape 16:9 photorealistic editorial photograph for an image-style sample thumbnail in a professional software app. Topic: following one user request through multiple software services. Show a believable developer workspace, close view of a laptop on a clean dark desk in natural side lighting, a hand near trackpad, laptop screen showing a simple luminous connected trace path across three blocks, no readable text, no logos, no watermark. Warm coral/orange accents and dark charcoal with realistic glass and aluminum texture. One clear focal subject, restrained photographic composition, realistic not sci-fi, legible as a small thumbnail. This is a real-world photograph style, absolutely not a diagram, collage, or illustration.

### 3D sample

Create a landscape 16:9 3D illustration thumbnail for a software image-style picker. One beautiful sculptural metaphor for tracing a request across services: three softly rounded cuboid modules on an isometric dark charcoal plinth, connected by one continuous orange illuminated path that bends through them and ends at a bright checkmark medallion. Tactile ceramic and frosted glass materials, warm coral accents, dramatic but soft studio shadows, orthographic isometric perspective, ample negative space and a simple strong silhouette. No words, letters, numbers, brand logos, screenshots, charts or watermark. Obviously a polished dimensional 3D render with depth and texture, not a photo, flat icon, or flat vector diagram. Composition must read clearly at a small 240px-wide thumbnail.

## Validation

Production build and TypeScript checks passed. Browser component checks used mocked API responses and the deployed CSS to verify data rendering, unavailable states, desktop/mobile overflow, mode switching with draft retention, manual publishing-menu controls, account selection, AI instructions, generator quick actions and error feedback, image-style selection, all eight samples, and persistent navigation. No external AI generation, publishing, messaging, or lead-agent run was performed by these checks.

Deployment checks confirmed both native CIT dashboards load and link to the new workspace, application health responds successfully, all eight sample assets are served through CIT, and unauthenticated access to the new studio/workspace routes still redirects to sign-in. The app container passed its health check after restart.

## Repurpose composer follow-up

Repurpose now keeps source entry, hook selection, keyboard-accessible draft selection, editing, quick actions, custom AI instructions, first comments, media previews, and publishing menus in one workspace card. The previous page source is saved at `data/ui-backups/repurpose-before-studio-20261229-115459.tsx`.

AI edits use the current manual text, report progress and failure inline, and retain the draft on failure. Header controls use the studio popover pattern. Source reading and custom rewrite controls align at desktop widths and stack on phones. Static source, generation and editing requests were mocked in browser checks; no live AI usage, publishing or outreach was triggered. Production compilation, type checking, deployed component checks, service health and native route checks passed.

## AI draft adopts the Repurpose layout

The direction of the follow-up was clarified: Draft with AI adopts the existing Repurpose UI. The Repurpose page was kept byte-for-byte unchanged during this change. The AI wizard now uses the same single-card frame, internal progress header, top action menus, image-before-quick-actions order, compact custom rewrite row, and collapsible first comment. AI-specific variations and writing checks remain available inside the card. The two-idea limit and existing provider APIs are unchanged.

The previous generator source is saved in data/ui-backups/ai-draft-before-repurpose-layout-20261229-122111.tsx. The production build and type checks passed. Browser checks used mocked services to validate all AI wizard steps, editing, hashtags, custom instructions, publishing menus, upload previews, order, first comments, variations, failure handling and mobile overflow. No live AI generation or publication was triggered. App health and normal route protection passed after restart.

## Carousel company branding

The Company branding toolbar opens a placement preview, raster company image upload, optional email and phone, contact text color, and current/all-existing-slides selection. Image placement uses a 48px top/left inset and a 200x100px contain box. Contact text is right-aligned with a 48px bottom/right inset. Brand objects use reserved _layerName markers already included by the workspace serializer. Applying replaces only these layers. Saved carousels, user templates and canvas exports retain them. New slides automatically inherit the current slide’s branding, falling back to another branded slide in the same carousel. Non-active thumbnails update when opened; those pending a refreshed preview show Preview on open.

Prior page source: data/ui-backups/carousel-before-company-branding-20261229-124922.tsx. Production build/type checks and deployed app health passed. Browser checks cover upload types, decoded images, exact placement, serialization/load/PNG export, existing content retention, duplicate-free reapplication, all/current scope, removal, reading saved values and mobile dialog fit. The actual carousel application handler was tested with Fabric against current and blank slides. No external AI or publishing was invoked.

## Automatic company branding on new slides

Add slide now copies only the reserved company logo/contact layers from the active canvas, falling back to another branded slide in the current carousel. It does not copy content, duplicate brand layers, or use global defaults that could leak into an unrelated carousel. Since the layers are already part of slide JSON, saved and reopened carousels inherit them without a separate database migration. Removing branding from all slides clears inheritance. The new slide is loaded and its thumbnail is rendered automatically.

Browser tests exercised the actual Add slide handler with Fabric: logo/contact/color inheritance, repeated additions, unchanged original content, JSON persistence/reopen, current-slide priority, empty carousel behavior and thumbnail regeneration passed. No publishing or external AI was used.

## Carousel Fit control

Added Fit beside the zoom controls. The existing automatic fit and the new button share one calculation using the workspace's actual size and responsive padding. Fit preserves the slide aspect ratio, rounds down to avoid clipping, and resets workspace scrolling. Existing manual zoom controls remain available.

Browser checks using the actual fit handler and button passed for initial fit, desktop and phone sizes, manual zoom followed by Fit, resize, and scroll reset, with no browser errors. Production build and deployment are verified separately.

## Image aspect ratio selection

The shared image dialog and carousel image toolbar now offer Square 1:1, Portrait 4:5, Landscape 16:9, Tall 9:16, Wide photo 3:2 and Portrait photo 2:3. Prompt drafting receives the ratio and caches edits by style plus ratio. Generation validates the choice, uses native ratio/size parameters for Google, Replicate and OpenAI, then fits the result to the requested dimensions without stretching or cropping. Cloudflare FLUX.1 Schnell and NVIDIA Klein keep their existing fixed-size requests; CIT adds white padding for other ratios. Existing callers without a ratio retain their previous output behavior. No provider or model is automatically switched.

Provider references checked: https://developers.cloudflare.com/workers-ai/models/flux-1-schnell/ and https://docs.api.nvidia.com/nim/reference/black-forest-labs-flux_2-klein-4b-infer.

Eight focused unit tests passed. API fixture tests used the actual route and Sharp with mocked credentials/provider responses: 30 provider/ratio combinations, exact output dimensions, valid native parameters, fixed-size request compatibility, padding, invalid input and legacy behavior passed. Browser checks used the actual image dialog, carousel image controls and generation handler with mocked APIs: all six ratios, prompt drafting/cache, regeneration, failure recovery, mobile alignment and image insertion passed. No live image API credits or publishing were used.

## Article publishing repair

Live diagnosis of the latest failed article showed that direct insertText/fill left the ProseMirror document empty or unsaved. LinkedIn rejected Next with "Body text is required" / "article is still saving", so the confirmation Publish button never existed.

The publisher now uses native clipboard paste, verifies title/body text, waits for LinkedIn's Draft saved state, and finds Publish/Post only inside the visible article confirmation. Safe retries check the author's feed for an existing matching title first. Failures capture the editor for diagnosis. The final Publish click is issued once. The current article source was backed up under data/ui-backups/article-publishing before editing.

Worker type checking and 35 focused browser/store tests passed, including native paste, autosave gating, confirmation scoping, disabled controls and existing publishing queue behavior. Live read-only rehearsal reached the genuine Publish dialog with all 1,657 body characters. The latest failed article was then queued once for the repaired worker; publication verification is recorded after the retry.

The Page-author editor also required a native input transaction and blur after paste. The final fix waits for the browser-observed LinkedIn autosave response to echo the exact article body before opening confirmation. Title entry uses native paste as well. Live rehearsal for TheFooBar confirmed all body text and the Page-author Publish dialog.

Publication completed successfully for "The Google Summer of Code Playbook: Beyond the Stipend" as TheFooBar. The worker read back activity 7543638590723956736 and saved status published with no error. A separate signed-in browser visit confirmed the published card title and TheFooBar author on its LinkedIn permalink. The full body was verified in LinkedIn’s autosave acknowledgement before the final publish action; the follow-up feed view shows the article preview rather than its full body. Worker typecheck and 35 focused tests passed on the final fix.
