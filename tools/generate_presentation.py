from __future__ import annotations

import argparse
from pathlib import Path

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_AUTO_SHAPE_TYPE, MSO_CONNECTOR
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt


SLIDE_W = Inches(13.333)
SLIDE_H = Inches(7.5)

BG = RGBColor(247, 243, 232)
NAVY = RGBColor(18, 50, 87)
TEAL = RGBColor(41, 110, 130)
RUST = RGBColor(191, 96, 63)
GOLD = RGBColor(210, 163, 74)
INK = RGBColor(30, 36, 42)
MUTED = RGBColor(87, 97, 108)
WHITE = RGBColor(255, 255, 255)
PALE_BLUE = RGBColor(223, 235, 239)
PALE_ORANGE = RGBColor(246, 223, 211)
PALE_GOLD = RGBColor(246, 236, 204)
PALE_GREEN = RGBColor(224, 239, 228)


def add_full_bg(slide, color=BG):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_accent_band(slide):
    band = slide.shapes.add_shape(
        MSO_AUTO_SHAPE_TYPE.RECTANGLE, Inches(0), Inches(0), SLIDE_W, Inches(0.32)
    )
    band.fill.solid()
    band.fill.fore_color.rgb = NAVY
    band.line.fill.background()


def add_footer(slide, text: str):
    box = slide.shapes.add_textbox(Inches(0.45), Inches(7.02), Inches(12.4), Inches(0.25))
    tf = box.text_frame
    p = tf.paragraphs[0]
    p.text = text
    p.font.name = "Aptos"
    p.font.size = Pt(10)
    p.font.color.rgb = MUTED


def add_title(slide, title: str, subtitle: str | None = None):
    box = slide.shapes.add_textbox(Inches(0.6), Inches(0.55), Inches(12), Inches(0.7))
    tf = box.text_frame
    p = tf.paragraphs[0]
    p.text = title
    p.font.name = "Aptos Display"
    p.font.size = Pt(28)
    p.font.bold = True
    p.font.color.rgb = NAVY
    if subtitle:
        p2 = tf.add_paragraph()
        p2.text = subtitle
        p2.font.name = "Aptos"
        p2.font.size = Pt(14)
        p2.font.color.rgb = MUTED
        p2.space_before = Pt(6)


def add_bullets(slide, items, left, top, width, height, font_size=19, color=INK):
    box = slide.shapes.add_textbox(left, top, width, height)
    tf = box.text_frame
    tf.word_wrap = True
    first = True
    for item in items:
        p = tf.paragraphs[0] if first else tf.add_paragraph()
        p.text = item
        p.level = 0
        p.font.name = "Aptos"
        p.font.size = Pt(font_size)
        p.font.color.rgb = color
        p.space_after = Pt(10)
        first = False
    return box


def rounded_box(slide, left, top, width, height, fill_color, line_color, title, body=None, title_size=18):
    shape = slide.shapes.add_shape(
        MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, left, top, width, height
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill_color
    shape.line.color.rgb = line_color
    shape.line.width = Pt(1.8)
    tf = shape.text_frame
    tf.clear()
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.text = title
    p.alignment = PP_ALIGN.CENTER
    p.font.name = "Aptos"
    p.font.size = Pt(title_size)
    p.font.bold = True
    p.font.color.rgb = INK
    if body:
        p2 = tf.add_paragraph()
        p2.text = body
        p2.alignment = PP_ALIGN.CENTER
        p2.font.name = "Aptos"
        p2.font.size = Pt(12)
        p2.font.color.rgb = MUTED
    return shape


def arrow(slide, x1, y1, x2, y2, color=NAVY, width=2.25):
    line = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, x1, y1, x2, y2)
    line.line.color.rgb = color
    line.line.width = Pt(width)
    line.line.end_arrowhead = True
    return line


def add_metric_card(slide, left, top, width, height, value, label, fill):
    card = rounded_box(slide, left, top, width, height, fill, WHITE, value, label, title_size=26)
    for p in card.text_frame.paragraphs:
        p.font.color.rgb = NAVY if p is card.text_frame.paragraphs[0] else MUTED
    return card


