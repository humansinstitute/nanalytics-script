import { SimplePool } from 'nostr-tools/pool';
import * as nip44 from 'nostr-tools/nip44';
import { generateSecretKey, getPublicKey, finalizeEvent } from 'nostr-tools/pure';

// Debug mode - set to true for verbose logging
const DEBUG = false;
const log = (...args: unknown[]) => DEBUG && console.log('[NAnalytics]', ...args);
const logError = (...args: unknown[]) => console.error('[NAnalytics]', ...args);

// Constants from @contextvm/sdk
const CTXVM_MESSAGES_KIND = 25910;
const GIFT_WRAP_KIND = 1059;
const DEFAULT_RELAYS = [
  'wss://relay.contextvm.org',
  'wss://cvm.otherstuff.ai'
];
const DEBOUNCE_MS = 5000;

export interface TrackerConfig {
  siteUuid: string;
  cvmPubkey: string;
  relays?: string[];
  onTrack?: (success: boolean) => void;
}

interface RecordVisitArgs {
  siteUuid: string;
  pagePath: string;
  deviceType: string;
}

let config: TrackerConfig | null = null;

/**
 * Detect device type from user agent
 */
function getDeviceType(): 'mobile' | 'tablet' | 'desktop' {
  const ua = navigator.userAgent.toLowerCase();

  // Tablet detection (before mobile, as tablets often have 'mobile' in UA)
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
    return 'tablet';
  }

  // Mobile detection
  if (/mobile|iphone|ipod|android.*mobile|windows phone|blackberry|bb10|mini|mobi/i.test(ua)) {
    return 'mobile';
  }

  return 'desktop';
}

/**
 * Check if we should debounce this page view
 */
function shouldDebounce(pagePath: string): boolean {
  const key = `na_track_${pagePath}`;
  const lastTrack = sessionStorage.getItem(key);

  if (lastTrack) {
    const elapsed = Date.now() - parseInt(lastTrack, 10);
    if (elapsed < DEBOUNCE_MS) {
      return true;
    }
  }

  sessionStorage.setItem(key, Date.now().toString());
  return false;
}

/**
 * Create a JSON-RPC tool call message
 */
function createToolCallMessage(args: RecordVisitArgs): object {
  return {
    jsonrpc: '2.0',
    id: crypto.randomUUID(),
    method: 'tools/call',
    params: {
      name: 'record_visit',
      arguments: {
        siteUuid: args.siteUuid,
        pagePath: args.pagePath,
        deviceType: args.deviceType
      }
    }
  };
}

/**
 * Create and sign a Nostr event
 */
function createSignedEvent(
  content: string,
  kind: number,
  tags: string[][],
  privateKey: Uint8Array
): ReturnType<typeof finalizeEvent> {
  const pubkey = getPublicKey(privateKey);
  const event = {
    kind,
    content,
    tags,
    created_at: Math.floor(Date.now() / 1000),
    pubkey
  };
  return finalizeEvent(event, privateKey);
}

/**
 * Gift wrap encrypt a message for the recipient
 */
function giftWrap(
  innerEvent: ReturnType<typeof finalizeEvent>,
  recipientPubkey: string
): ReturnType<typeof finalizeEvent> {
  const wrapPrivateKey = generateSecretKey();
  const wrapPubkey = getPublicKey(wrapPrivateKey);

  const conversationKey = nip44.v2.utils.getConversationKey(wrapPrivateKey, recipientPubkey);
  const encryptedContent = nip44.v2.encrypt(JSON.stringify(innerEvent), conversationKey);

  const giftWrapEvent = {
    kind: GIFT_WRAP_KIND,
    content: encryptedContent,
    tags: [['p', recipientPubkey]],
    created_at: Math.floor(Date.now() / 1000),
    pubkey: wrapPubkey
  };

  return finalizeEvent(giftWrapEvent, wrapPrivateKey);
}

/**
 * Send the tracking event to relays
 */
async function sendToRelays(
  event: ReturnType<typeof finalizeEvent>,
  relays: string[]
): Promise<boolean> {
  log('Creating SimplePool...');
  const pool = new SimplePool();

  try {
    log('Publishing to relays:', relays);
    log('Event to publish:', JSON.stringify(event, null, 2));

    const publishPromises = pool.publish(relays, event);
    log('Publish promises created, waiting for results...');

    const results = await Promise.allSettled(publishPromises);
    log('Publish results:', results);

    const successes = results.filter(r => r.status === 'fulfilled').length;
    const failures = results.filter(r => r.status === 'rejected');

    failures.forEach((f, i) => {
      if (f.status === 'rejected') {
        logError(`Relay ${relays[i]} failed:`, f.reason);
      }
    });

    if (successes === 0) {
      logError('Failed to publish to any relay');
      return false;
    }

    log(`Published to ${successes}/${relays.length} relays`);
    return true;
  } catch (error) {
    logError('Error publishing:', error);
    return false;
  } finally {
    log('Closing pool connections...');
    pool.close(relays);
  }
}

