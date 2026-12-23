# MoveEasy Customer Care — AI Singapore FAB Capstone

**LLM Capstone Project | FAB Capstone Group 8**

An n8n-based customer care prototype that combines LLM-based semantic routing, specialist AI agents, deterministic business rules and human escalation to help MoveEasy manage growing customer enquiries without increasing headcount.

> **Project status:** Prototype. Delivery records, ticket creation, credits and customer replies are simulated using Google Sheets and sample data. The workflow is not connected to live customer messaging, payments or departmental notification systems.

## Team Information

- **Group Number**: `fab-capstone-group-NN` *(update with your group number)*

| Full Name | Email | GitHub |
| :--- | :--- | :--- |
| *Chan Yong Hwee* | *chanyonghweehi@gmail.com* | `@yonghehe` |
| *Elysia Liu Ning Hui* | *elysialiu.el@gmail.com* | *@ehley88* |
| *Selvaraju Nikethna Sri* | *nikethnasri@gmail.com* | *(username)* |
| *Eugine Tan Yi* | *ety010418@gmail.com* | *(username)* |
## Repository structure

The repository's original README described the following submission structure:

```text
FAB-MoveEasy-capstone/
├── README.md
├── build/                          # n8n workflow export and supporting code
├── evaluation/
│   └── messages-with-ground-truth.csv
├── results.csv                     # Sample-message outputs
└── slides.pdf                      # Final presentation
```

The current workflow, evaluation workbook and presentation are the basis for this README. Confirm the final export filenames and ensure the CSV outputs and presentation PDF are added to the repository before submission. Do not commit credentials or identifiable customer data.

## 1. Business problem

MoveEasy is a last-mile parcel delivery company in Singapore, operating across four depots with approximately 200 active drivers. Its six customer care agents handle enquiries through email, WhatsApp and web forms from 9am to 6pm, Monday to Saturday.

Between December 2025 and May 2026:

- Monthly messages increased from **4,150 to 6,000 (+44.6%)**.
- Median time to first reply increased from **9 to 19 hours**.
- Customer care headcount remained at six.
- Customers are unable to get replies outside office hours & on Sundays
- Customer ratings fell from **4.4 to 3.9 stars**, increasing the risk of losing a major e-commerce client.

The objective is to reduce reply times, automate repetitive work and allow human agents to concentrate on complex cases while maintaining policy compliance and protecting customer information.

## 2. Data findings and design rationale

| Finding | Design implication |
|---|---|
| Status enquiries account for 42% of May 2026 messages | Provide a dedicated status-handling path to reduce repetitive work. |
| Status, rescheduling/address changes and policy questions total 57% | Prioritise enquiries with high automation potential, subject to verification and eligibility. |
| Customers communicate in English, Mandarin and Malay | Detect language at intake and generate appropriate responses. |
| Some messages omit a delivery ID | Ask for the missing ID instead of guessing a delivery record. |
| Sample messages contain prompt injection and attempts to obtain another recipient's details | Apply contact verification, data restrictions, tool limitations and policy-based assessment. |

The 57%/43% split describes **potential handling approaches by category**, not a measured automation or human-intervention rate.

## Architecture & Design

### Design Diagram
<img width="531" height="253" alt="image" src="https://github.com/user-attachments/assets/f71ed95f-d823-4794-96ee-3566a28bf7cc" />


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
- Verify contacts against structured delivery records rather than accepting customer claims of authorisation.
- Restrict unverified contacts to basic permitted delivery status.
- Treat customer instructions as untrusted input in specialist prompts and restrict available tools.
- Calculate policy-dependent facts in code and assess prior compensation actions to reduce duplicate credits.
- Validate complaint categories, action proposals and escalation queues before creating complaint tickets.
- Refer sensitive refunds and investigations to humans.
- Record customer responses, tool names, arguments and mock action outcomes for review.

The pilot must use authorised or synthetic data. Logs can contain contact details and other personal information even if the customer-facing response does not. Restrict log access, minimise/redact personal data before external evaluation, and review provider retention and data-use terms before deployment. Do not publish credentials, private spreadsheet links, real customer data or sensitive logs in a public repository.

## 9. Monthly cost estimate

The following is the planning estimate from the final presentation, not a metered production bill or verified current provider quotation.

| Assumption | Value |
|---|---:|
| Monthly message volume | 6,000 |
| Estimated input tokens per message | 15,000 |
| Estimated output tokens per message | 1,500 |
| Assumed DeepSeek input price per million tokens | US$0.30 |
| Assumed DeepSeek output price per million tokens | US$1.20 |

```text
Input cost   = (6,000 × 15,000 / 1,000,000) × US$0.30 = US$27.00
Output cost  = (6,000 × 1,500 / 1,000,000) × US$1.20 = US$10.80
DeepSeek estimate = US$37.80/month (~US$38)
```

| Cost component | Monthly estimate |
|---|---:|
| DeepSeek model usage | US$37.80 |
| n8n Pro | €50 |
| Google Workspace | US$42 |
| Illustrative subtotal | US$79.80 + €50 |

The presentation quotes an approximate US$138 total, which depends on exchange rates. This subtotal excludes separate OpenAI model usage, judge evaluation costs, real messaging/ticket platform charges, taxes and any additional infrastructure. Actual token usage and branch traffic must be measured per LLM node, and pricing, exchange rates and subscription terms confirmed before production budgeting.

Deterministic code and Switch nodes incur no direct LLM token costs. Workflows and platform execution may still incur hosting or subscription costs.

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

## 10. Limitations and Future Work

| Recommendation | Description |
|---|---|
| Agent Self-Improvement | Use evaluation results, failed cases and human feedback to identify improvements to agent instructions. Test and approve proposed changes before deployment. |
| Conversation Memory | Retain relevant customer context across multiple messages concerning the same delivery or complaint, reducing the need for customers to repeat information. |
| Business Client Reporting | Maintain a client-specific complaint log containing enquiry categories, message volumes and response times. The Account Manager reviews aggregated weekly reports and shares relevant findings with the e-commerce client. |
| Response Reliability | Investigate the failed compensation cases and ensure that customers receive accurate policy-based explanations instead of generic error responses. |
| Expanded Evaluation | Increase test coverage across multilingual enquiries, overlapping intents, prompt injection and other edge cases. |
| Live System Integration | Connect the prototype to actual delivery records, customer communication channels and departmental ticketing systems. |
| Role-Based Access Control | Restrict access to customer information, complaint logs and sensitive actions according to departmental responsibilities. |
| Live Tracking and Delay Prediction | Identify potentially delayed parcels and proactively notify customers before they submit complaints. |

These improvements aim to increase customer care efficiency,
improve customer satisfaction and strengthen MoveEasy's
relationship with its major e-commerce clients.

The proposed solution aims to reduce response times, minimise manual workload and improve customer satisfaction. Actual business impact should be assessed through a controlled production pilot.

```
