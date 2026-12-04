FROM python:3.13-slim@sha256:168d3a5d10f2152f8e8d77b6843ac82c22a846cfefeef7afdf9aa630404e82a7

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    NEUROLEX_BIND_HOST=0.0.0.0 \
    NEUROLEX_BIND_PORT=8765 \
    NEUROLEX_DATABASE_PATH=/data/neurolex.sqlite3 \
    NEUROLEX_ARTIFACT_DIR=/models \
    NEUROLEX_FRONTEND_DIR=/app/COMPETITION_CHAT_LOCAL

WORKDIR /app

COPY VN-traffic-law/requirements-release.lock /tmp/requirements-release.lock
COPY VN-traffic-law/requirements-runtime-linux.lock /tmp/requirements-runtime-linux.lock
RUN python -m pip install --no-cache-dir --require-hashes -r /tmp/requirements-release.lock \
    && python -m pip install --no-cache-dir --require-hashes \
        --index-url https://pypi.org/simple \
        --extra-index-url https://download.pytorch.org/whl/cpu \
        -r /tmp/requirements-runtime-linux.lock

COPY VN-traffic-law/src/neurolex_app/ ./src/neurolex_app/
COPY VN-traffic-law/src/neurolex_runtime/ ./src/neurolex_runtime/
COPY VN-traffic-law/src/m9_retrieval/__init__.py VN-traffic-law/src/m9_retrieval/bundle_contract.py VN-traffic-law/src/m9_retrieval/index_loader.py VN-traffic-law/src/m9_retrieval/retrieval.py ./src/m9_retrieval/
COPY VN-traffic-law/src/m7_the_rag/__init__.py VN-traffic-law/src/m7_the_rag/corpus.py VN-traffic-law/src/m7_the_rag/sparse_bm25.py ./src/m7_the_rag/
COPY COMPETITION_CHAT_LOCAL/index.html COMPETITION_CHAT_LOCAL/app.js COMPETITION_CHAT_LOCAL/app.css ./COMPETITION_CHAT_LOCAL/

RUN groupadd --system --gid 10001 neurolex \
    && useradd --system --uid 10001 --gid 10001 --no-create-home --shell /usr/sbin/nologin neurolex \
    && mkdir -p /data /models \
    && chown 10001:10001 /data

USER 10001:10001

EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=3s --start-period=15s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8765/health/live', timeout=2)"]

CMD ["python", "-m", "src.neurolex_app.server"]
