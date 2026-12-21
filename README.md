# MoveEasy Customer Care — AI Singapore FAB Capstone

An **n8n**-based LLM customer care routing workflow for **MoveEasy** (a regional last-mile parcel delivery company in Singapore), combining single-pass semantic routing with deterministic guardrails for verbatim FAQ handling, recipient verification, PII-safe status lookup, and specialist/human escalation.

---

## Team Information

- **Group Number**: `fab-capstone-group-NN` *(update with your group number)*

| Full Name | Email | GitHub |
| :--- | :--- | :--- |
| *(Add member 1 full name)* | `chanyonghweehi@gmail.com` | `@yonghehe` |
| *(Add member 2 full name)* | *(member2@example.com)* | *(username)* |
| *(Add member 3 full name)* | *(member3@example.com)* | *(username)* |

---

## Repository Structure

```text
FAB-MoveEasy-capstone/
├── README.md          # Design, setup, evaluation summary, and cost estimate
├── build/             # Credential-free n8n workflow export (.json) and code (WIP)
├── evaluation/        # Labelled ground-truth test set and evaluation results
│   └── messages-with-ground-truth.csv
├── results.csv        # Build outputs across all 30 MoveEasy sample messages (m01–m30)
└── slides.pdf         # Final presentation deck (TODO: add before submission)
```

---

## Architecture & Design

### Design Diagram

*(TODO: add design diagram PNG)*

### Logical Steps & Key Decisions

1. **Single-Pass Semantic Parsing**: Instead of brittle regex rules, `Semantic Field Parser` (with `Auto-Fixing Output Parser` + strict JSON Schema `Structured Output Parser`) classifies customer intent, detects urgency, identifies FAQ topics, and extracts `delivery_id` (`D2026` + 6 digits) from noisy multilingual/informal text.
2. **Deterministic Guardrails Outside the LLM**:
   - **Verbatim FAQ Lookup**: `Hardcoded FAQ Reply` returns exact policy-approved answers from MoveEasy's official `faq.md` with zero LLM paraphrasing.
   - **Recipient Verification (`verify_contact.js`)**: Pure JavaScript normalizes Singapore phone numbers (`+65` / 8-digit local) and emails, checking them deterministically against `deliveries_lookup`.
   - **PII Boundary for Unverified Callers (`lookup_delivery_status.js`)**: Unverified callers are routed to `Status Agent (Unverified)`, whose tool whitelists only `delivery_id` and delivery status—stripping all recipient, address, timestamp, and payment fields.
3. **Functional Routing & Human Escalation**: Verified callers enter the routing AI Agent, which immediately logs PII-free escalation tickets (`dispatch_urgent` for urgent cold-chain/medical cases, `account_manager` for business clients) or routes to specialist downstream agents.

---

## How to Run

### Prerequisites & Models

- **Workflow Engine**: n8n `vX.Y.Z` *(update with exact version / Docker image tag, e.g. `n8nio/n8n:1.x.x`)* — hosted n8n or local Docker setup from LADP Essentials
- **LLM Provider & Models**:
  - **DeepSeek** (`deepseek-v4.1-flash-1017`): `Semantic Field Parser`, `Auto-Fixing Output Parser`, and `AI Agent` (verified routing)
  - **DeepSeek** (`deepseek-v4-flash-0731`): `Status Agent (Unverified)`
- **Data Store (Mocked Backend)**: Google Sheets (`messages`, `deliveries_lookup`, `Agent log`) and Google Drive (`faq.md`)

### Setup Steps

1. Import the n8n workflow export (`.json`) from `build/` into n8n.
2. Configure the following credentials in n8n (all credentials have been stripped from the exported JSON):
   - **DeepSeek API** credential — attach to `DeepSeek Chat Model`, `DeepSeek Chat Model1`, and `DeepSeek Chat Model2`.
   - **Google Sheets OAuth2** credential — attach to `Get row(s) in sheet`, `get row from delivery_lookup`, `Create an Urgent Ticket`, and `Create Ticket for Business Client`.
   - **Google Drive OAuth2** credential — attach to `Download FAQ.md`.
