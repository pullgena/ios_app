FROM python:3.12-slim
WORKDIR /app
COPY server.py /app/server.py
COPY web /app/web
ENV WEB_ROOT=/app/web VILLAGE_DB=/data/village.sqlite3 PORT=8080
VOLUME /data
EXPOSE 8080
CMD ["python","server.py"]
