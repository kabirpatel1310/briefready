
# BriefReady

### Clarify before you build.

**Team Two-Factor | CodeWarriors India 2026**

BriefReady is an AI-powered project clarification tool that transforms vague client requests into structured, evidence-backed project briefs.

Instead of making assumptions about what a client wants, BriefReady identifies what is confirmed, what remains unclear, what is missing, and what has explicitly been excluded.

## The Problem

Vague client requests create misunderstandings, scope creep, incorrect expectations and unnecessary revisions.

BriefReady helps freelancers clarify requirements before development begins.

## Core Workflow

1. Paste a client's project request.
2. Analyse the original wording.
3. Identify confirmed, unclear, missing and excluded requirements.
4. Show source quotations supporting extracted claims.
5. Generate an editable project brief.
6. Generate deliverables and prioritized client questions.
7. Edit and copy the resulting brief.

## Core Principle

Never present an assumption as a confirmed fact.

Every extracted requirement must be supported by the original request. Missing information must be explicitly marked for confirmation.

## Technology Stack

**Frontend**
- React
- Vite
- Tailwind CSS

**Backend**
- Python
- FastAPI
- Pydantic

**AI**
- Provider-agnostic LLM integration
- Deterministic evidence validation

**Deployment**
- Vercel (frontend)
- Render (backend)

## Repository Structure

- `/frontend` — User interface and frontend integration.
- `/backend` — AI extraction, validation and core logic.
- `/eval` — Evaluation cases and testing.
- `/docs` — Architecture, API contract, privacy and project documentation.

## Privacy

BriefReady is designed without user accounts or persistent request-history storage.

Do not paste confidential client information. External AI provider retention policies must also be considered.

API keys must remain server-side and must never be committed to Git.

## Current Development Status

Round 2 development is in progress.

Features and capabilities will be marked complete only after implementation and testing.

## Team Two-Factor

- Kabir Patel — Team Lead, Frontend, Integration and Deployment.
- Tiya Rai — AI, Backend, Core Logic and Security.
- Harsh Shah — Testing, Research, QA and Documentation.

## Project Status

CodeWarriors India 2026 — Round 2.
