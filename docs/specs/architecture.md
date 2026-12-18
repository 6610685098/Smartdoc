# Smartdoc — System Architecture Specification

## 1. System Overview

**Smartdoc** is an AI-powered system designed for creating, editing, managing, sharing, and reviewing Thai government documents. The platform supports over 15 official government document types (such as หนังสือภายนอก, หนังสือภายใน, คำสั่ง, ประกาศ, ระเบียบ, บันทึกข้อความ, and รายงาน) strictly aligned with the Thai Prime Minister's Office Regulations on Correspondence Procedures (ระเบียบสำนักนายกรัฐมนตรีว่าด้วยงานสารบรรณ).

### 1.1 Technology Stack
* **Runtime & Package Manager**: **Bun** (Fast all-in-one JavaScript/TypeScript runtime and native workspace package manager). All project scripts, package management, and executions strictly use `bun`, `bun run`, `bun test`, and `bunx`.
* **Frontend**: Next.js (App Router, TypeScript, TailwindCSS), integrated with `docx-editor.dev` for native document rendering and rich typography.
* **Backend**: NestJS (TypeScript, Modular Architecture, REST API / SSE / WebSockets) running on Bun.
* **Database**: PostgreSQL 15+ (with native `JSONB` support and GIN indexing).
* **ORM**: Prisma ORM with strict type generation and migration workflows (`bunx prisma`).
* **AI Engine**: Google Gemini API (Gemini 1.5 Pro / Flash) for drafting, formal government language conversion (ภาษาราชการ), rewriting, and side-chat interactions.
* **Document Export**: On-the-fly streaming converters for DOCX and PDF formats.

---

## 2. Document Editing UI & User Experience

The document workspace uses a modern split-screen layout:

```text
┌──────────────────────────────────────────────┬─────────────────────────────────────────────┐
│                                              │                                             │
│               DOCX Editor                    │                AI Side Chat                 │
│         (Powered by docx-editor.dev)         │                                             │
│                                              │ ┌─────────────────────────────────────────┐ │
│ ┌──────────────────────────────────────────┐ │ │ Chat History & Task Sessions            │ │
│ │ [Block: blk_01] บันทึกข้อความ              │ │ ├─────────────────────────────────────────┤ │
│ │                                          │ │ │ User: "ช่วยปรับย่อหน้านี้ให้เป็นภาษาราชการ" │ │
│ │ [Block: blk_02] ส่วนราชการ: กองการศึกษา    │ │ │ Target: [blk_04]                       │ │
│ │                                          │ │ │                                         │ │
│ │ [Block: blk_03] ที่: นร 0101/            │ │ │ Gemini: "ข้อเสนอแนะฉบับแก้ไข..."        │ │
│ │                                          │ │ │ [Accept]  [Reject]                      │ │
│ │ [Block: blk_04] เรื่อง: ขออนุมัติจัดซื้อ...  │ │ ├─────────────────────────────────────────┤ │
│ │ (Selected for AI Inline / Suggestion)    │ │ │ Fixed Form Variables                    │ │
│ └──────────────────────────────────────────┘ │ │ • วันที่: 9 ตุลาคม 2569                   │ │
│                                              │ │ • เรียน: ปลัดกระทรวง...                   │ │
│                                              │ └─────────────────────────────────────────┘ │
└──────────────────────────────────────────────┴─────────────────────────────────────────────┘
```

---

## 3. Architectural Decision Records (ADRs)

### ADR-001: Pure User-Centric Multi-Tenancy for MVP
* **Context**: Thai public agencies have complex administrative tiers (กระทรวง $\rightarrow$ กรม $\rightarrow$ กอง $\rightarrow$ ฝ่าย). Modeling hierarchical organizational tenancies and role assignments introduces significant onboarding friction.
* **Decision**: Eliminate the `Organization` table for MVP. Smartdoc operates as a personal user SaaS (like Google Docs or Microsoft Word Online). Every user owns their documents directly and collaborates via share links.
* **Consequences**: Fast development velocity, simple authentication, and zero tenant-isolation overhead. B2B organizational hierarchies can be introduced in future enterprise tiers without breaking user-level document ownership.

### ADR-002: Hybrid Document Content Storage (JSONB AST)
* **Context**: Official government documents contain complex hierarchical layouts (headers, crest images, tables, signature columns, indented paragraphs). Breaking these into normalized SQL tables (`DocumentBlock`, `BlockAttribute`) introduces massive join complexity, slow load times, and transaction bottlenecks.
* **Decision**: Store the active document content as an Abstract Syntax Tree (AST) array inside a PostgreSQL `JSONB` column (`Document.content`). Each block maintains a persistent, client-generated UUID/nanoid `block_id`.
* **DOCX editing**: Store the editor's working DOCX bytes in `Document.workingDocx`. A save updates the DOCX, the projected AST, and the editor revision atomically. The editor reopens the DOCX bytes and automated document workflows read the AST at the same revision.
* **Consequences**: Atomic document read/write in a single SQL query, seamless compatibility with Next.js state and `docx-editor.dev`, while `block_id` strings provide stable foreign references for AI prompts and suggestions.

