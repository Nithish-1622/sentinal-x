package com.sentinelx.workspace.security;

import java.util.List;

import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jwt.Jwt;

public record JwtAudienceValidator(String audience) implements OAuth2TokenValidator<Jwt> {
    @Override
    public OAuth2TokenValidatorResult validate(Jwt token) {
        Object audienceClaim = token.getClaim("aud");
        boolean matches = audienceClaim instanceof String
                ? audience.equals(audienceClaim)
                : audienceClaim instanceof List<?> values && values.contains(audience);
        if (matches) {
            return OAuth2TokenValidatorResult.success();
        }
        OAuth2Error error = new OAuth2Error(
                "invalid_audience",
                "The JWT audience does not match the configured Sentinel-X audience",
                null);
        return OAuth2TokenValidatorResult.failure(error);
    }
}