def title_slide(prs, presenter: str):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide)

    top = slide.shapes.add_shape(MSO_AUTO_SHAPE_TYPE.RECTANGLE, Inches(0), Inches(0), SLIDE_W, Inches(1.2))
    top.fill.solid()
    top.fill.fore_color.rgb = NAVY
    top.line.fill.background()

    circle1 = slide.shapes.add_shape(MSO_AUTO_SHAPE_TYPE.OVAL, Inches(9.5), Inches(0.9), Inches(2.8), Inches(2.8))
    circle1.fill.solid()
    circle1.fill.fore_color.rgb = PALE_GOLD
    circle1.line.fill.background()

    circle2 = slide.shapes.add_shape(MSO_AUTO_SHAPE_TYPE.OVAL, Inches(10.2), Inches(2.6), Inches(2.2), Inches(2.2))
    circle2.fill.solid()
    circle2.fill.fore_color.rgb = PALE_ORANGE
    circle2.line.fill.background()

    block = slide.shapes.add_shape(MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, Inches(0.7), Inches(1.6), Inches(7.5), Inches(3.1))
    block.fill.solid()
    block.fill.fore_color.rgb = WHITE
    block.line.color.rgb = PALE_BLUE
    block.line.width = Pt(1.5)

    tf = block.text_frame
    tf.clear()
    p1 = tf.paragraphs[0]
    p1.text = "Enterprise Document\nManagement System"
    p1.font.name = "Aptos Display"
    p1.font.size = Pt(28)
    p1.font.bold = True
    p1.font.color.rgb = NAVY

    p2 = tf.add_paragraph()
    p2.text = "Project presentation covering architecture, workflow, security, and outcomes"
    p2.font.name = "Aptos"
    p2.font.size = Pt(16)
    p2.font.color.rgb = MUTED
    p2.space_before = Pt(12)

    meta = slide.shapes.add_shape(MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, Inches(0.95), Inches(5.1), Inches(5.5), Inches(1.1))
    meta.fill.solid()
    meta.fill.fore_color.rgb = PALE_BLUE
    meta.line.fill.background()
    mtf = meta.text_frame
    mtf.clear()
    p = mtf.paragraphs[0]
    p.text = f"Prepared by: {presenter}"
    p.font.name = "Aptos"
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = INK
    p2 = mtf.add_paragraph()
    p2.text = "Full-stack DMS built with Next.js, Prisma, PostgreSQL, and S3 storage"
    p2.font.name = "Aptos"
    p2.font.size = Pt(12)
    p2.font.color.rgb = MUTED

    ribbon = slide.shapes.add_shape(MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, Inches(8.15), Inches(4.8), Inches(3.8), Inches(1.15))
    ribbon.fill.solid()
    ribbon.fill.fore_color.rgb = RUST
    ribbon.line.fill.background()
    rtf = ribbon.text_frame
    rtf.clear()
    p = rtf.paragraphs[0]
    p.text = "Tomorrow-ready\npresentation deck"
    p.alignment = PP_ALIGN.CENTER
    p.font.name = "Aptos"
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = WHITE

    add_footer(slide, "Enterprise DMS | Project Presentation")


def slide_problem(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide)
    add_accent_band(slide)
    add_title(slide, "1. Problem Statement & Vision", "Why an enterprise DMS is needed")

    rounded_box(slide, Inches(0.7), Inches(1.55), Inches(5.8), Inches(4.8), PALE_ORANGE, RUST, "Current manual approach")
    add_bullets(
        slide,
        [
            "Documents get duplicated as Final_v2, Final_v3, and FINAL_FINAL copies.",
            "Approvals move through email and spreadsheets with no live status visibility.",
            "Shared-drive access creates security gaps and accidental overwrites.",
            "There is no reliable audit trail for who changed what and when.",
        ],
        Inches(1.0),
        Inches(2.15),
        Inches(5.1),
        Inches(3.9),
        font_size=18,
    )

    rounded_box(slide, Inches(6.8), Inches(1.55), Inches(5.8), Inches(4.8), PALE_GREEN, TEAL, "Proposed DMS vision")
    add_bullets(
        slide,
        [
            "Centralized repository for documents, versions, branches, and approvals.",
            "Automated workflow engine routes files to the right approver role at each stage.",
            "Pre-signed S3 storage supports large files without stressing the application server.",
            "Immutable audit logs improve accountability, compliance, and traceability.",
        ],
        Inches(7.1),
        Inches(2.15),
        Inches(5.1),
        Inches(3.9),
        font_size=18,
    )
    add_footer(slide, "Slide 2 | Problem statement and solution vision")


