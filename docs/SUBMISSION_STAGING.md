# Submission verification · December 15, 2026 HST

The local main baseline was 3312e2d. Staging uses the existing Worker, D1 and private R2 bindings, with the existing dataset binding separate. No new service, production deployment, dataset operation or billing change was needed.

| Evidence | Outcome |
|---|---|
| Local tests | Lint, TypeScript, 23 unit tests, seven authentication and submission integration checks, the dataset integration suite, three Python test groups and the hosted portal export passed. The tests included concurrent claim exclusion, receipt isolation, role denial, wrong file types, quotas, synthetic R2 failure, restart persistence, export retries and production photo and submission locks. |
| Hosted synthetic rehearsal | Version 4cd3de40-f1ca-465c-bec2-200170213927 at 8037033. Four simultaneous staging transfers and finalizations completed in 4.175 seconds after draft creation, including a repeated successful PUT. Tasks were detection, tracking and two predictions. |
| Negative cases | Closed window, unauthorized preliminary access, wrong extension, malformed JSON, invalid ZIP, oversize selection, truncated body and cross-team receipt/file requests denied. The harness initially expected 413 for truncation. HTTP 400 was correct for a shorter body. Resuming the same saved drafts succeeded. |
| Persistence and export | Reread history and files after closure. The authenticated organizer selected four receipts, retrieved the manifest and verified four exact original byte streams in one offline export. Only synthetic data was exercised. |
| Organizer browser | Seven checks in the portal. Valid detection, tracking and prediction passed. Invalid prediction envelope, broken JSON and invalid ZIP each produced the expected controlled error. Removing reference configuration returned unavailable. The official receipt list did not change. |
| Final candidate | Version b09168ae-33d6-4e4e-ab54-93ef5532d321 at 86c9ce2. Corrected the always-closed copy and synthetic acknowledgement, checked resubmission policy again at finalization and added browser syntax checks above 256 KiB. All local suites passed against the resulting code. |
| Final hosted checks | At 390 px, closed state hid upload controls, refreshing after opening revealed three sections, a browser connection reset was retried, the ZIP finalized and history persisted after closure with no horizontal overflow. The actual standalone runner automatically processed an additional invented prediction through pending, processing and passed. |
| Storage | Nine migrations applied. Staging public bucket URL disabled and no bucket custom domains. Anonymous identity was never used to provision or inspect submissions. Existing synthetic demo organizer and four staging teams completed required first sign-in. No production credentials changed. |
| Production read-only check | Worker version 65825dad-ea14-4630-97ef-9790657af845, eight migrations, submissions disabled, no configured times, resubmission flag on, 4 MiB per file, 16 MiB per batch, 64 MiB per team. The private submission bucket has no public URL or custom domain. No production submission contents were read. |

## Capacity

Invented data used six sequences of 75, 72, 43, 46, 31 and 73 frames. The ZIP examples used 40 boxes per frame. Prediction load fixtures used 226 overlapping windows, 10 observed frames and 10 future positions. The load fixtures test transport only. A separate invented 20-frame reference exercised Lukas's authoritative formatter.

| File | Bytes | Default 4 MiB |
|---|---:|---|
| Detection ZIP | 638,731 | Passed |
| Tracking ZIP | 626,272 | Passed |
| Prediction JSON, 20 tracks per window | 2,482,901 | Passed |
| Prediction JSON, 40 tracks per window | 4,938,381 | Rejected at manifest creation |

Participant sizes and actual track density remain unknown. Obtain sizes privately and confirm whether 4 MiB is sufficient. The current database constraint and sample checker both cap files at 8 MiB. The batch setting cannot override the per-file limit. The official pipeline streams large originals and leaves full syntax verification pending for direct API clients. No scoring was attempted.

On the final candidate the first capacity retry encountered the normal staging login throttle after repeated testing. The settings cleanup restored closed defaults. After the throttle expired normally, a temporary staging setting of 8 MiB admitted the 4,938,381-byte prediction. Upload and finalization took 3.209 seconds and the organizer export matched the original bytes. This was a single larger transfer. Neither a full 8 MiB file nor four simultaneous near-limit predictions were tested. Staging was verified closed afterward with the original 4,194,304-byte cap and no deadline.

## Decision

Ready for organizer rehearsal at [staging](https://cdc2026-portal-staging.cirp-lab.workers.dev/admin/submissions/). Hold production opening until the owner authorizes deployment, decides actual submission limits, window, retention and attempt policy, and confirms the readiness checks in [the operator guide](SUBMISSION_OPERATIONS.md). The production source snapshot has no access to the new panel until deployment. Preliminary checks never certify scoring eligibility. Verify real samples privately only after storage authorization and local configuration.
