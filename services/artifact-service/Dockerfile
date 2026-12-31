FROM rust:1.101.0 AS build
WORKDIR /build
COPY Cargo.toml rust-toolchain.toml ./
COPY services/rust/crates/contracts ./services/rust/crates/contracts
COPY services/artifact-service ./services/artifact-service
RUN cargo build --release -p artifact-service --locked=false

FROM debian:bookworm-slim
RUN useradd -r -u 10003 sentinelx
USER 10003
COPY --from=build /build/target/release/artifact-service /app/artifact-service
EXPOSE 8083
ENTRYPOINT ["/app/artifact-service"]
