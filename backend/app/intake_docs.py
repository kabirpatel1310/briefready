"""Validated stateless document text extraction for PDF, DOCX, TXT, Markdown, and CSV.

Security & privacy rules:
- Strict allowlist of extensions (.pdf, .docx, .txt, .md, .csv).
- Content / magic-byte verification (PDF header, ZIP/DOCX structure, valid UTF-8 for text).
- Strict upload size cap (5 MiB) and extracted text cap (12,000 chars — never silently truncates).
- In-memory processing only (BytesIO); no permanent disk persistence, no raw document content logged.
- Embedded document content is treated strictly as untrusted client data; macros are never executed.
"""

from __future__ import annotations

import csv
import hashlib
import io
import os
import re
import zipfile
from pathlib import Path
from typing import Literal, Optional

from pydantic import BaseModel, Field

ALLOWED_EXTENSIONS = frozenset({".pdf", ".docx", ".txt", ".md", ".markdown", ".csv"})
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MiB
MAX_EXTRACTED_CHARS = 12_000
MAX_PDF_PAGES = 50
MAX_DOCX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024  # zip-bomb guard
MAX_CSV_ROWS = 200
MAX_CSV_COLS = 25

DocFileType = Literal["pdf", "docx", "txt", "md", "csv"]


class DocumentPageMetadata(BaseModel):
    """Per-page or per-section metadata preserving real provenance."""

    index: int
    label: str
    char_start: int
    char_end: int
    char_count: int


class DocumentExtractResponse(BaseModel):
    """Stateless extraction result for POST /intake/document."""

    source_id: str
    filename: str
    file_type: DocFileType
    size_bytes: int
    page_count: Optional[int] = None
    char_count: int
    extracted_text: str
    original_extracted_hash: str
    sections: list[DocumentPageMetadata] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    truncated: bool = False
    retained: bool = False


