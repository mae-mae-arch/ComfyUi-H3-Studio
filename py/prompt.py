"""Cast aliases in structured H3 prompts.

The BExplains encoder resolves <alias> tags in plain prompts but passes a
structured prompt (subject_definitions:, [Shot 1], ...) to the model as typed.
Here the aliases become the <Subject N> / <Picture N> tags H3 knows.
"""
import json
import re

SECTIONS = ("subject_definitions", "summary", "retention_analysis", "detailed_description", "description",
            "overall_soundscape", "non_diegetic_music")
HEADER = re.compile(r"^[ \t]*(" + "|".join(SECTIONS) + r")[ \t]*:", re.MULTILINE | re.IGNORECASE)
LABELS = {"image": "Picture", "video": "Video", "audio": "Audio"}
# These roles are defined as a <Subject N>; the others (outfit, style, voice, motion) are named by their picture/audio/video.
SUBJECT_ROLES = ("character", "item", "subject", "location")


def _is_json(prompt):
    try:
        return isinstance(json.loads(prompt), dict)
    except ValueError:
        return False


def group_labels(references):
    """The <Picture N> / <Video N> / <Audio N> tags of each group, numbered like the encoder does."""
    counters = dict.fromkeys(LABELS, 0)
    labels = []
    for group in references["groups"]:
        tags = []
        for entry in group["entries"]:
            counters[entry["kind"]] += 1
            tags.append(f"<{LABELS[entry['kind']]} {counters[entry['kind']]}>")
        labels.append(tags)
    return labels


def resolve_aliases(prompt, references):
    """Replace the cast aliases of a structured prompt; any other prompt is returned unchanged."""
    if not HEADER.search(prompt) and not _is_json(prompt):
        return prompt
    tags, subjects, number = {}, {}, 0
    for group, labels in zip(references["groups"], group_labels(references)):
        shown = " and ".join(labels)
        tag = shown
        if group["role"] in SUBJECT_ROLES:
            number += 1
            tag = f"<Subject {number}>"
            subjects[tag] = (group["role"], shown)
        if group.get("alias"):
            tags[f"<{group['alias']}>".casefold()] = tag
    used = []

    def swap(match):
        tag = tags.get(match.group().casefold())
        if tag is None:
            return match.group()
        if tag in subjects and tag not in used:
            used.append(tag)
        return tag

    prompt = re.sub(r"<[^<>]+>", swap, prompt)
    return _define(prompt, {tag: subjects[tag] for tag in used}) if HEADER.search(prompt) else prompt


def _define(prompt, subjects):
    """Make sure subject_definitions ties every aliased subject to its pictures."""
    if not subjects:
        return prompt
    headers = list(HEADER.finditer(prompt))
    start = next((m for m in headers if m.group(1).lower() == "subject_definitions"), None)
    if start is None:
        before, body, after = "subject_definitions:", "", "\n\n" + prompt
    else:
        end = next((m.start() for m in headers if m.start() > start.start()), len(prompt))
        before, body, after = prompt[:start.end()], prompt[start.end():end].rstrip(), prompt[end:]
        after = "\n\n" + after if after else ""
    lines = body.split("\n")
    for tag, (role, shown) in sorted(subjects.items(), key=lambda s: int(s[0][9:-1])):
        i = next((i for i, line in enumerate(lines) if line.lstrip().startswith(tag)), None)
        if i is None:
            lines.append(f"{tag} is the {role} shown in {shown}.")
        elif shown.split(" and ")[0] not in lines[i]:
            lines[i] = f"{lines[i].rstrip()} {tag} is shown in {shown}."
    return before + "\n".join(lines) + after
