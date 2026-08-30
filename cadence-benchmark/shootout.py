#!/usr/bin/env python3
"""One-off model shootout: measures JSON compliance + extraction accuracy of
local Ollama models (<20B) against a 50-case stratified fixture sample.

Uses the SAME system prompt + JSON schema as the real provider (imported from
../cadence-llm-client/providers) so results transfer to the live pipeline.

Usage: python3 shootout.py
"""
import json
import sys
import time
import urllib.request
import argparse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "cadence-llm-client"))

from providers import get_system_prompt, validate_extraction  # noqa: E402

OLLAMA = "http://localhost:11434/api/generate"
MODELS = ["ornith:9b", "qwen3.5:9b", "gemma4:12b", "qwen2.5-coder:14b", "granite4.1:8b"]
SAMPLE_SIZE = 50
CURRENT_DATE = time.strftime("%Y-%m-%d")


def load_sample(sample_size=SAMPLE_SIZE):
    fixtures = json.loads((Path(__file__).parent / "fixtures" / "text.json").read_text())
    # Round-robin across intent combinations prevents an ordered fixture file
    # from accidentally producing a create-task-only benchmark sample.
    groups = {}
    for fixture in fixtures:
        key = tuple(sorted(intent["type"] for intent in fixture["expected"]["intents"]))
        groups.setdefault(key, []).append(fixture)
    selected = []
    group_values = list(groups.values())
    cursor = 0
    while len(selected) < min(sample_size, len(fixtures)):
        group = group_values[cursor % len(group_values)]
        if group:
            selected.append(group.pop(0))
        cursor += 1
    return selected


def call_model(model, system, prompt, schema):
    body = json.dumps({
        "model": model,
        "system": system,
        "prompt": prompt,
        "format": schema,
        "stream": False,
        "options": {"temperature": 0.1, "num_predict": 768},
    }).encode()
    request = urllib.request.Request(OLLAMA, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=180) as response:
        payload = json.loads(response.read().decode())
        return payload.get("response", "") or payload.get("thinking", "")


def multiset_f1(expected_types, actual_types):
    from collections import Counter
    expected, actual = Counter(expected_types), Counter(actual_types)
    tp = sum((expected & actual).values())
    precision = tp / sum(actual.values()) if actual else 0.0
    recall = tp / sum(expected.values()) if expected else 0.0
    return (2 * precision * recall / (precision + recall)) if precision + recall else 0.0


def evaluate(fixtures, model, system, schema):
    stats = {
        "parse_ok": 0, "type_f1": 0.0, "date_ok": 0, "date_total": 0,
        "minutes_ok": 0, "minutes_total": 0, "catproj_ok": 0, "catproj_total": 0,
        "errors": 0, "total_tokens_secs": 0.0,
    }
    for fixture in fixtures:
        try:
            raw = call_model(model, system, fixture["input"], schema)
            payload = json.loads(raw)
            cleaned = validate_extraction(payload)
            stats["parse_ok"] += 1
        except Exception:
            stats["errors"] += 1
            print(f"  {model}: {fixture['id']} parse failed", flush=True)
            continue
        actual_intents = cleaned["intents"]
        expected_intents = fixture["expected"]["intents"]
        stats["type_f1"] += multiset_f1([i["type"] for i in expected_intents], [i["type"] for i in actual_intents])

        for expected_intent in expected_intents:
            if expected_intent.get("due_date"):
                stats["date_total"] += 1
                for actual_intent in actual_intents:
                    if actual_intent.get("type") == expected_intent["type"] and str(actual_intent.get("due_date"))[:10] == str(expected_intent["due_date"])[:10]:
                        stats["date_ok"] += 1
                        break
            if expected_intent.get("date") and expected_intent.get("minutes"):
                stats["minutes_total"] += 1
                for actual_intent in actual_intents:
                    if actual_intent.get("type") == expected_intent["type"] and actual_intent.get("minutes") == expected_intent["minutes"]:
                        stats["minutes_ok"] += 1
                        break
            if expected_intent.get("project") and expected_intent.get("category"):
                stats["catproj_total"] += 1
                for actual_intent in actual_intents:
                    if (actual_intent.get("type") == expected_intent["type"]
                            and (actual_intent.get("project") == expected_intent["project"])
                            and (actual_intent.get("category") == expected_intent["category"] or actual_intent.get("category") is None)):
                        stats["catproj_ok"] += 1
                        break

    n = len(fixtures)
    return {
        "model": model,
        "parse_rate": stats["parse_ok"] / n,
        "type_f1": stats["type_f1"] / n,
        "date_acc": stats["date_ok"] / stats["date_total"] if stats["date_total"] else None,
        "minutes_acc": stats["minutes_ok"] / stats["minutes_total"] if stats["minutes_total"] else None,
        "catproj_acc": stats["catproj_ok"] / stats["catproj_total"] if stats["catproj_total"] else None,
        "errors": stats["errors"],
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--models', nargs='+', default=MODELS)
    parser.add_argument('--cases', type=int, default=SAMPLE_SIZE)
    args = parser.parse_args()
    fixtures = load_sample(args.cases)
    system = get_system_prompt()
    schema = json.loads(json.dumps(__import__("providers").EXTRACTION_SCHEMA))
    print(f"model                    parse   typeF1  date   minutes cat/proj errs")
    results = []
    for model in args.models:
        started = time.time()
        print(f"Starting {model}: {len(fixtures)} cases", flush=True)
        try:
            result = evaluate(fixtures, model, system, schema)
        except Exception as error:
            print(f"{model:24} FAILED: {error}")
            continue
        result["wall_secs"] = round(time.time() - started, 1)
        results.append(result)
        Path(__file__).parent.joinpath("shootout-results.json").write_text(json.dumps(results, indent=2))
        print(f"{model:24} {result['parse_rate']:.2f}   {result['type_f1']:.2f}   "
              f"{str(round(result['date_acc'], 2)) if result['date_acc'] is not None else ' n/a':5} "
              f"{str(round(result['minutes_acc'], 2)) if result['minutes_acc'] is not None else ' n/a':7} "
              f"{str(round(result['catproj_acc'], 2)) if result['catproj_acc'] is not None else ' n/a':8} "
              f"{result['errors']:4}  ({result['wall_secs']}s)")
    Path(__file__).parent.joinpath("shootout-results.json").write_text(json.dumps(results, indent=2))
    print("\nSaved to shootout-results.json")


if __name__ == "__main__":
    main()
