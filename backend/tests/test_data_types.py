import pytest

from app.data_types import for_reference, to_postgres


@pytest.mark.parametrize(
    ("typed", "expected"),
    [
        ("int", "INT"),
        ("INT(11)", "INT"),
        ("varchar ( 100 )", "VARCHAR(100)"),
        ("Decimal(10,2)", "DECIMAL(10, 2)"),
        ("numeric(10,0)", "NUMERIC(10, 0)"),
        ("datetime", "TIMESTAMP"),
        ("timestamp(3) with time zone", "TIMESTAMP(3) WITH TIME ZONE"),
        ("double  precision", "DOUBLE PRECISION"),
        ("date with time zone", None),
        ("numeric(2000)", None),
        ("int; drop table a", None),
        ("", None),
    ],
)
def test_to_postgres(typed, expected):
    assert to_postgres(typed) == expected


def test_only_the_original_column_counts_up():
    assert for_reference("BIGSERIAL") == "BIGINT"
    assert for_reference("VARCHAR(5)") == "VARCHAR(5)"