def slide_objectives(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide)
    add_accent_band(slide)
    add_title(slide, "2. Project Objectives & Scope", "What the system is designed to achieve")

    add_metric_card(slide, Inches(0.75), Inches(1.6), Inches(2.2), Inches(1.2), "3 Core Domains", "Documents, workflows, and security", PALE_BLUE)
    add_metric_card(slide, Inches(3.1), Inches(1.6), Inches(2.2), Inches(1.2), "5 Statuses", "Draft to archived lifecycle", PALE_GOLD)
    add_metric_card(slide, Inches(5.45), Inches(1.6), Inches(2.2), Inches(1.2), "Role-driven", "Access and approvals by RBAC", PALE_GREEN)
    add_metric_card(slide, Inches(7.8), Inches(1.6), Inches(2.75), Inches(1.2), "Transaction-safe", "Critical updates wrapped atomically", PALE_ORANGE)

    rounded_box(slide, Inches(0.8), Inches(3.15), Inches(3.85), Inches(2.7), WHITE, PALE_BLUE, "Main objectives")
    add_bullets(
        slide,
        [
            "Store and retrieve enterprise documents securely.",
            "Track versions and support branch-based editing.",
            "Automate multi-step approval processes.",
            "Support auditing and search-ready metadata.",
        ],
        Inches(1.05),
        Inches(3.65),
        Inches(3.3),
        Inches(1.9),
        font_size=17,
    )

    rounded_box(slide, Inches(4.75), Inches(3.15), Inches(3.85), Inches(2.7), WHITE, PALE_GOLD, "In-scope modules")
    add_bullets(
        slide,
        [
            "JWT login and Google OAuth",
            "Role, permission, and refresh-token management",
            "Document upload, versioning, restore, and branch APIs",
            "Workflow templates and approval dashboards",
        ],
        Inches(5.0),
        Inches(3.65),
        Inches(3.3),
        Inches(1.95),
        font_size=17,
    )

    rounded_box(slide, Inches(8.7), Inches(3.15), Inches(3.8), Inches(2.7), WHITE, PALE_GREEN, "Design philosophy")
    add_bullets(
        slide,
        [
            "Service-layer business logic",
            "Database-first integrity rules",
            "Direct-to-storage file transfers",
            "Scalable modular architecture",
        ],
        Inches(8.95),
        Inches(3.65),
        Inches(3.1),
        Inches(1.9),
        font_size=17,
    )
    add_footer(slide, "Slide 3 | Objectives, scope, and design philosophy")


def slide_architecture(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide)
    add_accent_band(slide)
    add_title(slide, "3. System Architecture", "High-level view of how the DMS components interact")

    ui = rounded_box(slide, Inches(0.55), Inches(2.25), Inches(2.1), Inches(1.1), PALE_BLUE, NAVY, "Web Client", "Next.js dashboard")
    api = rounded_box(slide, Inches(3.15), Inches(2.0), Inches(2.4), Inches(1.6), WHITE, TEAL, "API Routes + Service Layer", "Auth, document,\napproval, workflow")
    db = rounded_box(slide, Inches(6.2), Inches(1.35), Inches(2.35), Inches(1.15), PALE_GREEN, TEAL, "PostgreSQL", "Prisma ORM")
    s3 = rounded_box(slide, Inches(6.2), Inches(3.2), Inches(2.35), Inches(1.15), PALE_GOLD, GOLD, "S3 / LocalStack", "File objects")
    sec = rounded_box(slide, Inches(9.25), Inches(1.35), Inches(2.85), Inches(1.15), PALE_ORANGE, RUST, "Security Layer", "JWT, OAuth,\nArgon2, Zod")
    audit = rounded_box(slide, Inches(9.25), Inches(3.2), Inches(2.85), Inches(1.15), WHITE, NAVY, "Audit & Search", "Immutable logs and\nsearchable content")

    arrow(slide, ui.left + ui.width, ui.top + ui.height / 2, api.left, api.top + api.height / 2)
    arrow(slide, api.left + api.width, api.top + Inches(0.35), db.left, db.top + db.height / 2)
    arrow(slide, api.left + api.width, api.top + Inches(1.05), s3.left, s3.top + s3.height / 2)
    arrow(slide, api.left + api.width, api.top + Inches(0.2), sec.left, sec.top + sec.height / 2)
    arrow(slide, api.left + api.width, api.top + Inches(1.3), audit.left, audit.top + audit.height / 2)

    legend = slide.shapes.add_textbox(Inches(0.8), Inches(4.9), Inches(11.6), Inches(1.4))
    tf = legend.text_frame
    p = tf.paragraphs[0]
    p.text = "Key architectural idea: the server never processes large file bytes directly."
    p.font.name = "Aptos"
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = NAVY
    p2 = tf.add_paragraph()
    p2.text = "Instead, it issues pre-signed URLs so the client uploads and downloads from object storage securely while the service layer handles metadata, permissions, versions, and workflow transitions."
    p2.font.name = "Aptos"
    p2.font.size = Pt(15)
    p2.font.color.rgb = INK

    add_footer(slide, "Slide 4 | High-level architecture")