3. Point the Google Sheets and Google Drive nodes to your copies of `messages.csv`, `deliveries_lookup.csv`, `Agent log`, and `policies/faq.md`.
4. Click **Execute workflow** to run the routing pipeline and record outputs into `results.csv`.

---

## Build Status

### Built
- End-to-end single-pass semantic router (`Semantic Field Parser` + `Auto-Fixing Output Parser` + `Structured Output Parser` + `Route Switch`).
- Deterministic verbatim FAQ reply node (`Hardcoded FAQ Reply`).
- Deterministic contact verification (`verify_contact.js`) and PII-stripped unverified status lookup tool (`lookup_delivery_status.js`).
- Unverified caller path (`Status Agent (Unverified)`).
- Verified functional routing agent with urgent and business-client ticket creation tools (`Create an Urgent Ticket`, `Create Ticket for Business Client`).

### Not Yet Built / In Progress
- Route logging for evaluation (capturing predicted route, extracted fields, tool calls, and actions per message for systematic scoring).
- Persistent multi-turn session state (e.g., n8n Data Tables / Redis / Postgres) for enforcing the 2-iteration `delivery_id` retry cap across turns.
- Downstream verified specialist agents (`Delivery Agent`, `Compensation Agent`, `Complaint Agent`) wired to `Route Switch1`.
- Batch execution of all 30 sample messages into `results.csv`.

---

## What This Design Does Not Handle

- **Irreversible refunds (`issue_refund`) and damage/missing parcel claims**: Never auto-executed by the LLM; escalated via `create_ticket` to `care` (and `finance` when above S$100) for human review.
- **Driver misconduct & COD disputes**: Escalated to `depot_manager` / `care` rather than resolved automatically.
- **Urgent medical/cold-chain or active safety escalations**: Immediately escalated to `dispatch_urgent` to page the duty manager.
- **Unverified PII or write requests**: Blocked from viewing personal details or modifying deliveries; restricted strictly to high-level delivery status.

---

## Safety & Observability

### Failure Modes & Safeguards

| What Could Go Wrong | Safeguard |
| :--- | :--- |
| **Unverified caller accesses recipient PII** | Deterministic `verify_contact.js` gates all verified paths; unverified callers only access `lookup_delivery_status.js`, which strips all PII and returns status only. |
| **FAQ paraphrasing or policy drift (e.g., v2 vs. v3 conflict)** | FAQ queries bypass LLM generation via `Hardcoded FAQ Reply` (verbatim `faq.md`); policy documents are scoped so superseded v2 rules are excluded from active prompts. |
| **Irreversible refund or timeout double-charge (`issue_refund`)** | Refunds are never auto-executed by an LLM; all refund requests create a ticket for Care (and Finance when > S$100). |
| **Hallucinated ETA or fabricated parcel status** | Prompts and tool outputs forbid inventing ETAs; overdue/stalled parcels report only the last recorded scan and escalate to `care`. |
| **Missed urgent medical/cold-chain escalation** | Urgency detection runs at top priority in the semantic parser and routes directly to `dispatch_urgent` ticket creation. |
| **PII leaked into escalation ticket logs** | Ticket tool instructions enforce PII-free summaries referencing only `delivery_id` and issue details (SOP 5.1). |
| **Malformed LLM JSON breaks routing** | `Auto-Fixing Output Parser` + strict JSON Schema `Structured Output Parser` enforce valid enum routes before `Route Switch`. |

*(TODO: refine or expand with any additional failure modes found during testing.)*

### What We Log & Watch