### ADR-003: Form Variable Snapshot Pattern
* **Context**: Government templates define standard metadata fields (e.g., `เลขที่หนังสือ`, `วันที่`, `เรื่อง`, `เรียน`). If a government regulation updates a template definition in the future, existing historical documents must never break or mutate.
* **Decision**: When a document is created from a `Template`, the document freezes a complete copy of the variable definitions and schema in `Document.variables` (`JSONB`). User inputs are stored within this frozen snapshot.
* **Consequences**: Complete immutability of historical records, decoupling documents from live template evolution.

### ADR-004: Token-Based Link Collaboration
* **Context**: Documents need to be shared across officers, reviewers, and external stakeholders without requiring complex organizational permission setups.
* **Decision**: Provide token-based shareable URLs (`DocumentShareLink`) with granular permissions (`VIEWER`, `COMMENTER`, `EDITOR`), optional password protection (bcrypt), and optional expiration timestamps.
* **Consequences**: Flexible collaboration matching the simplicity of Google Docs, with minimal schema complexity.

### ADR-005: Multi-Session AI Side Chat & Block Targeting
* **Context**: Users interact with AI iteratively across different sections of a document (e.g., drafting preamble vs. reviewing financial justification).
* **Decision**: Support multiple `AiConversation` threads per document. Each `AiMessage` records optional `target_block_id` and `selected_text` metadata, alongside execution telemetry (tokens, model, latency).
* **Consequences**: Clean organization of chat history, enabling multi-topic workflows and comprehensive AI cost observability.

### ADR-006: Dedicated Relational AI Suggestions (Track Changes)
* **Context**: Users need to review AI-generated revisions before applying them to official documents.
* **Decision**: Implement a dedicated `DocumentSuggestion` table with states `PENDING`, `ACCEPTED`, `REJECTED`, referencing the stable `block_id`.
* **Consequences**: When accepted, the frontend updates the block in `Document.content` and flags the suggestion as `ACCEPTED`. When rejected, the block remains unchanged and the suggestion is flagged `REJECTED`.

### ADR-007: On-the-Fly Streaming Document Export
* **Context**: Generating DOCX and PDF files.
* **Decision**: Backend generates export files on demand and streams them directly to the client HTTP response. PDF conversion uses either the editor's current DOCX bytes or the saved document revision. Export files have no database records or S3 buckets in the MVP.
* **Consequences**: Zero storage cost and no stale file synchronization issues.

### ADR-008: Soft-Delete with Manual Hard-Delete
* **Context**: Government documents must be safeguarded against accidental deletion.
* **Decision**: Deleting a document sets `status = TRASH` and updates `deleted_at`. Users can restore documents from the Trash. Hard delete is an explicit manual action by the owner, which cascades (`CASCADE`) to all child versions, chats, and suggestions.

---

## 4. Key System Workflows

### 4.1 Document Creation Workflow
```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Frontend as Next.js (Client)
    participant Backend as NestJS API
    participant DB as PostgreSQL

    alt General Announcement (ประกาศทั่วไป)
        Frontend->>Backend: GET /api/documents/announcement-template
        Backend->>DB: Find active system template and active document type
        Backend-->>Frontend: Return template and form definitions
        User->>Frontend: Select ประกาศทั่วไป and enter agency, subject, and optional body, date, signer name and position
        Frontend->>Backend: POST /api/documents/templates/:templateId
        Backend->>DB: Resolve the active Announcement template and its type
        Backend->>Backend: Validate form values and fill the corresponding slots in the original DOCX
        Backend->>Backend: Preserve placeholders for omitted optional fields
        Backend->>Backend: Project AST from working DOCX and freeze form definitions and values
        Backend->>DB: Insert owned DRAFT with subject, working DOCX, AST, and snapshot in one write
        Backend-->>Frontend: Return document ID
    else Blank Document
        User->>Frontend: Select Blank Document
        Frontend->>Backend: POST /api/documents/blank
        Backend->>DB: Resolve the active general document type and insert owned DRAFT
        Backend-->>Frontend: Return created document
    end
    Frontend->>Backend: Open returned document and load its working DOCX
    Frontend->>User: Render Document Editor
```

When updating a database already seeded with the two-field Announcement template from #17, run `bunx prisma db seed` from `apps/backend` against that database. The seed adds the four optional field definitions to the system template. Saved documents keep their original DOCX, AST, and variable snapshots.

#### 4.1.1 Announcement DOCX acceptance

Use the Template Picker with the seeded `ประกาศทั่วไป` template. Compare the reopened draft and the file downloaded through **ส่งออก → DOCX** with the [approved Announcement source](../../apps/backend/src/modules/documents/announcement.docx) in Microsoft Word.

