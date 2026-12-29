"""Comprehensive tests for Phase 1 fixes (HO-04/HO-37/HO-39, stale readiness) and POST /intake/document."""

from __future__ import annotations

import io
import zipfile

import pytest
from docx import Document
from fastapi.testclient import TestClient

from app.main import app
from app.readiness import compute_readiness

client = TestClient(app)


def _offline(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("LLM_PROVIDER", "groq")
    monkeypatch.setenv("LLM_API_KEY", "")
    monkeypatch.setenv("LLM_BASE_URL", "http://127.0.0.1:1/v1")
    monkeypatch.setenv("PYTHON_DOTENV_DISABLED", "1")
    monkeypatch.setenv("ENABLE_RESPONSE_CACHE", "false")
    monkeypatch.setenv("VERIFY", "false")


def _make_minimal_pdf(pages_text: list[str]) -> bytes:
    """Build a valid multi-page text PDF using standard PDF 1.4 primitives (no external dep)."""
    objects: list[bytes] = []

    def add_obj(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    font_id = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")
    pages_placeholder_id = add_obj(b"")  # filled after kids exist
    page_ids: list[int] = []

    for txt in pages_text:
        esc = txt.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        stream = f"BT /F1 12 Tf 72 720 Td ({esc}) Tj ET".encode("latin-1") if txt else b""
        content_body = (
            f"<< /Length {len(stream)} >>\nstream\n".encode("ascii")
            + stream
            + b"\nendstream"
        )
        content_id = add_obj(content_body)
        page_body = (
            f"<< /Type /Page /Parent {pages_placeholder_id} 0 R "
            f"/MediaBox [0 0 612 792] /Resources << /Font << /F1 {font_id} 0 R >> >> "
            f"/Contents {content_id} 0 R >>"
        ).encode("ascii")
        page_ids.append(add_obj(page_body))

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[pages_placeholder_id - 1] = (
        f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode("ascii")
    )
    catalog_id = add_obj(f"<< /Type /Catalog /Pages {pages_placeholder_id} 0 R >>".encode("ascii"))

    buf = io.BytesIO()
    buf.write(b"%PDF-1.4\n")
    offsets = [0]
    for idx, body in enumerate(objects, start=1):
        offsets.append(buf.tell())
        buf.write(f"{idx} 0 obj\n".encode("ascii"))
        buf.write(body)
        buf.write(b"\nendobj\n")

    xref_pos = buf.tell()
    buf.write(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    buf.write(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.write(f"{off:010d} 00000 n \n".encode("ascii"))
    buf.write(
        f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\n"
        f"startxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return buf.getvalue()


def _make_docx(headings: list[str], paragraphs: list[str], rows: list[list[str]]) -> bytes:
    doc = Document()
    for h in headings:
        doc.add_heading(h, level=1)
    for p in paragraphs:
        doc.add_paragraph(p)
    if rows:
        tbl = doc.add_table(rows=len(rows), cols=len(rows[0]))
        for r_idx, row in enumerate(rows):
            for c_idx, val in enumerate(row):
                tbl.cell(r_idx, c_idx).text = val
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


# --- Phase 1: HO-04, HO-37, HO-39 + variants ---

def test_ho04_online_store_deliverable_without_invented_scope(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    r = client.post("/analyze", json={"request_text": "Build an online store with checkout. No online payments, cash on delivery only."}).json()
    confirmed = [(c["topic"], c["quote"].lower()) for c in r["claims"] if c["label"] == "confirmed"]
    assert ("deliverable", "online store") in confirmed
    assert not any(t == "payments" for t, _ in confirmed)
    assert any(e["topic"] == "payments" for e in r["excluded"])

    # Bare online store must NOT invent payments, auth, checkout, or inventory
    r2 = client.post("/analyze", json={"request_text": "I need an online store."}).json()
    confirmed_topics = {c["topic"] for c in r2["claims"] if c["label"] == "confirmed"}
    assert "deliverable" in confirmed_topics
    assert not confirmed_topics.intersection({"payments", "accounts"})


def test_ho37_flexible_deadline_phrases_stay_unclear(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    for text in (
        "Build a website for our restaurant. No rush, whenever it is ready.",
        "Build a 3-page site. There is no fixed deadline.",
        "Build a landing page. The delivery date is flexible.",
    ):
        r = client.post("/analyze", json={"request_text": text}).json()
        deadline_claims = [c for c in r["claims"] if c["topic"] == "deadline"]
        assert deadline_claims, f"Missing deadline claim for: {text}"
        assert all(c["label"] == "unclear" for c in deadline_claims), f"Deadline falsely confirmed for: {text} -> {deadline_claims}"

    # Explicit date must still be confirmed
    r_fixed = client.post("/analyze", json={"request_text": "Build a website. Launch on 20 February 2027."}).json()
    assert any(c["topic"] == "deadline" and c["label"] == "confirmed" for c in r_fixed["claims"])


def test_ho39_undecided_budget_phrases_stay_unclear(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    for text in (
        "Build a 5-page website. Budget is undecided for now.",
        "Build a website. We haven't finalized the budget.",
        "Create a mobile app. Budget will be discussed later.",
    ):
        r = client.post("/analyze", json={"request_text": text}).json()
        budget_claims = [c for c in r["claims"] if c["topic"] == "budget"]
        assert budget_claims, f"Missing budget claim for: {text}"
        assert all(c["label"] == "unclear" for c in budget_claims), f"Budget falsely confirmed for: {text} -> {budget_claims}"

    # Explicit budget must still be confirmed
    r_fixed = client.post("/analyze", json={"request_text": "Build a website. Budget ₹25,000."}).json()
    assert any(c["topic"] == "budget" and c["label"] == "confirmed" for c in r_fixed["claims"])


def test_stale_conflict_question_is_cleared_after_resolution_in_readiness() -> None:
    # Resolved deadline conflict: deadline is confirmed, no active conflict -> stale question dropped
    summary_resolved = compute_readiness(
        claims=[
            {"topic": "deliverable", "label": "confirmed", "quote": "website"},
            {"topic": "deadline", "label": "confirmed", "quote": "1 February 2027"},
        ],
        questions=[
            {
                "topic": "deadline",
                "text": "Conflicting statements exist for deadline ('15 January 2027' vs '1 February 2027'). Which requirement should apply?",
                "why": "Unresolved conflict",
            }
        ],
        changes=[],
    )
    assert not any(it.id == "question:deadline" for it in summary_resolved.items)
    assert not any("Conflicting statements" in it.next_action for it in summary_resolved.blockers)

    # Active unresolved conflict MUST still block readiness!
    summary_blocked = compute_readiness(
        claims=[{"topic": "deliverable", "label": "confirmed", "quote": "website"}],
        changes=[{"topic": "deadline", "type": "contradiction", "resolution": None, "new": {"quote": "1 February 2027"}}],
    )
    assert any(it.kind == "unresolved_conflict" and it.linked_topic == "deadline" for it in summary_blocked.blockers)


# --- Phase 3: Document extraction matrix ---

def test_doc_intake_single_and_multipage_pdf(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    single_pdf = _make_minimal_pdf(["Build a 3-page bakery website with contact form. Budget INR 20,000."])
    res = client.post("/intake/document", files={"file": ("single.pdf", single_pdf, "application/pdf")})
    assert res.status_code == 200
    body = res.json()
    assert body["file_type"] == "pdf"
    assert body["page_count"] == 1
    assert body["retained"] is False
    assert body["truncated"] is False
    assert "[Page 1]" in body["extracted_text"]
    assert "bakery website" in body["extracted_text"]
    assert len(body["sections"]) == 1

    multi_pdf = _make_minimal_pdf([
        "Page one: Build a 4-page clinic website.",
        "Page two: Deadline is 15 January 2027. No online payments.",
    ])
    res2 = client.post("/intake/document", files={"file": ("multi.pdf", multi_pdf, "application/pdf")})
    assert res2.status_code == 200
    b2 = res2.json()
    assert b2["page_count"] == 2
    assert "[Page 1]" in b2["extracted_text"] and "[Page 2]" in b2["extracted_text"]
    assert len(b2["sections"]) == 2

    # End-to-end: feed extracted PDF text directly into /analyze
    an = client.post("/analyze", json={"request_text": b2["extracted_text"]}).json()
    conf = {c["topic"] for c in an["claims"] if c["label"] == "confirmed"}
    assert {"deliverable", "pages", "deadline"}.issubset(conf)
    assert any(e["topic"] == "payments" for e in an["excluded"])


def test_doc_intake_scanned_and_corrupt_pdf() -> None:
    scanned_pdf = _make_minimal_pdf([""])
    res = client.post("/intake/document", files={"file": ("scanned.pdf", scanned_pdf, "application/pdf")})
    assert res.status_code == 422
    assert res.json()["error"] == "no_extractable_text"
    assert "scanned" in res.json()["message"].lower()

    fake_pdf = client.post("/intake/document", files={"file": ("fake.pdf", b"not a pdf at all", "application/pdf")})
    assert fake_pdf.status_code == 400
    assert fake_pdf.json()["error"] == "invalid_pdf_header"

    corrupt_pdf = client.post("/intake/document", files={"file": ("bad.pdf", b"%PDF-1.4 broken", "application/pdf")})
    assert corrupt_pdf.status_code == 400
    assert corrupt_pdf.json()["error"] == "corrupt_pdf"


def test_doc_intake_docx_with_headings_tables_and_unicode(monkeypatch: pytest.MonkeyPatch) -> None:
    _offline(monkeypatch)
    docx_bytes = _make_docx(
        headings=["Client Brief"],
        paragraphs=["Build a 3-page website with contact form. बजट ₹30,000 hai."],
        rows=[["Field", "Detail"], ["Deadline", "15 March 2027"], ["Payments", "No online payments"]],
    )
    res = client.post(
        "/intake/document",
        files={"file": ("brief.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert res.status_code == 200
    b = res.json()
    assert b["file_type"] == "docx"
    assert "Client Brief" in b["extracted_text"]
    assert "₹30,000" in b["extracted_text"]
    assert "Deadline | 15 March 2027" in b["extracted_text"]
    assert any(s["label"].startswith("Table") for s in b["sections"])

    # Invalid ZIP disguised as DOCX
    bad_zip = io.BytesIO()
    with zipfile.ZipFile(bad_zip, "w") as zf:
        zf.writestr("hello.txt", "not a docx")
    r_bad = client.post("/intake/document", files={"file": ("fake.docx", bad_zip.getvalue(), "application/octet-stream")})
    assert r_bad.status_code == 400
    assert r_bad.json()["error"] == "invalid_docx_structure"


def test_doc_intake_txt_md_csv_and_limits() -> None:
    # TXT with Hindi/Hinglish Unicode
    txt = "Ek 3-page website chahiye.\nBudget ₹25,000 hai.\nऑनलाइन पेमेंट नहीं चाहिए.".encode("utf-8")
    r_txt = client.post("/intake/document", files={"file": ("req.txt", txt, "text/plain")})
    assert r_txt.status_code == 200
    assert r_txt.json()["file_type"] == "txt"
    assert "ऑनलाइन पेमेंट" in r_txt.json()["extracted_text"]

    # Markdown
    md = "# Project Scope\n- 4-page website\n- Contact form\n".encode("utf-8")
    r_md = client.post("/intake/document", files={"file": ("scope.md", md, "text/markdown")})
    assert r_md.status_code == 200
    assert r_md.json()["file_type"] == "md"

    # CSV
    csv_data = "Topic,Requirement\nDeliverable,3-page website\nBudget,INR 25000\n".encode("utf-8")
    r_csv = client.post("/intake/document", files={"file": ("reqs.csv", csv_data, "text/csv")})
    assert r_csv.status_code == 200
    assert r_csv.json()["file_type"] == "csv"
    assert "Deliverable | 3-page website" in r_csv.json()["extracted_text"]

    # Empty
    r_empty = client.post("/intake/document", files={"file": ("empty.txt", b"", "text/plain")})
    assert r_empty.status_code == 422
    assert r_empty.json()["error"] == "empty_document"

    # Unsupported format
    r_unsup = client.post("/intake/document", files={"file": ("script.exe", b"MZ123", "application/octet-stream")})
    assert r_unsup.status_code == 415
    assert r_unsup.json()["error"] == "unsupported_format"

    # Oversized file (>5 MiB)
    big_bytes = b"a" * (5 * 1024 * 1024 + 10)
    r_big = client.post("/intake/document", files={"file": ("big.txt", big_bytes, "text/plain")})
    assert r_big.status_code == 413
    assert r_big.json()["error"] == "file_too_large"

    # Extracted text exceeding 12,000 chars must fail explicitly (never silently truncate)
    long_txt = ("Build a website. " * 900).encode("utf-8")
    r_long = client.post("/intake/document", files={"file": ("long.txt", long_txt, "text/plain")})
    assert r_long.status_code == 413
    assert r_long.json()["error"] == "extracted_text_too_long"
