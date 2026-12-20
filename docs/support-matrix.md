# Support and validation matrix

| Surface | 0.19.0-rc.2 evidence | Limit |
| --- | --- | --- |
| stdio / MCP catalog | Local SDK protocol and schema tests | Client host approval policies remain external |
| Request/auth/pagination | Unit and local HTTP contracts | Live controller/firmware behavior varies |
| Software controller 6.2.14.11 | Existing installation confirmed; candidate observations in validation record | Selected reads/previews only, not all operations |
| New radio/SSID/switch apply paths | Official tag specs and mocked contract tests | Disposable controller and adopted hardware tests pending |
| Networking write tools | Spec-checked routes, generated schemas and mocked contracts; a one-off owner-requested exploratory run on an ER605 + EAP site ([record](operations/networking-writes-validation.md)) | Not release-validated: disposable-controller evidence pending for all write paths; no switch, VPN or static-WAN evidence |
| Server icon | SDK initialization tests and extracted-package stdio smoke | Display depends on MCP host support |
| Gateway ACL list (`listOsgAcls`) | Live read on 6.2.14.11 returns `General error.`; the controller log shows a NullPointerException on a stored rule with no state mode | Controller defect: the official endpoint cannot list gateway ACLs until that rule is fixed or TP-Link patches the controller. EAP and switch ACL lists are unaffected |
| Event/alert log windows (#34) | Read-only GETs on software controller 6.3.0.111 (2026-12-20): `timeStart`/`timeEnd` are required, in inclusive Unix milliseconds; `module` is case-sensitive; alerts accept `resolved` | Omitting the window returns HTTP 400. Other firmware not checked |
| Dashboard time-range reads (#34) | Read-only GETs on 6.3.0.111 (2026-12-20): switch summary, traffic activities, top CPU/memory and most active switches/EAPs require a Unix-seconds `start`/`end` window | Omitting the window returns HTTP 400 |
| `getPastClientNum` units | Read-only GETs on 6.3.0.111 (2026-12-20): the controller reads `start`/`end` as milliseconds, although the spec says seconds | The tool takes seconds and sends milliseconds. Other firmware unverified |
| Controller-level HTTP 400 bodies | 6.3.0.111 software controller returns a Tomcat HTML page; issue #34 reports JSON envelopes from OC200 6.3.0.112 | Non-JSON 400s are reported as a likely missing or malformed parameter |
| Other software/hardware controllers | Not newly validated by this candidate | Verify each operation before granting write access |
| HTTP transport | Loopback lab only | Not production supported |
| Private GUI APIs / OC200 fallback | Not implemented | `compatibility` is a deprecated profile alias |

Use official Open API routes only. Availability in the catalog is not proof of controller or firmware support. See [rc.2 automated validation](operations/0.19.0-rc.2-validation.md) and [earlier release validation](operations/0.19-validation.md) for observed results, and [release readiness](operations/release-readiness-checklist.md) for promotion gates.