1. Create a draft with the subject `แนวทางการประสานงานและติดตามผลการดำเนินงานเพื่อพัฒนาคุณภาพการให้บริการประชาชน ในเขตพื้นที่รับผิดชอบ`. Enter three body paragraphs separated by single line breaks, with about 3,000 Thai characters per paragraph to exercise pagination. Choose 17 December 2026 and enter `สมใจ ตรวจงาน` and `ผู้อำนวยการสำนักงาน`. Verify that the subject wraps to two lines. Verify that the text wraps and continues across pages, that the date reads `ประกาศ ณ วันที่ 17 ธันวาคม 2569`, and that the signing details appear in the signature block.
2. Edit one body paragraph in the Document Editor, click **บันทึก**, and reopen the draft. Export DOCX and open the download in Word. Check the edited text, date, and signing details. Compare the logo, typeface, page size, alignment, indentation, and spacing in the signature block against the source, allowing content to reflow naturally. Use the signed-in `GET /api/documents/{id}` response before and after saving to confirm that retained paragraphs keep their `content[].id` values.
3. Create a draft with only the agency and subject. Export DOCX and compare the remaining body, date, and signing placeholders with the Editor. Replace the first body placeholder `(ข้อความ)` with `แก้ไขก่อนบันทึก`, then export again before saving. The download must show the replacement and omit the removed placeholder. Compare the signed-in `GET /api/documents/{id}` response before and after the unsaved export to confirm that `editorRevision`, `content`, and the `variables` snapshot are unchanged. The detail response omits the working DOCX. Download it before and after the export using signed-in `GET /api/documents/{id}/docx?revision={editorRevision}` and compare the files byte for byte. Reloading the Editor should show the saved placeholder.
4. Create a draft with December and Buddhist Era year 2569 using **เดือนและปี**. Check the visible blank after `ประกาศ ณ วันที่` and before `ธันวาคม 2569` in both the Editor and Word. Verify that the space can accommodate a two-digit handwritten day.

In the Windows acceptance run, Chrome and Word both laid out the example subject on two lines, and Word opened the completed four-page export. The exported DOCX retained the source image and its dimensions, A4 page size and margins, 16 pt `TH SarabunPSK` declarations, and the original paragraph alignment, indentation, and signature spacing. All retained block IDs survived saving and reopening. In the agency-and-subject-only draft, the whole `(ข้อความ)` placeholder was replaced with `แก้ไขก่อนบันทึก` in the unsaved export only. The saved content, editor revision, variable snapshot, and working DOCX were unchanged. The day slot occupied about 36 CSS pixels in the Editor and remained visible in Word. The acceptance run found no blocking layout differences.

### 4.2 AI Side Chat & Block Revision Flow
```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Editor as docx-editor.dev
    participant Chat as Side Chat UI
    participant Backend as NestJS API
    participant Gemini as Google Gemini API
    participant DB as PostgreSQL

    User->>Editor: Select Block [block_id = "blk_04"]
    User->>Chat: "ปรับข้อความย่อหน้านี้ให้เป็นภาษาราชการที่เป็นทางการ"
    Chat->>Backend: POST /documents/:id/ai/messages (blockId, prompt)
    Backend->>DB: Fetch Block Content & Document Context
    Backend->>Gemini: Generate Completion (Formal Thai Government Tone)
    Gemini-->>Backend: Return Generated Revision + Token Metrics
    Backend->>DB: INSERT into ai_messages (target_block_id, content, telemetry)
    Backend->>DB: INSERT into document_suggestions (status='PENDING', original, suggested)
    Backend-->>Chat: Return AI Message & Suggestion Object
    Chat->>Editor: Highlight Block Diff (Green/Red Track Changes)
    User->>Editor: Click [Accept Suggestion]
    Editor->>Backend: PATCH /documents/:id/suggestions/:suggestionId/accept
    Backend->>DB: UPDATE document_suggestions SET status='ACCEPTED'
    Backend->>DB: UPDATE documents SET content = (updated AST)
    Backend-->>Editor: Acknowledge & Persist
```

### 4.3 Link Sharing & Access Control Flow
```mermaid
sequenceDiagram
    autonumber
    actor Owner
    actor Collaborator
    participant Backend as NestJS API
    participant DB as PostgreSQL

    Owner->>Backend: POST /documents/:id/share-links (permission='EDITOR', password?)
    Backend->>DB: INSERT into document_share_links (token, permission, passwordHash)
    Backend-->>Owner: Return Shareable URL (/share/:token)
    Owner->>Collaborator: Sends URL
    Collaborator->>Backend: GET /share/:token (passwordHeader?)
    Backend->>DB: Find active share link by token
    alt Invalid, Expired, or Wrong Password
        Backend-->>Collaborator: 403 Forbidden / 404 Not Found
    else Valid Token
        Backend->>DB: Increment access_count & Fetch Document
        Backend-->>Collaborator: Return Document with granted permission
    end
```

---

## 5. Security and Compliance Architecture

1. **Token Cryptography**: `DocumentShareLink.token` is generated using URL-safe, cryptographically secure 256-bit random strings (nanoid / crypto.randomBytes).
2. **Password Protection**: Optional link passwords are hashed with `bcrypt` (work factor 10).
3. **Immutability of Version Checkpoints**: `DocumentVersion` records are strictly append-only; once created, snapshot data cannot be modified.
4. **Input Sanitization & Injection Defense**: Content stored in JSONB is strongly validated against the AST block schema via `class-validator` in NestJS before persistence.
