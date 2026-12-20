# Changelog

## Unreleased

- verify the readable OpenVPN `accountPassword` boolean after `updateClientToSiteVpnServer` instead of treating it as a write-only secret
- one-to-one NAT write tools read existing rules through the existing `listOneToOneNatRules` operation instead of a duplicate implementation
- explain the controller's `General error.` from the gateway ACL list (`listOsgAcls`, and the `updateGatewayAcl`/`deleteAcl` lookups): on controller 6.2.14.11 the Open API fails the whole list when a stored gateway ACL rule has no state mode, a controller NullPointerException rather than a request problem
- `getApRadios` returns the controller's `ApRadiosDetail` object (per-band `radioTraffic*` counters and `wp*` live channel, power and utilisation) instead of always returning `[]` (#28)
- event and alert log tools (`listSiteEvents`, `listSiteAlerts`, `listGlobalEvents`, `listGlobalAlerts`) always send the time window the controller requires: the last 24 hours by default, or `windowHours` (1–720), or both inclusive millisecond `startTime`/`endTime`. One bound, a reversed window, seconds values and mixing bounds with `windowHours` are rejected before any request. Results echo the applied `window`. New `module` filter (case-sensitive) and `resolved` filter for alerts. `searchKey` is deprecated, ignored and returns a warning (#34, reported by 3r1cKBS)
- log records and log notification settings expose the event type code as `logKey` instead of a masked `key` (event/alert list tools, `diagnoseLogs`, `getLogSettingForSite`/`Global`, their V2 variants and the audit log settings)
- fix ten read tools that always failed with HTTP 400 because they omitted spec-required query parameters (#34):
  - `getDashboardSwitchSummary`, `getDashboardTrafficActivities`, `getDashboardTopCpuUsage`, `getDashboardTopMemoryUsage`, `getDashboardMostActiveSwitches` and `getDashboardMostActiveEaps` send a Unix-seconds `start`/`end` window: optional, both or neither, default the last hour. `getDashboardWifiSummary` and the deprecated `getWanUsageStats`/`getTrafficStats` accept the same window
  - `listSiteThreatManagement` sends `archived` (default `false`) and a Unix-seconds window (default the last 24 hours; it was documented as milliseconds), and adds `severity` and `sortTime` filters
  - `getTopThreats` sends a Unix-seconds `startTime`/`endTime` window (default the last 24 hours) and returns the controller's `{ geo, classification }` object
  - `listUpgradeOverviewFirmwares` sends `channel` (0 stable by default, 1 RC, 2 beta)
  - `listAllSsids` sends `type` (1 AP, 2 wireless router, 3 both by default) and returns WLAN groups with their SSID lists; the old description of security and band-steering fields was wrong
- `getPastClientNum` still takes Unix seconds but sends milliseconds, because controller 6.3.0.111 reads this endpoint in milliseconds despite the spec; it returned zero counts before. `getPastClientNum`, `getTrafficDistribution`, `getRetryAndDroppedRate`, `getIspLoad` and the deprecated `getGlobalSecuritySetting` reject millisecond values and reversed windows, which the controller would answer with silently empty data
- an HTTP 400 with a non-JSON body (the controller's HTML error page) now reports the method and redacted path and says a required parameter may be missing, instead of `Request failed with status code 400`
- remove the duplicate traffic-activities client method; `getWanUsageStats` delegates to the dashboard operation
- `getThreatCount` describes the severity levels the controller returns (`critical`, `major`, `moderate`, `minor`, `low`)
- `getThreatList` accepts every documented `severity` level, 0 Critical to 4 Low (it stopped at 3 and called level 2 "Concerning"); the grid tunnel-stats client methods require the spec-required `type`
- add a spec-conformance regression test (`tests/spec/requiredQueryParams.test.ts`) that sends each covered operation with minimal arguments and checks every spec-required query parameter is present and every sent parameter is documented

## 0.19.0-rc.2 - 2026-11-11

- bundle a network/shield icon and advertise it in MCP server metadata for compatible clients
- update `follow-redirects` to its patched compatible version
- add 68 preview-first networking tools for parity with the UniFi MCP server's networking workflows: LAN networks, switch port profiles, WLAN groups and SSIDs, group profiles, mDNS rules, port forwarding, one-to-one NAT, static and policy routes, LAN DNS, DDNS, UPnP/ALG/SNMP, URL and MAC filtering, attack defense, IDS/IPS, VPN update/delete, device locate/provision/adopt (default login only)/upgrade, PoE recovery, client rename/lock-to-AP, hotspot client authorization and voucher groups
- generate strict request schemas from the official OpenAPI specs and validate controller-enforced requirements before preview
- share one mutation engine for conflict checks, single writes, error-coded controller rejections and bounded readback verification
- fix `listSiteToSiteVpns` and `listGroupProfiles`, which failed on controllers returning bare arrays
- incorporate PR #13 by Cracker8x; add the read-only `listSitesSettingIotDevices` tool (`devices-general`) listing devices that support Bluetooth/iBeacon advertising
- record exploratory live-controller findings (not release validation) in [networking writes validation](docs/operations/networking-writes-validation.md)

Automated checks and packaging evidence: [rc.2 validation](docs/operations/0.19.0-rc.2-validation.md). Disposable-controller/hardware validation remains pending; this is a prerelease and does not update `latest`.

## 0.19.0-rc.1 - 2026-10-24

- default all writes to preview, separate explicit recovery permissions, and distinguish submitted changes from verified readback
- serialize request pacing, share token acquisition, bound read retries/pagination, reject malformed envelopes, recover site discovery and normalize client identity with ambiguity checks
- add typed AP radio, restricted SSID basic-setting and guarded switch-port workflows with bounded semantic verification and partial outcomes
- add enabled-operation search/schema discovery, optional compact dispatch, hidden legacy aliases and capability metadata
- add Wi-Fi, log and camera-client diagnostic composition with timestamps and incomplete-evidence reporting
- incorporate PR #10 by q759k6n9pm-hash; extend shared redaction, restrict optional tool headers, add private CA trust and disable redirects
- remove an unregistered duplicate device-stats implementation, verify README inventory against runtime registration, expand protocol/regression coverage and update compatible dependencies
- document migration, issue #11 registry findings and operation-specific validation; Zod has a remaining high advisory, and stable write-tool release awaits disposable-controller/hardware evidence

See [migration](docs/operations/0.19-migration.md) and [validation](docs/operations/0.19-validation.md). This candidate does not upgrade the live installation.

## 0.18.0 - 2026-10-20

- added site auto-discovery when neither a tool argument nor `OMADA_SITE_ID` supplies a site: single-site controllers are selected automatically; controllers with no sites or multiple sites return an explanatory error
- added `createSwitchAcl` and `updateSwitchAcl` tools with schema validation, dry-run previews, and existing-rule checks for updates
- expanded the default `safe-read` profile with firewall ACL and traffic read tools
- reorganized README tool tables into collapsible read and write sections
- configured repository engineering skills with GitHub Issues, default triage labels, and single-context domain documentation conventions
- updated CI and publishing actions to releases using the Node.js 24 runtime
- synchronized package and lockfile versions for the release

## 0.17.0 - 2026-04-05

- added explicit two-step `confirmDangerous` confirmation gate to all four restore tools (`restoreController`, `restoreControllerFromFileServer`, `restoreSites`, `restoreSitesFromFileServer`) — irreversibility warning surfaces before any execution
- fixed three API contract bugs: `getRogueApExport` format values corrected to spec (`'0'`/`'1'`), threat API timestamps converted to seconds, `getThreatList` site scoping via `siteList` param
- expanded `ops-write` capability profile to include `maintenance:rw`, `logs:r`, `network-wan:r`, `security-threat:r`, `vpn:r`
- documented `confirmDangerous` scope and limitations in `CLAUDE.md` and `README.md`
- added `AGENTS.md` symlink to `CLAUDE.md` for cross-agent instruction pickup
- fixed Docker publish workflow to use dynamic repository owner

## 0.16.0 - 2026-04-03

- promoted the hardened Omada MCP platform to a stdio-first production baseline
- completed Phase 3 administrative tooling for AP, gateway, DHCP, ACL, and traffic-control workflows
- aligned server version reporting with package metadata
- tightened legacy HTTP mode so it remains loopback-only even when explicitly enabled for lab use
- refreshed README, Docker README, and AI-agent instructions to match the current platform behavior
- strengthened CI with symlink validation and cleaned release metadata for the published package and container image