/**
 * Track a page view
 */
export async function trackPageView(pagePath?: string): Promise<void> {
  log('trackPageView called with:', pagePath);

  if (!config) {
    logError('Not initialized. Call init() first.');
    return;
  }

  const path = pagePath || window.location.pathname;
  log('Tracking path:', path);

  // Check debounce
  if (shouldDebounce(path)) {
    log('Debounced duplicate tracking for:', path);
    return;
  }

  const deviceType = getDeviceType();
  log('Device type:', deviceType);

  const relays = config.relays || DEFAULT_RELAYS;
  log('Using relays:', relays);

  // Generate ephemeral keypair for this request
  log('Generating ephemeral keypair...');
  const privateKey = generateSecretKey();
  const pubkey = getPublicKey(privateKey);
  log('Generated pubkey:', pubkey);

  // Create the tool call message
  const message = createToolCallMessage({
    siteUuid: config.siteUuid,
    pagePath: path,
    deviceType
  });
  log('Tool call message:', JSON.stringify(message, null, 2));

  // Create and sign the inner event
  log('Creating inner event (kind', CTXVM_MESSAGES_KIND, ')...');
  const innerEvent = createSignedEvent(
    JSON.stringify(message),
    CTXVM_MESSAGES_KIND,
    [['p', config.cvmPubkey]],
    privateKey
  );
  log('Inner event created:', innerEvent.id);

  // Gift wrap encrypt for the CVM
  log('Gift wrapping for CVM pubkey:', config.cvmPubkey);
  const wrappedEvent = giftWrap(innerEvent, config.cvmPubkey);
  log('Wrapped event created:', wrappedEvent.id);

  // Publish to relays
  log('Sending to relays...');
  const success = await sendToRelays(wrappedEvent, relays);
  log('Send result:', success);

  // Call callback if provided
  config.onTrack?.(success);
}

/**
 * Initialize the tracker
 */
export function init(options: TrackerConfig): void {
  log('init() called with options:', options);

  if (!options.siteUuid) {
    logError('siteUuid is required');
    return;
  }

  if (!options.cvmPubkey) {
    logError('cvmPubkey is required');
    return;
  }

  // Validate pubkey format (64 hex chars)
  if (!/^[0-9a-f]{64}$/i.test(options.cvmPubkey)) {
    logError('cvmPubkey must be 64 hex characters, got:', options.cvmPubkey);
    return;
  }

  config = options;
  log('Initialized for site:', options.siteUuid);
  log('CVM pubkey:', options.cvmPubkey);
  log('Relays:', options.relays || DEFAULT_RELAYS);

  // Auto-track current page
  log('Auto-tracking current page...');
  trackPageView();
}

/**
 * Auto-init from script data attributes
 */
function autoInit(script: HTMLScriptElement | null): void {
  log('autoInit() called');
  log('Script element:', script);

  if (!script) {
    log('No script element provided, cannot auto-init');
    return;
  }

  const siteUuid = script.dataset.siteUuid;
  const cvmPubkey = script.dataset.cvmPubkey;
  const relaysAttr = script.dataset.relays;

  log('Found data attributes:', { siteUuid, cvmPubkey, relaysAttr });

  if (siteUuid && cvmPubkey) {
    const relays = relaysAttr ? relaysAttr.split(',').map(r => r.trim()) : undefined;

    init({
      siteUuid,
      cvmPubkey,
      relays
    });
  } else {
    log('Missing required data attributes, not auto-initializing');
  }
}

// Capture currentScript immediately (before any async code runs)
const currentScriptElement = typeof document !== 'undefined' ? document.currentScript as HTMLScriptElement | null : null;

// Auto-init when script loads in browser
if (typeof window !== 'undefined') {
  // Pass the captured script element to autoInit
  const doAutoInit = () => autoInit(currentScriptElement);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', doAutoInit);
  } else {
    doAutoInit();
  }
}

// Export for programmatic use
export default { init, trackPageView };
