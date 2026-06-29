"""听写工具前端逻辑单元测试（可在 Node 或 pytest 中运行 parser/grader 逻辑）。"""

import re
import sys
from pathlib import Path

# 将 web/js 中的逻辑用 Python 复刻用于测试（纯前端无 Node 时的轻量验证）

def parse_words(text, dedupe=True):
    if not text or not text.strip():
        return [], "请输入至少一个单词"
    raw = [w.strip() for w in re.split(r"[\n,，\s]+", text) if w.strip()]
    if not raw:
        return [], "请输入至少一个单词"
    invalid = [w for w in raw if not re.match(r"^[\w'-]+$", w, re.UNICODE)]
    if invalid:
        return [], "invalid"
    if dedupe:
        seen = set()
        out = []
        for w in raw:
            key = w.lower()
            if key not in seen:
                seen.add(key)
                out.append(w)
        return out, None
    return raw, None


def normalize(text):
    return text.strip().lower()


def grade_word(correct, user_input):
    return normalize(user_input) == normalize(correct)


def test_parse_and_grade():
    words, err = parse_words("apple\nbanana\napple")
    assert err is None
    assert words == ["apple", "banana"]

    assert grade_word("Beautiful", "beautiful") is True
    assert grade_word("computer", "compter") is False


if __name__ == "__main__":
    test_parse_and_grade()
    print("ok")