def slide_workflow(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide)
    add_accent_band(slide)
    add_title(slide, "4. Document Lifecycle & Approval Flow", "Operational flow from upload to final approval")

    steps = [
        ("1. Create", "User enters title and metadata"),
        ("2. Upload URL", "Backend returns short-lived S3 URL"),
        ("3. Confirm", "System validates object and creates version"),
        ("4. Submit", "Document moves from Draft to Pending"),
        ("5. Stage Review", "Role-based approver accepts or rejects"),
        ("6. Final State", "Document becomes Approved or Rejected"),
    ]
    left = 0.6
    top = 2.2
    width = 1.95
    height = 1.15
    gap = 0.2
    for i, (t, body) in enumerate(steps):
        x = Inches(left + i * (width + gap))
        box = rounded_box(slide, x, Inches(top), Inches(width), Inches(height), WHITE, NAVY if i % 2 == 0 else TEAL, t, body, title_size=17)
        if i < len(steps) - 1:
            arrow(slide, box.left + box.width, box.top + box.height / 2, Inches(left + (i + 1) * (width + gap)), box.top + box.height / 2, color=RUST)

    bottom = rounded_box(slide, Inches(1.0), Inches(4.35), Inches(11.2), Inches(1.3), PALE_GREEN, TEAL, "Workflow engine behavior")
    tf = bottom.text_frame
    tf.clear()
    p = tf.paragraphs[0]
    p.text = "The approval engine dynamically creates the next stage only after the current stage succeeds."
    p.font.name = "Aptos"
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = NAVY
    p.alignment = PP_ALIGN.CENTER
    p2 = tf.add_paragraph()
    p2.text = "This keeps the pipeline ordered, prevents role mismatch approvals, and allows flexible database-driven templates."
    p2.font.name = "Aptos"
    p2.font.size = Pt(14)
    p2.font.color.rgb = MUTED
    p2.alignment = PP_ALIGN.CENTER

    add_footer(slide, "Slide 5 | Lifecycle and approval pipeline")


def slide_data_model(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide)
    add_accent_band(slide)
    add_title(slide, "5. Data Model Snapshot", "The schema is organized around four connected domains")

    auth = rounded_box(slide, Inches(0.8), Inches(1.8), Inches(2.45), Inches(1.7), PALE_BLUE, NAVY, "Auth & RBAC", "User\nRole\nPermission\nRefreshToken")
    docs = rounded_box(slide, Inches(3.6), Inches(1.8), Inches(2.45), Inches(1.7), PALE_GOLD, GOLD, "Documents", "Document\nBranch\nDocumentVersion")
    flow = rounded_box(slide, Inches(6.4), Inches(1.8), Inches(2.45), Inches(1.7), PALE_GREEN, TEAL, "Workflow", "WorkflowTemplate\nWorkflowStage\nApproval")
    audit = rounded_box(slide, Inches(9.2), Inches(1.8), Inches(2.45), Inches(1.7), PALE_ORANGE, RUST, "Audit", "AuditLog")

    arrow(slide, auth.left + auth.width, auth.top + auth.height / 2, docs.left, docs.top + docs.height / 2, color=NAVY)
    arrow(slide, docs.left + docs.width, docs.top + docs.height / 2, flow.left, flow.top + flow.height / 2, color=TEAL)
    arrow(slide, flow.left + flow.width, flow.top + flow.height / 2, audit.left, audit.top + audit.height / 2, color=RUST)

    rounded_box(slide, Inches(1.05), Inches(4.15), Inches(11.0), Inches(1.75), WHITE, PALE_BLUE, "Why this schema works")
    add_bullets(
        slide,
        [
            "Unique constraint on [branchId, versionNumber] keeps version numbers consistent.",
            "Workflow stages reference required roles, so approval rights stay data-driven.",
            "Audit records preserve action history for both compliance and debugging.",
        ],
        Inches(1.35),
        Inches(4.65),
        Inches(10.4),
        Inches(1.0),
        font_size=16,
    )
    add_footer(slide, "Slide 6 | Prisma data model")


