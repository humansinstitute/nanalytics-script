# Backlog

## Future Features

### Referrer Tracking
- Add `document.referrer` to track traffic sources
- Would require adding `referrer` field to `record_visit` tool call
- Useful for understanding where visitors come from (search engines, social media, direct links)

### SPA Route Change Detection
- Auto-detect route changes via History API (`pushState`/`popState`)
- Would eliminate need for manual `trackPageView()` calls in SPAs
- Consider framework-specific integrations (React Router, Vue Router, etc.)

### Offline Support
- Queue events when offline using IndexedDB
- Replay when connection restored
- Consider retry logic with exponential backoff

### Custom Events
- Allow tracking custom events beyond page views
- e.g., button clicks, form submissions, scroll depth

### Session Tracking
- Generate session ID to group page views
- Track session duration, pages per session

### Performance Metrics
- Core Web Vitals (LCP, FID, CLS)
- Page load time
- Time to first byte