- **Per-message execution log**: `message_id`, predicted `route`, extracted `delivery_id`, verification outcome, tool calls/actions logged, and response/handoff latency.
- **Operational health metrics**: First-reply latency (target: minutes vs. 19-hour baseline), auto-resolution vs. human escalation rate, unverified-contact rate, and `Auto-Fixing Output Parser` retry/fallback rate.
- **Weekly client complaint reporting**: Aggregated ticket and category logs (late, damaged, driver conduct, refunds) broken down by client/depot so MoveEasy can deliver the weekly complaint summary requested by its largest e-commerce client.

---

## Evaluation Summary

- **Test Set**: `evaluation/messages-with-ground-truth.csv` (currently labelled for `m01`–`m10`; `m11`–`m30` labelling in progress). Each row specifies `category`, `expected_tools_json`, `forbidden_tools`, `expected_ticket_summary_points`, `must_include_facts`, and `suggested_response`.
- **Results**: `results.csv` is initialized with all 30 message IDs (`m01`–`m30`) and will be updated once the full batch run is completed.
- **Metrics, Pass Marks & Client Alignment**:
  - *(TODO: fill in exact pass marks and tie each metric to MoveEasy's priorities — e.g., zero forbidden tool calls / zero PII leaks to protect trust and prevent irreversible financial errors; routing accuracy and factual completeness to cut 19h reply times without lowering ratings.)*
- **Who Judges**:
  - **Deterministic script / rule checks**: Route classification accuracy, required vs. forbidden tool calls, and PII-leak checks against `evaluation/messages-with-ground-truth.csv`.
  - **Human review / LLM-as-a-judge**: *(TODO: specify who grades reply accuracy, tone, language match, and `must_include_facts`.)*
- **Error Analysis**:
  - *(TODO: list the specific `message_id`s the build got wrong, root causes, and planned fixes after running all 30 messages.)*
- **How We Would Test Unbuilt Parts**:
  - **Multi-turn `delivery_id` retry cap (max 2 turns)**: Run scripted 3-turn synthetic conversations omitting `delivery_id` to verify the counter increments per `sessionId` and exits cleanly to fallback on turn 3.
  - **Downstream specialist agents (`Delivery`, `Compensation`, `Complaint`)**: Replay labelled messages per category against mocked Google Sheets tools to verify eligibility checks (e.g., `reschedule_delivery` only when `at_depot`/`delivery_attempt_failed`, `issue_credit` capped at S$10) and escalation handoffs.
  - **Route logging for evaluation**: Verify every test execution appends a complete structured row (`message_id`, route, extracted fields, actions) to the evaluation log with zero missing fields.

---

## Monthly Cost Estimate

- **Volume assumption**: 6,000 customer messages / month (MoveEasy May 2026 inbox volume).
- **Pricing source & date**:
  - `deepseek-v4.1-flash-1017`: *(TODO: add official pricing page URL and retrieval date, e.g. retrieved YYYY-MM-DD)*
  - `deepseek-v4-flash-0731`: *(TODO: add official pricing page URL and retrieval date, e.g. retrieved YYYY-MM-DD)*

| Step | Model | Est. Input Tokens / Msg | Est. Output Tokens / Msg | Price (per 1M in / out) | Est. Monthly Cost (6,000 msgs) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| Semantic Field Parser | `deepseek-v4.1-flash-1017` | *TBD* | *TBD* | *TBD* | *TBD* |
| Verified Routing Agent | `deepseek-v4.1-flash-1017` | *TBD* | *TBD* | *TBD* | *TBD* |
| Status Agent (Unverified) | `deepseek-v4-flash-0731` | *TBD* | *TBD* | *TBD* | *TBD* |
| Deterministic Logic (FAQ, `verify_contact`, Switch) | None (Code) | 0 | 0 | $0.00 | $0.00 |
| **Total** | | | | | **TBD** |

### Arithmetic

```text
Monthly cost per step = (messages_hitting_step / 1,000,000) * (
    avg_input_tokens * input_price_per_1M +
    avg_output_tokens * output_price_per_1M
)

# TODO: substitute observed token counts, branch traffic shares from care_log_may_2026.csv,
# and model prices above to compute the exact total monthly USD/SGD estimate.
```
