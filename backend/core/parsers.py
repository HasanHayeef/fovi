import re
from datetime import date

from rest_framework.exceptions import ParseError, ValidationError
from rest_framework.parsers import JSONParser

# Control characters, plus the invisible marks that can make text read backwards
HIDDEN = re.compile('[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]')


class SafeJSONParser(JSONParser):
    def parse(self, stream, media_type=None, parser_context=None):
        try:
            data = super().parse(stream, media_type, parser_context)
        except RecursionError:
            raise ParseError('That could not be read.')
        if not isinstance(data, dict):
            raise ParseError('That could not be read.')
        return data


def clean_text(value):
    return HIDDEN.sub('', value.replace('\r\n', '\n'))


def to_date(value, field):
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        raise ValidationError({field: 'Use a date like 2026-12-25.'})


def to_id(value, field):
    if not (isinstance(value, str) and value.isascii() and value.isdigit() and len(value) < 16):
        raise ValidationError({field: 'That is not a valid number.'})
    return int(value)
