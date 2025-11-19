package com.example.libraryapp.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.filter.ForwardedHeaderFilter;

/**
 * Registers ForwardedHeaderFilter so Spring can honor X-Forwarded-* headers
 * from proxies (useful in Codespaces / GitHub.dev port-forwarding).
 */
@Configuration
public class ForwardedHeaderConfig {

    @Bean
    public ForwardedHeaderFilter forwardedHeaderFilter() {
        return new ForwardedHeaderFilter();
    }
}
