FROM rust:1.101.0 AS build
WORKDIR /build
COPY Cargo.toml Cargo.lock rust-toolchain.toml ./
COPY services/rust/crates/contracts ./services/rust/crates/contracts
COPY services/artifact-service ./services/artifact-service
COPY services/validation-service ./services/validation-service
COPY simulator ./simulator
RUN cargo build --release -p validation-service --locked

FROM debian:bookworm-slim
RUN useradd -r -u 10004 sentinelx \
    && mkdir -p /var/lib/sentinelx/validation \
    && chown -R sentinelx:sentinelx /var/lib/sentinelx
USER 10004
COPY --from=build /build/target/release/validation-service /app/validation-service
EXPOSE 8084
ENTRYPOINT ["/app/validation-service"]