def slide_features(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide)
    add_accent_band(slide)
    add_title(slide, "6. Major Features by User Role", "How the platform serves admins, reviewers, and employees")

    rounded_box(slide, Inches(0.8), Inches(1.8), Inches(3.8), Inches(3.95), WHITE, NAVY, "Admin")
    add_bullets(
        slide,
        [
            "Manage workflow templates and approval stages",
            "Control users, roles, and permissions",
            "Monitor global system activity and audit logs",
            "Maintain system-wide visibility over documents",
        ],
        Inches(1.05),
        Inches(2.35),
        Inches(3.3),
        Inches(3.0),
        font_size=17,
    )

    rounded_box(slide, Inches(4.8), Inches(1.8), Inches(3.8), Inches(3.95), WHITE, TEAL, "Reviewer / Approver")
    add_bullets(
        slide,
        [
            "See pending approvals assigned to their role",
            "Approve or reject with contextual comments",
            "Review the exact version under approval",
            "Process only the stages allowed by role rules",
        ],
        Inches(5.05),
        Inches(2.35),
        Inches(3.3),
        Inches(3.0),
        font_size=17,
    )

    rounded_box(slide, Inches(8.8), Inches(1.8), Inches(3.8), Inches(3.95), WHITE, RUST, "User / Employee")
    add_bullets(
        slide,
        [
            "Upload documents with metadata and large-file support",
            "Create new versions and branch from existing versions",
            "Restore earlier document states when needed",
            "Submit drafts into approval workflows",
        ],
        Inches(9.05),
        Inches(2.35),
        Inches(3.25),
        Inches(3.0),
        font_size=17,
    )
    add_footer(slide, "Slide 7 | Role-based feature set")


def slide_security(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide)
    add_accent_band(slide)
    add_title(slide, "7. Security & Engineering Strengths", "Important technical decisions that make the system reliable")

    cards = [
        (0.8, 1.8, "JWT + Refresh Tokens", "Short-lived access tokens with rotation-aware refresh handling", PALE_BLUE, NAVY),
        (4.15, 1.8, "Argon2 Password Hashing", "Strong password storage for credential-based login", PALE_GREEN, TEAL),
        (7.5, 1.8, "Zod Validation", "Strict request validation at API boundaries", PALE_GOLD, GOLD),
        (10.0, 1.8, "Audit Logs", "Immutable action trail for traceability", PALE_ORANGE, RUST),
        (0.8, 4.0, "Pre-signed S3 URLs", "Scalable and secure file transfer without backend bottlenecks", WHITE, NAVY),
        (4.15, 4.0, "Ownership Checks", "Defense-in-depth access validation for document actions", WHITE, TEAL),
        (7.5, 4.0, "Prisma Transactions", "Atomic updates for versioning and approval transitions", WHITE, GOLD),
        (10.0, 4.0, "Branch Versioning", "Safe experimentation without touching the main branch", WHITE, RUST),
    ]

    for x, y, title, body, fill, line in cards:
        rounded_box(slide, Inches(x), Inches(y), Inches(2.45), Inches(1.55), fill, line, title, body, title_size=15)

    add_footer(slide, "Slide 8 | Security controls and engineering quality")


