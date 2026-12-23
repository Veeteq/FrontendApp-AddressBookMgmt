#!/bin/bash

set -euo pipefail

# Application configuration
APP_NAME=addressbook-frontend
IMAGE_NAME=addressbook-frontend
IMAGE_TAG=latest

# Docker networking
NETWORK_NAME=backend-network

# HTTP configuration
HOST_NAME=localhost
HOST_PORT=4203
CONTAINER_PORT=80

fail() {
    echo "ERROR: $1" >&2
    exit 1
}

require_command() {
    command -v "$1" >/dev/null 2>&1 || fail "Required command '$1' was not found."
}

echo "Checking prerequisites..."

require_command docker
require_command curl

docker info >/dev/null 2>&1 || fail "Docker daemon is not running or is not accessible."

echo
echo "Deployment configuration:"
echo " Application : ${APP_NAME}"
echo " Image       : ${IMAGE_NAME}:${IMAGE_TAG}"
echo " Network     : ${NETWORK_NAME}"
echo " Host port   : ${HOST_PORT}"
echo " Container   : ${CONTAINER_PORT}"
echo

# Ensure Docker network exists
echo "Configuring Docker network..."

if ! docker network inspect "${NETWORK_NAME}" >/dev/null 2>&1; then
    echo "Creating Docker network '${NETWORK_NAME}'..."
    docker network create "${NETWORK_NAME}"
else
    echo "Docker network '${NETWORK_NAME}' already exists."
fi

# Build Docker image
echo "Building Docker image..."

docker build \
    --progress=plain \
    -t "${IMAGE_NAME}:${IMAGE_TAG}" \
    -f Dockerfile .

# Remove previous container
echo "Removing previous container..."

docker rm -f "${APP_NAME}" 2>/dev/null || true

# Start container
echo "Starting container..."

docker run -d \
    --name "${APP_NAME}" \
    --network "${NETWORK_NAME}" \
    -p "${HOST_PORT}:${CONTAINER_PORT}" \
    "${IMAGE_NAME}:${IMAGE_TAG}"

# Wait for frontend
echo "Waiting for frontend..."

URL="http://${HOST_NAME}:${HOST_PORT}/"
MAX_ATTEMPTS=30
SLEEP_SECONDS=2

for ((i=1; i<=MAX_ATTEMPTS; i++)); do
    echo "Health check attempt ${i}/${MAX_ATTEMPTS}"

    if curl --silent --fail "${URL}" >/dev/null 2>&1; then
        echo
        echo "${APP_NAME} is ready."
        echo "Application: ${URL}"
        echo
        exit 0
    fi

    sleep "${SLEEP_SECONDS}"
done

# Diagnostics on failure
echo
echo "ERROR: ${APP_NAME} did not become ready."
echo
echo "Container status:"
docker ps -a --filter "name=${APP_NAME}"

echo
echo "Last container logs:"
docker logs --tail 100 "${APP_NAME}"

exit 1