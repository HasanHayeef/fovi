"""Server settings for real use:  gunicorn fovi_backend.wsgi

Checking a password deliberately takes a lot of processor time, so the number of processes
decides how many people can sign in per second. Extra people wait in line instead of getting errors.
"""
import os

bind = os.environ.get('FOVI_BIND', '127.0.0.1:8000')
workers = int(os.environ.get('FOVI_WORKERS', os.cpu_count() or 2))
worker_class = 'gthread'
threads = 4
backlog = 2048
timeout = 60
keepalive = 5
max_requests = 5000
max_requests_jitter = 500
