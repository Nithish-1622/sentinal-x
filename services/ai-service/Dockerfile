FROM python:3.13.3-slim AS build
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN pip install --no-cache-dir uv==0.14.0 && uv sync --frozen --no-dev
COPY . .

FROM python:3.13.3-slim
RUN useradd -r -u 10005 sentinelx
USER 10005
WORKDIR /app
COPY --from=build /app/.venv /app/.venv
COPY src ./src
ENV PYTHONPATH=/app/src SENTINELX_AI_PROVIDER=fixture SENTINELX_EXTERNAL_EGRESS_ENABLED=false
EXPOSE 8085
ENTRYPOINT ["/app/.venv/bin/uvicorn","sentinelx_ai.main:app","--host","0.0.0.0","--port","8085"]
