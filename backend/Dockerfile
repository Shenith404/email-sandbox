FROM golang:1.25-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/api ./cmd/api
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/smtp ./cmd/smtp

FROM alpine:3.20 AS api
RUN apk add --no-cache ca-certificates \
    && addgroup -S app \
    && adduser -S app -G app
WORKDIR /app
COPY --from=build /out/api /app/api
USER app
EXPOSE 8080
ENTRYPOINT ["/app/api"]

FROM alpine:3.20 AS smtp
RUN apk add --no-cache ca-certificates \
    && addgroup -S app \
    && adduser -S app -G app
WORKDIR /app
COPY --from=build /out/smtp /app/smtp
USER app
EXPOSE 2525
ENTRYPOINT ["/app/smtp"]
