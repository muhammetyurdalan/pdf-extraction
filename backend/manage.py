#!/usr/bin/env python
"""Django's command-line utility for administrative tasks."""
import sys
from pdf_extraction import set_default_settings


def main():
    """Run administrative tasks."""
    set_default_settings()
    from django.core.management import execute_from_command_line
    execute_from_command_line(sys.argv)


if __name__ == '__main__':
    main()
