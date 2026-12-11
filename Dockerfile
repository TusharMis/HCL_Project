# Stage 1: Build React + Vite frontend
FROM node:22-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# Empty base URL so production UI calls same-origin /api/* served by FastAPI
ENV VITE_API_BASE_URL=
RUN npm run build

# Stage 2: Python runtime + generated dataset + FastAPI serving API & SPA
FROM python:3.12-slim
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY src/ ./src/
COPY docs/ ./docs/
COPY backend/ ./backend/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

# Generate deterministic synthetic dataset, star schema, and rule evaluation CSVs
RUN python src/01_data_generator_and_cleaning.py --seed 42 && \
    python src/02_fraud_rules_and_evaluation.py

EXPOSE 8000

CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