class DocumentExtractionError(ValueError):
    """Domain error with stable machine-readable code and HTTP status."""

    def __init__(self, code: str, message: str, status_code: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _safe_filename(raw_name: str | None) -> str:
    base = Path(raw_name or "document").name
    cleaned = re.sub(r"[^\w.\- ()]", "_", base).strip()
    return (cleaned or "document")[:120]


def _normalize_text(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\x00", "")
    # Collapse excessive blank lines while preserving paragraph breaks
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def _build_source_id(filename: str, content: bytes) -> str:
    digest = hashlib.sha256(content).hexdigest()[:10]
    slug = re.sub(r"[^a-z0-9]+", "-", Path(filename).stem.lower()).strip("-")[:20] or "doc"
    return f"doc-{slug}-{digest}"


def _extract_pdf(content: bytes) -> tuple[str, int, list[DocumentPageMetadata], list[str]]:
    if not content.startswith(b"%PDF-"):
        raise DocumentExtractionError(
            "invalid_pdf_header",
            "This file does not appear to be a valid PDF document.",
            400,
        )
    try:
        from pypdf import PdfReader
    except ImportError as exc:  # pragma: no cover
        raise DocumentExtractionError(
            "pdf_parser_unavailable",
            "PDF extraction dependency (pypdf) is not installed on the server.",
            503,
        ) from exc

    try:
        reader = PdfReader(io.BytesIO(content))
        if reader.is_encrypted:
            raise DocumentExtractionError(
                "encrypted_pdf",
                "This PDF is password-protected. Please upload an unlocked text-based PDF.",
                400,
            )
        page_count = len(reader.pages)
    except DocumentExtractionError:
        raise
    except Exception as exc:
        raise DocumentExtractionError(
            "corrupt_pdf",
            "Could not parse this PDF file. It may be corrupted or unsupported.",
            400,
        ) from exc

    if page_count == 0:
        raise DocumentExtractionError("empty_document", "This PDF has no pages.", 400)

    warnings: list[str] = []
    if page_count > MAX_PDF_PAGES:
        warnings.append(
            f"PDF has {page_count} pages; only the first {MAX_PDF_PAGES} pages were inspected."
        )
    pages_to_read = min(page_count, MAX_PDF_PAGES)

    parts: list[str] = []
    sections: list[DocumentPageMetadata] = []
    cursor = 0
    for idx in range(pages_to_read):
        try:
            raw = reader.pages[idx].extract_text() or ""
        except Exception:
            raw = ""
            warnings.append(f"Could not extract text from page {idx + 1}.")
        cleaned = _normalize_text(raw)
        if not cleaned:
            continue
        header = f"[Page {idx + 1}]\n"
        block = f"{header}{cleaned}"
        if parts:
            cursor += 2  # "\n\n"
        start = cursor
        end = start + len(block)
        parts.append(block)
        sections.append(
            DocumentPageMetadata(
                index=idx + 1,
                label=f"Page {idx + 1}",
                char_start=start,
                char_end=end,
                char_count=len(cleaned),
            )
        )
        cursor = end

    combined = "\n\n".join(parts).strip()
    if not combined:
        raise DocumentExtractionError(
            "no_extractable_text",
            "This PDF appears to be scanned or image-only and contains no extractable text. "
            "OCR is not enabled on the server; please upload a text-based PDF, DOCX, TXT, or paste the text.",
            422,
        )
    return combined, page_count, sections, warnings


def _extract_docx(content: bytes) -> tuple[str, list[DocumentPageMetadata], list[str]]:
    # Guard against corrupt files, non-ZIP disguises, and zip bombs
    if not content.startswith(b"PK\x03\x04"):
        raise DocumentExtractionError(
            "invalid_docx_header",
            "This file does not appear to be a valid DOCX document.",
            400,
        )
    try:
        with zipfile.ZipFile(io.BytesIO(content)) as zf:
            names = set(zf.namelist())
            if "word/document.xml" not in names:
                raise DocumentExtractionError(
                    "invalid_docx_structure",
                    "This ZIP archive is not a valid Word (.docx) document.",
                    400,
                )
            total_uncompressed = sum(info.file_size for info in zf.infolist())
            if total_uncompressed > MAX_DOCX_UNCOMPRESSED_BYTES:
                raise DocumentExtractionError(
                    "docx_too_large_uncompressed",
                    "This DOCX expands beyond the safe processing limit.",
                    413,
                )
    except DocumentExtractionError:
        raise
    except zipfile.BadZipFile as exc:
        raise DocumentExtractionError(
            "corrupt_docx",
            "Could not open this DOCX file. It may be corrupted.",
            400,
        ) from exc

    try:
        from docx import Document
    except ImportError as exc:  # pragma: no cover
        raise DocumentExtractionError(
            "docx_parser_unavailable",
            "DOCX extraction dependency (python-docx) is not installed on the server.",
            503,
        ) from exc

    try:
        doc = Document(io.BytesIO(content))
    except Exception as exc:
        raise DocumentExtractionError(
            "corrupt_docx",
            "Could not parse this DOCX document.",
            400,
        ) from exc

    parts: list[str] = []
    sections: list[DocumentPageMetadata] = []
    warnings: list[str] = []
    cursor = 0

    def _append(block_text: str, label: str, idx: int) -> None:
        nonlocal cursor
        clean = _normalize_text(block_text)
        if not clean:
            return
        if parts:
            cursor += 2
        start = cursor
        end = start + len(clean)
        parts.append(clean)
        sections.append(
            DocumentPageMetadata(
                index=idx,
                label=label,
                char_start=start,
                char_end=end,
                char_count=len(clean),
            )
        )
        cursor = end

    # Walk body elements in document order so paragraphs & tables keep context
    from docx.oxml.text.paragraph import CT_P
    from docx.oxml.table import CT_Tbl
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    sec_idx = 0
    for child in doc.element.body.iterchildren():
        if isinstance(child, CT_P):
            para = Paragraph(child, doc)
            txt = para.text.strip()
            if not txt:
                continue
            sec_idx += 1
            style_name = (para.style.name if para.style else "") or ""
            label = f"Heading ({sec_idx})" if style_name.lower().startswith("heading") else f"Paragraph {sec_idx}"
            _append(txt, label, sec_idx)
        elif isinstance(child, CT_Tbl):
            tbl = Table(child, doc)
            row_lines: list[str] = []
            for row in tbl.rows[:MAX_CSV_ROWS]:
                cells = [re.sub(r"\s+", " ", c.text).strip() for c in row.cells[:MAX_CSV_COLS]]
                if any(cells):
                    row_lines.append(" | ".join(cells))
            if row_lines:
                sec_idx += 1
                _append("\n".join(row_lines), f"Table {sec_idx}", sec_idx)

    combined = "\n\n".join(parts).strip()
    if not combined:
        raise DocumentExtractionError(
            "empty_document",
            "This DOCX file contains no extractable text.",
            422,
        )
    return combined, sections, warnings


def _extract_plain_text(content: bytes) -> tuple[str, list[DocumentPageMetadata], list[str]]:
    if b"\x00" in content[:4096]:
        raise DocumentExtractionError(
            "binary_file",
            "This file appears to be binary rather than UTF-8 text.",
            400,
        )
    warnings: list[str] = []
    try:
        decoded = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise DocumentExtractionError(
            "invalid_encoding",
            "Please save text and Markdown files as UTF-8 before uploading.",
            400,
        ) from exc

    cleaned = _normalize_text(decoded)
    if not cleaned:
        raise DocumentExtractionError("empty_document", "The uploaded document is empty.", 422)
    sections = [
        DocumentPageMetadata(
            index=1,
            label="Full text",
            char_start=0,
            char_end=len(cleaned),
            char_count=len(cleaned),
        )
    ]
    return cleaned, sections, warnings


def _extract_csv(content: bytes) -> tuple[str, list[DocumentPageMetadata], list[str]]:
    raw_text, _, warnings = _extract_plain_text(content)
    reader = csv.reader(io.StringIO(raw_text))
    rows: list[str] = []
    for i, row in enumerate(reader):
        if i >= MAX_CSV_ROWS:
            warnings.append(f"CSV has more than {MAX_CSV_ROWS} rows; only the first {MAX_CSV_ROWS} rows were extracted.")
            break
        cells = [c.strip() for c in row[:MAX_CSV_COLS]]
        if any(cells):
            rows.append(" | ".join(cells))
    if not rows:
        raise DocumentExtractionError("empty_document", "The uploaded CSV file contains no data rows.", 422)
    cleaned = "\n".join(rows).strip()
    sections = [
        DocumentPageMetadata(
            index=1,
            label=f"CSV rows (1-{len(rows)})",
            char_start=0,
            char_end=len(cleaned),
            char_count=len(cleaned),
        )
    ]
    return cleaned, sections, warnings


def extract_document(filename: str | None, content: bytes) -> DocumentExtractResponse:
    """Validate and extract plain text + provenance metadata from an uploaded document."""
    safe_name = _safe_filename(filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise DocumentExtractionError(
            "unsupported_format",
            f"Unsupported file type '{ext or 'unknown'}'. Allowed formats: PDF, DOCX, TXT, Markdown (.md), CSV.",
            415,
        )

    size_bytes = len(content)
    if size_bytes == 0:
        raise DocumentExtractionError("empty_document", "The uploaded file is empty (0 bytes).", 422)
    if size_bytes > MAX_UPLOAD_BYTES:
        raise DocumentExtractionError(
            "file_too_large",
            f"File exceeds the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB upload limit.",
            413,
        )

    page_count: Optional[int] = None
    if ext == ".pdf":
        file_type: DocFileType = "pdf"
        extracted, page_count, sections, warnings = _extract_pdf(content)
    elif ext == ".docx":
        file_type = "docx"
        extracted, sections, warnings = _extract_docx(content)
    elif ext == ".csv":
        file_type = "csv"
        extracted, sections, warnings = _extract_csv(content)
    elif ext in (".md", ".markdown"):
        file_type = "md"
        extracted, sections, warnings = _extract_plain_text(content)
    else:
        file_type = "txt"
        extracted, sections, warnings = _extract_plain_text(content)

    # Never silently truncate oversized extracted text! Reject with explicit error.
    if len(extracted) > MAX_EXTRACTED_CHARS:
        raise DocumentExtractionError(
            "extracted_text_too_long",
            f"Extracted text is {len(extracted):,} characters, exceeding the {MAX_EXTRACTED_CHARS:,}-character analysis limit. "
            "Please upload a shorter document or split it into sections.",
            413,
        )

    source_id = _build_source_id(safe_name, content)
    text_hash = hashlib.sha256(extracted.encode("utf-8")).hexdigest()[:16]

    return DocumentExtractResponse(
        source_id=source_id,
        filename=safe_name,
        file_type=file_type,
        size_bytes=size_bytes,
        page_count=page_count,
        char_count=len(extracted),
        extracted_text=extracted,
        original_extracted_hash=text_hash,
        sections=sections,
        warnings=warnings,
        truncated=False,
        retained=False,
    )
