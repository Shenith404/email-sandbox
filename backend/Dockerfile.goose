FROM golang:1.25-alpine
RUN apk add --no-cache ca-certificates \
    && go install github.com/pressly/goose/v3/cmd/goose@latest
WORKDIR /migrations
ENTRYPOINT ["/go/bin/goose"]
