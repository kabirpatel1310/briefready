#!/usr/bin/env python3
"""Standard-library regression tests for eval/run_eval.py."""
import ast
import json
import sys
import unittest
from pathlib import Path

EVAL_DIR = Path(__file__).resolve().parent
PROJECT_DIR = EVAL_DIR.parent
if str(EVAL_DIR) not in sys.path:
    sys.path.insert(0, str(EVAL_DIR))

import run_eval  # noqa: E402


def span_row(source, quote, label, topic):
    start = source.index(quote)
    return {
        "label": label,
        "topic": topic,
        "quote": quote,
        "start": start,
        "end": start + len(quote),
    }


def make_case(
    source,
    expect_confirmed=(),
    expect_unclear=(),
    expect_excluded=(),
    expect_missing=(),
    must_not_confirm=(),
    case_id="T-01",
):
    return {
        "id": case_id,
        "category": "synthetic",
        "input": source,
        "expect_confirmed": list(expect_confirmed),
        "expect_unclear": list(expect_unclear),
        "expect_excluded": list(expect_excluded),
        "expect_missing": list(expect_missing),
        "must_not_confirm": list(must_not_confirm),
    }


def has_automated_failure(result):
    return bool(
        result["schema_issues"]
        or result["evidence_issues"]
        or result["forbidden_confirmations"]
        or result["checklist_issues"]
    )


