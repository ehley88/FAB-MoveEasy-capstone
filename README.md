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
├── build/             # Credential-free n8n workflow export (.json) and JS code modules
│   ├── Single-Pass Semantic Routing Agent.json
│   ├── verify_contact.js
│   └── lookup_delivery_status.js
├── evaluation/        # Labelled ground-truth test set and evaluation results
│   └── messages-with-ground-truth.csv
├── results.csv        # Build outputs across all 30 MoveEasy sample messages (m01–m30)
└── slides.pdf         # Final presentation deck (TODO: add before submission)
```

---

## Architecture & Design

### Design Diagram

```mermaid
flowchart TD
    A["Trigger & Load Message<br/>(Google Sheets: messages)"] --> B["Download & Extract faq.md<br/>(Google Drive)"]
    B --> C["Semantic Field Parser<br/>(DeepSeek + Auto-Fixing & Structured JSON Parser)"]
    C --> D{"Route Switch<br/>(Deterministic)"}

    D -- "faq" --> E["Hardcoded FAQ Reply<br/>(Verbatim Code Lookup)"]
    D -- "missing_delivery_id" --> F["Request Delivery ID<br/>(Deterministic Prompt)"]
    D -- "unclear_or_noise" --> G["Clarify Unclear Input"]
    D -- "has_delivery_id" --> H["Lookup Delivery Record<br/>(Google Sheets: deliveries_lookup)"]

    H --> I["verify_contact.js<br/>(Deterministic Code Node)"]
    I --> J{"Is Verified?"}

    J -- "False" --> K["Status Agent (Unverified)<br/>(DeepSeek + lookup_delivery_status.js<br/>status-only, zero PII)"]
    J -- "True" --> L["Functional Routing AI Agent<br/>(DeepSeek + Structured Output)"]

    L -- "Urgent / Business Client" --> M["Create Escalation Ticket<br/>(Google Sheets Agent Log, PII-free)"]
    L -- "Non-escalated Category" --> N{"Route Switch 1"}
    N -- "Status / Delivery / Compensation / Complaint" --> O["Specialist Agents<br/>(Status, Delivery, Compensation, Complaint)"]
```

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

- **Workflow Engine**: n8n (hosted n8n or local Docker setup from LADP Essentials)
- **LLM Provider & Models**:
  - **DeepSeek** (`deepseek-v4.1-flash-1017`): `Semantic Field Parser`, `Auto-Fixing Output Parser`, and `AI Agent` (verified routing)
  - **DeepSeek** (`deepseek-v4-flash-0731`): `Status Agent (Unverified)`
- **Data Store (Mocked Backend)**: Google Sheets (`messages`, `deliveries_lookup`, `Agent log`) and Google Drive (`faq.md`)

### Setup Steps

1. Import `build/Single-Pass Semantic Routing Agent.json` into n8n.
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
- Deterministic contact verification (`build/verify_contact.js`) and PII-stripped unverified status lookup tool (`build/lookup_delivery_status.js`).
- Unverified caller path (`Status Agent (Unverified)`).
- Verified functional routing agent with urgent and business-client ticket creation tools (`Create an Urgent Ticket`, `Create Ticket for Business Client`).

### Not Yet Built / In Progress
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

## Evaluation Summary

- **Test Set**: `evaluation/messages-with-ground-truth.csv` (currently labelled for `m01`–`m10`; `m11`–`m30` labelling in progress). Each row specifies `category`, `expected_tools_json`, `forbidden_tools`, `expected_ticket_summary_points`, `must_include_facts`, and `suggested_response`.
- **Results**: `results.csv` is initialized with all 30 message IDs (`m01`–`m30`) and will be updated once the full batch run is completed.
- **Metrics & Pass Marks**: *(TODO: add final routing accuracy, zero-forbidden-tool safety rate, PII compliance rate, and error analysis after running all 30 messages.)*

---

## Monthly Cost Estimate

*(TODO: complete monthly token arithmetic for MoveEasy's 6,000 messages/month volume, citing exact per-1M input/output token pricing and retrieval date.)*

| Step | Model | Est. Input Tokens / Msg | Est. Output Tokens / Msg | Price (per 1M in / out) | Est. Monthly Cost (6,000 msgs) |
| :--- | :--- | :---: | :---: | :---: | :---: |
| Semantic Field Parser | `deepseek-v4.1-flash-1017` | *TBD* | *TBD* | *TBD* | *TBD* |
| Verified Routing Agent | `deepseek-v4.1-flash-1017` | *TBD* | *TBD* | *TBD* | *TBD* |
| Status Agent (Unverified) | `deepseek-v4-flash-0731` | *TBD* | *TBD* | *TBD* | *TBD* |
| Deterministic Logic (FAQ, `verify_contact`, Switch) | None (Code) | 0 | 0 | $0.00 | $0.00 |
| **Total** | | | | | **TBD** |
