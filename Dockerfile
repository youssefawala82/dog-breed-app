FROM python:3.13-slim
RUN useradd -m -u 1000 app
WORKDIR /app
ENV PYTHONUNBUFFERED=1 MALLOC_ARENA_MAX=2 ALLOW_FEEDBACK=0 PORT=7860

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY main.py predictor.py ./
COPY data data
COPY static static
COPY model model

USER app
EXPOSE 7860
CMD ["sh", "-c", "exec python -m uvicorn main:app --host 0.0.0.0 --port $PORT --proxy-headers"]
