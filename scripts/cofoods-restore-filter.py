#!/usr/bin/env python3
"""Make plain pg_dump SQL restorable locally (FK order + prod orphan rows)."""
import sys

DISABLE = """
DO $gum$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT quote_ident(n.nspname) AS sn, quote_ident(c.relname) AS tn
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind = 'r'
      AND n.nspname NOT IN ('pg_catalog', 'information_schema')
  LOOP
    EXECUTE 'ALTER TABLE ' || r.sn || '.' || r.tn || ' DISABLE TRIGGER ALL';
  END LOOP;
END $gum$;
"""

ENABLE = """
DO $gum$
DECLARE r RECORD;
BEGIN
  FOR r IN
    SELECT quote_ident(n.nspname) AS sn, quote_ident(c.relname) AS tn
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind = 'r'
      AND n.nspname NOT IN ('pg_catalog', 'information_schema')
  LOOP
    EXECUTE 'ALTER TABLE ' || r.sn || '.' || r.tn || ' ENABLE TRIGGER ALL';
  END LOOP;
END $gum$;
"""


def patch_fk_constraint(line: str) -> str:
    if "ADD CONSTRAINT" in line and "FOREIGN KEY" in line and " NOT VALID" not in line:
        stripped = line.rstrip()
        if stripped.endswith(";"):
            return stripped[:-1] + " NOT VALID;\n"
    return line


phase = "pre"
for line in sys.stdin:
    if phase == "pre" and line.startswith("-- Data for Name:"):
        sys.stdout.write(DISABLE)
        phase = "data"
    sys.stdout.write(patch_fk_constraint(line))

sys.stdout.write(ENABLE)
