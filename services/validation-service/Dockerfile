FROM rust:1.101.0 AS build
WORKDIR /build
COPY Cargo.toml rust-toolchain.toml ./
COPY services/rust/crates/contracts ./services/rust/crates/contracts
COPY services/validation-service ./services/validation-service
RUN cargo build --release -p validation-service --locked=false

FROM debian:bookworm-slim
RUN useradd -r -u 10004 sentinelx
USER 10004
COPY --from=build /build/target/release/validation-service /app/validation-service
EXPOSE 8084
ENTRYPOINT ["/app/validation-service"]
