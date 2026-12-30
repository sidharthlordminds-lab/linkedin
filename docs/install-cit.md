# Install CIT

Open http://localhost:5555/sign-in and choose **Install CIT**. When the browser offers installation, approve its prompt. CIT opens in a standalone window and uses the same workspace, sign-in and LinkedIn connection as the website.

If the browser has not offered an install prompt, the button shows browser-specific installation guidance. The app cannot silently install itself. Browser support and install menus vary; Chrome and Edge support the desktop installation flow.

The installed app opens `/` and its scope covers the entire CIT origin, including the main workspace and LinkedIn section. Install from `localhost:5555`, which is the canonical browser address, rather than a different port.

This installs the web app, not a bundled Python server, Docker daemon or LinkedIn worker. Local services must remain running. No API responses, authenticated pages or credentials are cached by the service worker. On navigation network failures, it returns a small static unavailable page. Existing browser authentication remains unchanged.

Production hosting requires HTTPS for service workers; localhost is supported for local development. See [MDN installation guide](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable).

Implementation: Next.js manifest with 192px/512px PNG and maskable icons, network-only root-scoped worker, sign-in install control, and gateway routes for public install assets. New worker requests use revalidation rather than immutable caching.