def slide_testing(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide)
    add_accent_band(slide)
    add_title(slide, "8. Testing & Validation", "Representative checks used to evaluate the platform")

    left = slide.shapes.add_textbox(Inches(0.8), Inches(1.85), Inches(5.4), Inches(4.9))
    tf = left.text_frame
    p = tf.paragraphs[0]
    p.text = "Testing approach"
    p.font.name = "Aptos"
    p.font.size = Pt(22)
    p.font.bold = True
    p.font.color.rgb = NAVY
    for item in [
        "Manual UI verification across dashboard, document pages, and approval actions",
        "API testing with cURL/Postman for auth, upload, workflow, and access checks",
        "Validation of race-condition prevention on version numbering",
        "Role-based approval tests to confirm stage restrictions",
    ]:
        pi = tf.add_paragraph()
        pi.text = item
        pi.font.name = "Aptos"
        pi.font.size = Pt(17)
        pi.font.color.rgb = INK
        pi.space_before = Pt(10)

    right = rounded_box(slide, Inches(6.6), Inches(1.75), Inches(5.7), Inches(4.9), WHITE, PALE_BLUE, "Sample outcomes")
    rtf = right.text_frame
    rtf.clear()
    data = [
        "TC-01: oversized upload rejected correctly",
        "TC-02: unauthorized download blocked with 403",
        "TC-03: concurrent version upload remained sequential",
        "TC-04: branch creation copied the chosen document state",
        "TC-05: wrong-role approval attempt was denied",
        "TC-06: out-of-order stage visibility stayed hidden",
    ]
    for i, item in enumerate(data):
        p = rtf.paragraphs[0] if i == 0 else rtf.add_paragraph()
        p.text = item
        p.font.name = "Aptos"
        p.font.size = Pt(16)
        p.font.color.rgb = INK
        p.space_after = Pt(10)
    add_footer(slide, "Slide 9 | Testing and validation summary")


def slide_conclusion(prs, presenter: str):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_full_bg(slide, color=WHITE)

    panel = slide.shapes.add_shape(MSO_AUTO_SHAPE_TYPE.ROUNDED_RECTANGLE, Inches(1.0), Inches(1.0), Inches(11.2), Inches(5.3))
    panel.fill.solid()
    panel.fill.fore_color.rgb = NAVY
    panel.line.fill.background()

    tf = panel.text_frame
    tf.clear()
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p1 = tf.paragraphs[0]
    p1.text = "Thank You"
    p1.alignment = PP_ALIGN.CENTER
    p1.font.name = "Aptos Display"
    p1.font.size = Pt(30)
    p1.font.bold = True
    p1.font.color.rgb = WHITE

    p2 = tf.add_paragraph()
    p2.text = "Enterprise Document Management System"
    p2.alignment = PP_ALIGN.CENTER
    p2.font.name = "Aptos"
    p2.font.size = Pt(20)
    p2.font.color.rgb = RGBColor(228, 235, 240)
    p2.space_before = Pt(10)

    p3 = tf.add_paragraph()
    p3.text = "Key takeaway: the system centralizes secure storage, version control, and role-based approvals in one workflow."
    p3.alignment = PP_ALIGN.CENTER
    p3.font.name = "Aptos"
    p3.font.size = Pt(16)
    p3.font.color.rgb = RGBColor(228, 235, 240)
    p3.space_before = Pt(18)

    p4 = tf.add_paragraph()
    p4.text = "Future scope: notifications, OCR or AI classification, and approval analytics"
    p4.alignment = PP_ALIGN.CENTER
    p4.font.name = "Aptos"
    p4.font.size = Pt(15)
    p4.font.bold = True
    p4.font.color.rgb = GOLD
    p4.space_before = Pt(18)

    p5 = tf.add_paragraph()
    p5.text = f"Presented by {presenter} | Questions & Discussion"
    p5.alignment = PP_ALIGN.CENTER
    p5.font.name = "Aptos"
    p5.font.size = Pt(16)
    p5.font.color.rgb = RGBColor(228, 235, 240)
    p5.space_before = Pt(18)

    add_footer(slide, "Slide 10 | Conclusion and thank you")


def build_presentation(presenter: str, output_path: Path):
    prs = Presentation()
    prs.slide_width = SLIDE_W
    prs.slide_height = SLIDE_H

    title_slide(prs, presenter)
    slide_problem(prs)
    slide_objectives(prs)
    slide_architecture(prs)
    slide_workflow(prs)
    slide_data_model(prs)
    slide_features(prs)
    slide_security(prs)
    slide_testing(prs)
    slide_conclusion(prs, presenter)

    output_path.parent.mkdir(parents=True, exist_ok=True)
    prs.save(output_path)


def main():
    parser = argparse.ArgumentParser(description="Generate the Enterprise DMS presentation deck.")
    parser.add_argument("--name", default="Vicky", help="Presenter name shown on the title and closing slide.")
    parser.add_argument(
        "--output",
        default="/Users/vicky/DMS/dms-app/output/Enterprise_DMS_Project_Presentation.pptx",
        help="Output .pptx file path",
    )
    args = parser.parse_args()
    build_presentation(args.name, Path(args.output))


if __name__ == "__main__":
    main()
