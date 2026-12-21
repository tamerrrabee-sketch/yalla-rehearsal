# Diagnostic glue: the one place that defines the OLD build's known offline side effect, so it is recorded separately
# and never confused with an unexpected attempt. Only the baseline may show these; the candidate must show none.
# An attempt is written as tests/repair_h8a_check.py Net.show() prints it: "<type> <loopback|other-host> <path> -> <outcome>".
import ast, re
KNOWN_OLD_IMAGE = re.compile(r'^image loopback /(photos/nubia\.webp|icons/logo\.webp) -> (failed|finished|pending)$')
ATTEMPTS_FAIL = re.compile(r'^offline answers made (\d+) request attempt\(s\): (\[.*\])$')

def split(attempts):
    known = [a for a in attempts if KNOWN_OLD_IMAGE.match(a)]
    return known, [a for a in attempts if not KNOWN_OLD_IMAGE.match(a)]

def parse_attempts_fail(msg):
    """The attempts listed in an 'offline answers made N request attempt(s): [...]' failure, or None."""
    m = ATTEMPTS_FAIL.match(msg)
    if not m: return None
    try: lst = ast.literal_eval(m.group(2))
    except Exception: return None
    return lst if isinstance(lst, list) and len(lst) == int(m.group(1)) else None
