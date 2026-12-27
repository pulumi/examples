FROM python:3.14-slim@sha256:6d1ef73b35eb9aa9e2e268517bc82e2e8ec7a74dbac397b46c70b020331084d0
RUN pip install flask gunicorn redis
COPY /app /app
WORKDIR /app
EXPOSE 80
# With --preload, the container stops if the app cannot connect to Redis. ECS then starts a new one
CMD [ "gunicorn", "--bind", "0.0.0.0:80", "--threads", "8", "--preload", "main:app" ]