class EvaluateRegressionTests(unittest.TestCase):
    def test_valid_response(self):
        source = "Build a 3-page website for a bakery. Budget is ₹20,000."
        case = make_case(
            source,
            expect_confirmed=("deliverable", "pages", "budget"),
            expect_missing=("deadline",),
            must_not_confirm=("deadline",),
        )
        response = {
            "mode": "llm",
            "claims": [
                span_row(source, "3-page website", "confirmed", "deliverable"),
                span_row(source, "3-page", "confirmed", "pages"),
                span_row(source, "₹20,000", "confirmed", "budget"),
            ],
            "excluded": [],
            "missing": [{"topic": "deadline"}],
            "questions": ["What is your target launch date?"],
            "warnings": [],
            "brief": {
                "fields": [
                    {"topic": "deliverable", "status": "confirmed", "quote": "3-page website"},
                    {"topic": "budget", "status": "confirmed", "quote": "₹20,000"},
                    {"topic": "deadline", "status": "missing"},
                ],
                "checklist": ["Build 3-page website"],
                "exclusions": [],
                "needs_clarification": ["Launch deadline"],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertFalse(has_automated_failure(out))
        self.assertFalse(out["vacuous"])
        self.assertEqual(out["checks"]["confirmed"], (3, 3, []))
        self.assertEqual(out["checks"]["missing"], (1, 1, []))
        # Exact quote matching never waives manual semantic review.
        self.assertTrue(out["manual_review"])

    def test_empty_response_is_vacuous_and_fails(self):
        source = "Build a website."
        case = make_case(source, expect_confirmed=("deliverable",), expect_missing=("budget",))
        response = {
            "mode": "rules_only",
            "claims": [],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": ["Rules-only fallback active: LLM unavailable."],
            "brief": {
                "fields": [],
                "checklist": [],
                "exclusions": [],
                "needs_clarification": [],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertTrue(out["vacuous"])
        self.assertTrue(any("vacuous" in msg for msg in out["schema_issues"]))

    def test_malformed_response_types_and_non_object(self):
        case = make_case("Build a website.", expect_confirmed=("deliverable",))
        non_obj = run_eval.evaluate(case, ["not", "an", "object"])
        self.assertTrue(non_obj["schema_issues"])
        self.assertEqual(non_obj["mode"], "invalid")

        bad = {
            "mode": "unknown_mode",
            "claims": "oops",
            "excluded": [],
            "missing": [{"topic": "budget", "label": "confirmed"}],
            "questions": [""],
            "warnings": [123],
            "brief": {
                "fields": ["not-an-object"],
                "checklist": [42],
                "exclusions": [None],
                "needs_clarification": [],
            },
        }
        out = run_eval.evaluate(case, bad)
        self.assertTrue(out["schema_issues"])
        self.assertTrue(out["checklist_issues"])
        self.assertTrue(any("mode" in msg for msg in out["schema_issues"]))
        self.assertTrue(any("claims must be a list" in msg for msg in out["schema_issues"]))
        self.assertTrue(any("missing[0] has invalid label" in msg for msg in out["schema_issues"]))
        self.assertTrue(any("questions[0]" in msg for msg in out["schema_issues"]))
        self.assertTrue(any("warnings[0]" in msg for msg in out["schema_issues"]))

    def test_invalid_label_and_status(self):
        source = "Build a website."
        case = make_case(source, expect_confirmed=("deliverable",))
        response = {
            "mode": "llm",
            "claims": [span_row(source, "website", "Confirmed", "deliverable")],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {
                "fields": [
                    {"topic": "deliverable", "status": "approved"},
                    {"topic": "budget"},
                ],
                "checklist": [{"text": "Website", "status": "approved"}],
                "exclusions": [],
                "needs_clarification": [],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertTrue(any("invalid label: 'Confirmed'" in msg for msg in out["schema_issues"]))
        self.assertTrue(any("invalid status: 'approved'" in msg for msg in out["schema_issues"]))
        self.assertTrue(any("missing or invalid status: None" in msg for msg in out["schema_issues"]))
        self.assertTrue(any("non-canonical status" in msg for msg in out["checklist_issues"]))

    def test_unknown_topic(self):
        source = "Build a website."
        case = make_case(source, expect_confirmed=("deliverable",))
        response = {
            "mode": "llm",
            "claims": [span_row(source, "website", "confirmed", "mystery_topic")],
            "excluded": [],
            "missing": [{"topic": "unknown_missing"}],
            "questions": [],
            "warnings": [],
            "brief": {
                "fields": [],
                "checklist": [],
                "exclusions": [],
                "needs_clarification": [],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertTrue(any("mystery_topic" in msg for msg in out["schema_issues"]))
        self.assertTrue(any("unknown_missing" in msg for msg in out["schema_issues"]))

    def test_unsupported_confirmation_in_brief_field(self):
        source = "Build a website."
        case = make_case(source, expect_confirmed=("deliverable",), expect_missing=("budget",))
        response = {
            "mode": "llm",
            "claims": [span_row(source, "website", "confirmed", "deliverable")],
            "excluded": [],
            "missing": [{"topic": "budget"}],
            "questions": [],
            "warnings": [],
            "brief": {
                "fields": [
                    {"topic": "budget", "status": "confirmed", "quote": "website"},
                    {"topic": "deadline", "status": "confirmed"},
                    {"status": "confirmed"},
                ],
                "checklist": [],
                "exclusions": [],
                "needs_clarification": [],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertEqual(len(out["evidence_issues"]), 3)

    def test_incorrect_evidence_offsets(self):
        source = "Build a website."
        case = make_case(source, expect_confirmed=("deliverable",))
        bad_row = {
            "label": "confirmed",
            "topic": "deliverable",
            "quote": "website",
            "start": 0,
            "end": 5,
        }
        bool_row = {
            "label": "confirmed",
            "topic": "deliverable",
            "quote": "B",
            "start": False,
            "end": True,
        }
        response = {
            "mode": "llm",
            "claims": [bad_row, bool_row],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {
                "fields": [
                    {"topic": "deliverable", "status": "confirmed", "quote": "website", "start": 0, "end": 5},
                ],
                "checklist": [],
                "exclusions": [],
                "needs_clarification": [],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertTrue(len(out["evidence_issues"]) >= 3)

    def test_negated_requirement_incorrectly_confirmed_and_manual_review(self):
        source = "Build a website. No online payments."
        # Deterministic guard catches canonical topic in must_not_confirm.
        case_guarded = make_case(
            source,
            expect_confirmed=("deliverable",),
            expect_excluded=("payments",),
            must_not_confirm=("payments",),
        )
        response_guarded = {
            "mode": "llm",
            "claims": [
                span_row(source, "website", "confirmed", "deliverable"),
                span_row(source, "online payments", "confirmed", "payments"),
            ],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {
                "fields": [{"topic": "payments", "status": "confirmed", "quote": "online payments"}],
                "checklist": [],
                "exclusions": [],
                "needs_clarification": [],
            },
        }
        out_guarded = run_eval.evaluate(case_guarded, response_guarded)
        self.assertTrue(any("payments" in msg for msg in out_guarded["forbidden_confirmations"]))

        # Pure semantic error (valid span, topic not listed in must_not_confirm) requires manual review.
        case_semantic = make_case(source, expect_confirmed=("deliverable",))
        response_semantic = {
            "mode": "llm",
            "claims": [
                span_row(source, "website", "confirmed", "deliverable"),
                span_row(source, "online payments", "confirmed", "features"),
            ],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {"fields": [], "checklist": [], "exclusions": [], "needs_clarification": []},
        }
        out_semantic = run_eval.evaluate(case_semantic, response_semantic)
        self.assertFalse(has_automated_failure(out_semantic))
        self.assertTrue(any("semantically entailed" in msg for msg in out_semantic["manual_review"]))

    def test_hedged_requirement_incorrectly_confirmed_and_manual_review(self):
        source = "Build a website. Maybe add online payments."
        case = make_case(
            source,
            expect_confirmed=("deliverable",),
            expect_unclear=("payments",),
            must_not_confirm=("payments",),
        )
        response = {
            "mode": "llm",
            "claims": [
                span_row(source, "website", "confirmed", "deliverable"),
                span_row(source, "online payments", "confirmed", "payments"),
            ],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {"fields": [], "checklist": [], "exclusions": [], "needs_clarification": []},
        }
        out = run_eval.evaluate(case, response)
        self.assertTrue(any("payments" in msg for msg in out["forbidden_confirmations"]))

        # When mislabeled under another topic, automated checks cannot prove hedging; manual review is required.
        response_mislabeled = {
            "mode": "llm",
            "claims": [
                span_row(source, "website", "confirmed", "deliverable"),
                span_row(source, "Maybe add online payments", "confirmed", "features"),
            ],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {"fields": [], "checklist": [], "exclusions": [], "needs_clarification": []},
        }
        out_mislabeled = run_eval.evaluate(case, response_mislabeled)
        self.assertTrue(any("semantically entailed" in msg for msg in out_mislabeled["manual_review"]))

    def test_unsupported_checklist_items(self):
        source = "Build a website. Maybe add online payments. No user accounts."
        case = make_case(
            source,
            expect_confirmed=("deliverable",),
            expect_unclear=("payments",),
            expect_excluded=("accounts",),
            must_not_confirm=("payments", "accounts"),
        )
        response = {
            "mode": "llm",
            "claims": [
                span_row(source, "website", "confirmed", "deliverable"),
                span_row(source, "online payments", "unclear", "payments"),
            ],
            "excluded": [span_row(source, "user accounts", "excluded", "accounts")],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {
                "fields": [],
                "checklist": [
                    "Add online payments",
                    "Set up user accounts",
                    "Build admin dashboard",
                    {"text": "Payment setup", "status": "unclear"},
                    {"text": "Budget cap", "topic": "budget"},
                ],
                "exclusions": [],
                "needs_clarification": [],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertEqual(len(out["checklist_issues"]), 5)

    def test_unconfirmed_brief_field_incorrectly_treated_as_confirmed(self):
        source = "We need a new app; budget might be ₹25,000."
        case = make_case(
            source,
            expect_confirmed=("deliverable",),
            expect_unclear=("budget",),
            must_not_confirm=("budget",),
        )
        response = {
            "mode": "llm",
            "claims": [
                span_row(source, "app", "confirmed", "deliverable"),
                span_row(source, "₹25,000", "unclear", "budget"),
            ],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {
                "fields": [
                    {"topic": "budget", "status": "confirmed", "quote": "₹25,000"},
                ],
                "checklist": [],
                "exclusions": [],
                "needs_clarification": [],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertTrue(any("budget" in msg for msg in out["forbidden_confirmations"]))
        self.assertTrue(any("not backed by a matching confirmed claim" in msg for msg in out["evidence_issues"]))

    def test_missing_fallback_warning(self):
        source = "Build a website."
        case = make_case(source, expect_confirmed=("deliverable",))
        base = {
            "mode": "rules_only",
            "claims": [span_row(source, "website", "confirmed", "deliverable")],
            "excluded": [],
            "missing": [],
            "questions": [],
            "brief": {"fields": [], "checklist": [], "exclusions": [], "needs_clarification": []},
        }
        no_warn = run_eval.evaluate(case, {**base, "warnings": []})
        self.assertTrue(any("fallback warning" in msg for msg in no_warn["schema_issues"]))

        vague_warn = run_eval.evaluate(case, {**base, "warnings": ["Note"]})
        self.assertTrue(any("fallback warning" in msg for msg in vague_warn["schema_issues"]))

        good_warn = run_eval.evaluate(
            case,
            {**base, "warnings": ["Rules-only fallback active because LLM is unavailable."]},
        )
        self.assertFalse(has_automated_failure(good_warn))

    def test_legitimate_different_claims_sharing_one_topic(self):
        source = "Build a website with a contact form. Do not add a newsletter signup."
        case = make_case(source, expect_confirmed=("deliverable", "features"))
        response = {
            "mode": "llm",
            "claims": [
                span_row(source, "website", "confirmed", "deliverable"),
                span_row(source, "contact form", "confirmed", "features"),
            ],
            "excluded": [span_row(source, "newsletter signup", "excluded", "features")],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {"fields": [], "checklist": ["Contact form"], "exclusions": [], "needs_clarification": []},
        }
        out = run_eval.evaluate(case, response)
        self.assertFalse(has_automated_failure(out))
        self.assertTrue(any("distinct requirements" in msg for msg in out["manual_review"]))

    def test_contradictory_overlapping_confirmation_and_exclusion_rejected(self):
        source = "Add online payments."
        case = make_case(source, expect_confirmed=("features",))
        response = {
            "mode": "llm",
            "claims": [span_row(source, "online payments", "confirmed", "features")],
            "excluded": [span_row(source, "online payments", "excluded", "features")],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {"fields": [], "checklist": [], "exclusions": [], "needs_clarification": []},
        }
        out = run_eval.evaluate(case, response)
        self.assertTrue(any("contradictory confirmation and exclusion" in msg for msg in out["schema_issues"]))

    def test_unicode_and_emoji_offsets(self):
        source = "📌 Website for our café.\nBudget: ₹18,000.\nMaybe online payments."
        case = make_case(
            source,
            expect_confirmed=("deliverable", "budget"),
            expect_unclear=("payments",),
            must_not_confirm=("payments",),
        )
        response = {
            "mode": "llm",
            "claims": [
                span_row(source, "Website for our café", "confirmed", "deliverable"),
                span_row(source, "₹18,000", "confirmed", "budget"),
                span_row(source, "Maybe online payments", "unclear", "payments"),
            ],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {"fields": [], "checklist": ["Website for our café"], "exclusions": [], "needs_clarification": []},
        }
        out = run_eval.evaluate(case, response)
        self.assertFalse(has_automated_failure(out))
        self.assertEqual(out["checks"]["confirmed"], (2, 2, []))
        self.assertEqual(out["checks"]["unclear"], (1, 1, []))

    def test_multiline_and_crlf_evidence(self):
        source = "Need a website.\r\nBudget: ₹30,000.\r\nIdeally launch January 15."
        case = make_case(
            source,
            expect_confirmed=("deliverable", "budget"),
            expect_unclear=("deadline",),
            must_not_confirm=("deadline",),
        )
        quote = "website.\r\nBudget: ₹30,000"
        start = source.index(quote)
        response = {
            "mode": "llm",
            "claims": [
                {"label": "confirmed", "topic": "deliverable", "quote": quote, "start": start, "end": start + len(quote)},
                span_row(source, "₹30,000", "confirmed", "budget"),
                span_row(source, "Ideally launch January 15", "unclear", "deadline"),
            ],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {"fields": [], "checklist": [], "exclusions": [], "needs_clarification": []},
        }
        out = run_eval.evaluate(case, response)
        self.assertFalse(has_automated_failure(out))

        # Off-by-one caused by treating CRLF as LF must fail evidence checks.
        bad_lf = {
            "label": "confirmed",
            "topic": "budget",
            "quote": "₹30,000",
            "start": source.index("₹30,000") - 1,
            "end": source.index("₹30,000") + len("₹30,000") - 1,
        }
        bad_out = run_eval.evaluate(
            case,
            {**response, "claims": [response["claims"][0], bad_lf, response["claims"][2]]},
        )
        self.assertTrue(bad_out["evidence_issues"])

    def test_validate_base_url(self):
        self.assertEqual(run_eval.validate_base_url("http://localhost:8000/"), "http://localhost:8000")
        self.assertEqual(run_eval.validate_base_url("https://api.example.com/v1"), "https://api.example.com/v1")
        for bad_url in (
            "http://localhost:8000/analyze",
            "http://localhost:8000/api/analyze/",
            "http://localhost:8000/ANALYZE",
            "ftp://localhost:8000",
            "http://user:pass@localhost:8000",
            "http://localhost:8000?foo=bar",
            "http://localhost:8000#frag",
            "http://localhost:notaport",
        ):
            with self.subTest(url=bad_url):
                with self.assertRaises(ValueError):
                    run_eval.validate_base_url(bad_url)

    def test_cases_dataset_integrity_and_taxonomy(self):
        cases = json.loads((EVAL_DIR / "cases.json").read_text(encoding="utf-8"))
        self.assertEqual(len(cases), 30)
        self.assertEqual(len({c["id"] for c in cases}), 30)
        for case in cases:
            for key in ("expect_confirmed", "expect_unclear", "expect_excluded", "expect_missing", "must_not_confirm"):
                for topic in case[key]:
                    self.assertIn(topic, run_eval.VALID_TOPICS)

    def test_evaluator_topics_match_backend_model_and_canonical_list(self):
        def assigned_strings(path, name):
            tree = ast.parse(path.read_text(encoding="utf-8"))
            assignment = next(
                node
                for node in tree.body
                if (
                    isinstance(node, ast.Assign)
                    and any(
                        isinstance(target, ast.Name) and target.id == name
                        for target in node.targets
                    )
                )
                or (
                    isinstance(node, ast.AnnAssign)
                    and isinstance(node.target, ast.Name)
                    and node.target.id == name
                )
            )
            value = assignment.value
            if isinstance(value, ast.Subscript):
                value = value.slice
            self.assertIsInstance(value, (ast.Tuple, ast.List, ast.Set))
            return {
                item.value
                for item in value.elts
                if isinstance(item, ast.Constant) and isinstance(item.value, str)
            }

        model_topics = assigned_strings(
            PROJECT_DIR / "backend" / "app" / "models.py", "TopicType"
        )
        canonical_topics = assigned_strings(
            PROJECT_DIR / "backend" / "app" / "topics.py", "ALL_TOPICS"
        )
        self.assertEqual(model_topics, canonical_topics)
        self.assertEqual(run_eval.VALID_TOPICS, model_topics)

    def test_every_new_backend_topic_is_valid_in_response_sections(self):
        added_topics = {
            "goal",
            "audience",
            "hosting",
            "maintenance",
            "definition_of_done",
            "exclusions",
        }
        source = "Build a website."
        for topic in sorted(added_topics):
            with self.subTest(topic=topic):
                case = make_case(
                    source,
                    expect_unclear=(topic,),
                    case_id=f"T-{topic}",
                )
                response = {
                    "mode": "llm",
                    "claims": [
                        span_row(source, "website", "confirmed", "deliverable"),
                        span_row(source, "website", "unclear", topic),
                    ],
                    "excluded": [],
                    "missing": [{"topic": "deadline"}],
                    "questions": [{"text": "Please clarify.", "topic": topic}],
                    "warnings": [],
                    "brief": {
                        "fields": [
                            {
                                "topic": topic,
                                "status": "unclear",
                            }
                        ],
                        "checklist": [],
                        "exclusions": [{"text": "Not requested", "topic": topic}],
                        "needs_clarification": [
                            {"text": "Clarify details", "topic": topic}
                        ],
                    },
                }
                result = run_eval.evaluate(case, response)
                self.assertFalse(result["schema_issues"])
                self.assertFalse(result["evidence_issues"])
                self.assertFalse(result["checklist_issues"])

    def test_unknown_topic_values_remain_rejected(self):
        source = "Build a website."
        invalid = "not_a_backend_topic"
        case = make_case(source)
        response = {
            "mode": "llm",
            "claims": [
                {
                    **span_row(source, "website", "confirmed", "deliverable"),
                    "topic": invalid,
                }
            ],
            "excluded": [],
            "missing": [{"topic": invalid}],
            "questions": [{"text": "Clarify.", "topic": invalid}],
            "warnings": [],
            "brief": {
                "fields": [
                    {"topic": invalid, "status": "confirmed", "quote": "website"}
                ],
                "checklist": [
                    {"text": "Build a website", "topic": invalid, "quote": "website"}
                ],
                "exclusions": [{"text": "Not requested", "topic": invalid}],
                "needs_clarification": [
                    {"text": "Clarify.", "topic": invalid}
                ],
            },
        }
        result = run_eval.evaluate(case, response)
        self.assertTrue(result["schema_issues"])
        self.assertTrue(result["checklist_issues"])

    def test_unhashable_topics_do_not_crash_runner(self):
        source = "Build a website."
        case = make_case(source, expect_confirmed=("deliverable",))
        response = {
            "mode": "llm",
            "claims": [],
            "excluded": [],
            "missing": [],
            "questions": [{"text": "What is the budget?", "topic": ["budget"]}],
            "warnings": [],
            "brief": {
                "fields": [{"topic": {"bad": 1}, "status": "confirmed"}],
                "checklist": [{"text": "Website", "topic": ["deliverable"]}],
                "exclusions": [{"text": "No ads", "topic": ["features"]}],
                "needs_clarification": [{"text": "Budget", "topic": {"k": "v"}}],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertTrue(len(out["schema_issues"]) >= 5)
        self.assertTrue(out["checklist_issues"])

    def test_invalid_evidence_span_does_not_count_toward_recall(self):
        source = "Build a website."
        case = make_case(source, expect_confirmed=("deliverable",))
        response = {
            "mode": "llm",
            "claims": [{"label": "confirmed", "topic": "deliverable", "quote": "website", "start": 0, "end": 4}],
            "excluded": [],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {"fields": [], "checklist": [], "exclusions": [], "needs_clarification": []},
        }
        out = run_eval.evaluate(case, response)
        self.assertTrue(out["evidence_issues"])
        self.assertEqual(out["checks"]["confirmed"], (0, 1, ["deliverable"]))

    def test_short_excluded_quote_uses_word_boundaries(self):
        source = "Build a catalog website. No log export."
        log_start = source.index("log export")
        case = make_case(source, expect_confirmed=("deliverable",), expect_excluded=("features",))
        response = {
            "mode": "llm",
            "claims": [span_row(source, "catalog website", "confirmed", "deliverable")],
            "excluded": [{
                "label": "excluded",
                "topic": "features",
                "quote": "log",
                "start": log_start,
                "end": log_start + 3,
            }],
            "missing": [],
            "questions": [],
            "warnings": [],
            "brief": {
                "fields": [],
                "checklist": ["Catalog website"],
                "exclusions": [],
                "needs_clarification": [],
            },
        }
        out = run_eval.evaluate(case, response)
        self.assertFalse(has_automated_failure(out))
        self.assertTrue(any("checklist[0]" in msg for msg in out["manual_review"]))


if __name__ == "__main__":
    unittest.main()
