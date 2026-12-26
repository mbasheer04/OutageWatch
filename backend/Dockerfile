# The API server as a container. docker-compose.app.yml adds code reloading for development.
FROM python:3.15-slim

ENV PYTHONUNBUFFERED=1
WORKDIR /srv

# Install packages before copying the code, so changing code doesn't reinstall
# them. The empty app/ is only there because pip needs a package to install.
COPY pyproject.toml ./
RUN mkdir app && touch app/__init__.py && pip install --no-cache-dir -e .

COPY alembic.ini ./
COPY alembic ./alembic
COPY app ./app

# Don't run as root.
RUN useradd --create-home outagewatch
USER outagewatch

EXPOSE 8000
# Keep idle connections open for longer than the load balancer does (30 s).
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--timeout-keep-alive", "65"]
