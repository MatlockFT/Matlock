# U.S. regional coverage audit — 2026-12-04

Baseline from main ebdc322aff9fb2ed980012de7416ae0ed48020b3 and updater job 145473265224.

- 66 regional records, 66 in generated U.S. map; 22 declared sources. This is internal map coverage only.
- 39 records attributed to Sherdog; 12 Nitro; 4 CAMO; 11 direct promotion calendars.
- 10 sources reported parsed events; 11 reported no parsed future events; CAMO returned HTTP 404. Successful overall job does not prove source completeness.
- 4 events had a start or session time and 5 had a viewing URL in the separate viewing file. A provider landing page is not necessarily a direct stream.
- CAMO moved from the legacy path to https://camomma.org/events. New calendar has 30 upcoming listings across two pages: https://camomma.org/events?page=2. The first page has 15 entries; exact date/title comparison identifies only 559 Fights 129 (Dec 6) and SSP MMA (Dec 12) in the dataset. Other entries need reconciliation; Feb 7 is listed as 559 Fights 131 by CAMO, while the map labels that date 559 Fights 130. Do not blindly retain legacy results or add duplicate records.
- CFFC: BJJ 18 is in the dataset; investigate non-MMA leakage and remove only after confirming event type.
- Ring of Combat 92 parsed successfully in the current run. Ticketmaster confirms 8:30 PM ET; Grabaka lists Swerve Combat; playback untested.

## Next work
1. Repair CAMO extraction against its current rendered calendar/API, paginate, test and reconcile event IDs, dates and venue; preserve verified fallback on failure.
2. Add independent benchmark candidate records from Tapology, Sherdog, official promotions, commissions and stream calendars with evidence, discipline, country and observation time. Compare deduplicated confirmed candidates against canonical data; do not treat one aggregator as ground truth.
3. Capture pre-merge event-level source observations, rejection reasons, and matching provenance. Investigate overly broad same-date promotion deduplication.
4. Expand promotion registry and commission coverage by jurisdiction; distinguish official monitoring, aggregator-only and inactive/unknown.
5. Measure external recall by scope and time window, broadcast and start-time coverage, and source health over multiple runs. Compare generated data against deployed browser output separately.

This change adds only an internal per-run reporting artifact; no automatic publication of findings, event modifications, new source adapters or deployment claims.
