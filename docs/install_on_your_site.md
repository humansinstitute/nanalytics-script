# Installing nanalytics-tracker on Your Website

This guide explains how to add privacy-respecting analytics tracking to a website using `nanalytics-tracker`.

## Prerequisites

You need two pieces of information from your self-hosted nanalytics CVM:

1. **Site UUID** - A unique identifier for your website
   - Generate one at https://www.uuidgenerator.net/
   - Or use `crypto.randomUUID()` in your browser console
   - Register this UUID with your CVM backend

2. **CVM Public Key** - Your Context VM server's public key
   - This is a 64 character hex string
   - Get this from your CVM administrator or server configuration
   - Example format: `d8a066f85d621d634e24ee0bf741e27b6436af28782195de8aa90972e310e937`

## Option 1: Script Tag (Recommended for static sites)

Add this script tag to every page you want to track, just before the closing `</body>` tag:

```html
<script
  src="https://unpkg.com/nanalytics-tracker/dist/index.global.js"
  data-site-uuid="YOUR_SITE_UUID"
  data-cvm-pubkey="YOUR_CVM_PUBKEY"
></script>
```

**Replace:**
- `YOUR_SITE_UUID` with your registered site UUID
- `YOUR_CVM_PUBKEY` with your CVM's public key

### With Custom Relays

If you're running your own Nostr relays (instead of the default contextvm relays):

```html
<script
  src="https://unpkg.com/nanalytics-tracker/dist/index.global.js"
  data-site-uuid="YOUR_SITE_UUID"
  data-cvm-pubkey="YOUR_CVM_PUBKEY"
  data-relays="wss://your-relay.com,wss://backup-relay.com"
></script>
```

### Complete Example

```html
<!DOCTYPE html>
<html>
<head>
  <title>My Website</title>
</head>
<body>
  <h1>Welcome</h1>

  <!-- Analytics tracker - add before </body> -->
  <script
    src="https://unpkg.com/nanalytics-tracker/dist/index.global.js"
    data-site-uuid="550e8400-e29b-41d4-a716-446655440000"
    data-cvm-pubkey="d8a066f85d621d634e24ee0bf741e27b6436af28782195de8aa90972e310e937"
  ></script>
</body>
</html>
```

## Option 2: NPM Package (For bundled apps)

### Step 1: Install

```bash
npm install nanalytics-tracker
```

### Step 2: Initialize

Add this to your app's entry point (e.g., `main.js`, `index.js`, `App.tsx`):

```javascript
import { init } from 'nanalytics-tracker';

init({
  siteUuid: 'YOUR_SITE_UUID',
  cvmPubkey: 'YOUR_CVM_PUBKEY',
  // Optional: specify your own relays
  relays: ['wss://your-relay.com', 'wss://backup-relay.com']
});
```

### Step 3: Track SPA Route Changes (if applicable)

For single-page applications (React, Vue, etc.), call `trackPageView` when routes change:

```javascript
import { trackPageView } from 'nanalytics-tracker';

// Call this whenever the route changes
trackPageView('/new-page-path');
```

#### React Router Example

```javascript
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { trackPageView } from 'nanalytics-tracker';

function App() {
  const location = useLocation();

  useEffect(() => {
    trackPageView(location.pathname);
  }, [location]);

  return <Routes>...</Routes>;
}
```

#### Next.js Example

```javascript
// pages/_app.js or app/layout.tsx
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { init, trackPageView } from 'nanalytics-tracker';

function MyApp({ Component, pageProps }) {
  const router = useRouter();

  useEffect(() => {
    init({
      siteUuid: 'YOUR_SITE_UUID',
      cvmPubkey: 'YOUR_CVM_PUBKEY'
    });

    const handleRouteChange = (url) => trackPageView(url);
    router.events.on('routeChangeComplete', handleRouteChange);

    return () => router.events.off('routeChangeComplete', handleRouteChange);
  }, []);

  return <Component {...pageProps} />;
}
```

## Configuration Reference

| Attribute / Option | Required | Description |
|--------------------|----------|-------------|
| `data-site-uuid` / `siteUuid` | **Yes** | Your registered site UUID |
| `data-cvm-pubkey` / `cvmPubkey` | **Yes** | Your CVM's public key (64 hex chars) |
| `data-relays` / `relays` | No | Custom relay URLs. Default: `wss://relay.contextvm.org`, `wss://cvm.otherstuff.ai` |
| `onTrack` | No | JS callback fired after each track (JS API only) |

## Verification

Open your browser's developer console (F12 → Console tab). On success, you should see no errors.

To enable debug logging, you can check your CVM backend to verify visits are being recorded.

If you refresh quickly (within 5 seconds), the tracker will debounce and skip the duplicate.

## What Gets Tracked

Each page view sends:

| Field | Description |
|-------|-------------|
| `siteUuid` | Your site identifier |
| `pagePath` | The URL path (e.g., `/about`, `/products/123`) |
| `deviceType` | `desktop`, `mobile`, or `tablet` |

**Not collected:** Cookies, IP addresses, personal data, browser fingerprints.

## Troubleshooting

| Issue | Solution |
|-------|----------|
| "Not initialized" error | Ensure `init()` is called before `trackPageView()` |
| "cvmPubkey must be 64 hex characters" | Check the pubkey is exactly 64 characters, only 0-9 and a-f |
| No console output | Check script is loading (Network tab), check for CSP blocking |
| "Failed to publish to any relay" | Check internet connection, verify relay URLs are correct |
| Works on desktop, not mobile | Ensure page is served over HTTPS (required for WebSocket) |

## Framework-Specific Locations

| Framework | Where to add the script tag |
|-----------|----------------------------|
| HTML | Before `</body>` in each `.html` file |
| WordPress | Theme's `footer.php` or use "Insert Headers and Footers" plugin |
| Hugo | `layouts/partials/footer.html` or `layouts/_default/baseof.html` |
| Jekyll | `_includes/footer.html` or `_layouts/default.html` |
| Astro | `src/layouts/Layout.astro` before `</body>` |
| Eleventy | Your base layout file before `</body>` |

## Security Notes

- The tracker generates a new ephemeral keypair for each page view
- All data is encrypted end-to-end using NIP-44 (only your CVM can decrypt)
- No data is stored locally (no cookies, no localStorage for tracking)
- The site UUID and CVM pubkey are visible in page source (this is fine - they're public identifiers)
