package com.sentinelx.workspace.security;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoders;
import org.springframework.security.oauth2.jwt.JwtIssuerValidator;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableWebSecurity
public class WorkspaceSecurityConfig {
    @Bean
    @ConditionalOnProperty(name = "sentinelx.oidc.issuer-uri")
    SecurityFilterChain oidcSecurityFilterChain(HttpSecurity http, Environment environment) throws Exception {
        String issuerUri = environment.getRequiredProperty("sentinelx.oidc.issuer-uri");
        String audience = environment.getProperty("sentinelx.oidc.audience");

        NimbusJwtDecoder jwtDecoder = JwtDecoders.fromIssuerLocation(issuerUri);
        OAuth2TokenValidator<Jwt> validator = JwtValidators.createDefault();
        if (audience != null && !audience.isBlank()) {
            validator = new DelegatingOAuth2TokenValidator<>(
                    validator,
                    new JwtIssuerValidator(issuerUri),
                    new JwtTimestampValidator(),
                    new JwtAudienceValidator(audience));
        }
        jwtDecoder.setJwtValidator(validator);

        http.authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/health/**", "/actuator/health").permitAll()
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().denyAll())
                .oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> jwt.decoder(jwtDecoder)))
                .csrf(csrf -> csrf.disable());
        return http.build();
    }

    @Bean
    @ConditionalOnProperty(name = "sentinelx.local-demo", havingValue = "true")
    SecurityFilterChain localDemoSecurityFilterChain(HttpSecurity http, Environment environment) throws Exception {
        if (environment.getProperty("sentinelx.oidc.issuer-uri") != null) {
            throw new IllegalStateException(
                    "Local demo mode and OIDC configuration cannot be enabled together");
        }
        http.authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/health/**", "/actuator/health").permitAll()
                        .requestMatchers("/api/**").permitAll()
                        .anyRequest().denyAll())
                .csrf(csrf -> csrf.disable());
        return http.build();
    }

    @Bean
    @ConditionalOnProperty(name = "sentinelx.oidc.issuer-uri", matchIfMissing = true)
    @ConditionalOnProperty(name = "sentinelx.local-demo", havingValue = "false", matchIfMissing = true)
    SecurityFilterChain denyAllApiWithoutOidc(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(authorize -> authorize
                        .requestMatchers("/health/**", "/actuator/health").permitAll()
                        .anyRequest().denyAll())
                .csrf(csrf -> csrf.disable());
        return http.build();
    }
}
