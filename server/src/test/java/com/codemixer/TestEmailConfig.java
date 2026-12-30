package com.codemixer;

import com.codemixer.email.EmailSender;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

// Remembers the codes instead of sending them.

@TestConfiguration
public class TestEmailConfig
{
    public static final Map<String, String>     LAST_CODES = new ConcurrentHashMap<>();

    @Bean
    @Primary
    public EmailSender testEmailSender()
    {
        return LAST_CODES::put;
    }
}
