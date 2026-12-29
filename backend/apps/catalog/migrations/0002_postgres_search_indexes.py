"""Enable pg_trgm extension and GIN trigram/FTS indexes on PostgreSQL only."""

from django.db import migrations


def create_postgres_search_indexes(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm;")
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_session_title_trgm
            ON catalog_session USING gin (title gin_trgm_ops);
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_session_desc_trgm
            ON catalog_session USING gin (description gin_trgm_ops);
            """
        )
        cursor.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_session_fts
            ON catalog_session USING gin (
                (
                    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
                    setweight(to_tsvector('english', coalesce(description, '')), 'B')
                )
            );
            """
        )


def drop_postgres_search_indexes(apps, schema_editor):
    if schema_editor.connection.vendor != "postgresql":
        return
    with schema_editor.connection.cursor() as cursor:
        cursor.execute("DROP INDEX IF EXISTS idx_session_fts;")
        cursor.execute("DROP INDEX IF EXISTS idx_session_desc_trgm;")
        cursor.execute("DROP INDEX IF EXISTS idx_session_title_trgm;")


class Migration(migrations.Migration):
    dependencies = [
        ("catalog", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(create_postgres_search_indexes, drop_postgres_search_indexes),
    ]
