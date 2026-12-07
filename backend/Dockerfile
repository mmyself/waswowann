FROM docker.io/library/python:3.12-slim

WORKDIR /app

COPY metacore /app/metacore
COPY backend /app/backend

RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir /app/metacore /app/backend

WORKDIR /app/backend

ENV HOST=0.0.0.0 \
    PORT=8000 \
    PYTHONUNBUFFERED=1

EXPOSE 8000

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
