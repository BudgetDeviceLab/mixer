package com.codemixer.accounts;

import com.codemixer.db_model.SetupCodeRepository;
import com.codemixer.db_model.SignInCodeRepository;
import com.codemixer.db_model.WebSessionRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

// Throws away codes and sessions a day after they stop working.

@Component
public class ExpiredCleanup
{
    private final SignInCodeRepository m_signInCodes;
    private final SetupCodeRepository m_setupCodes;
    private final WebSessionRepository m_sessions;

    public ExpiredCleanup(SignInCodeRepository signInCodes, SetupCodeRepository setupCodes, WebSessionRepository sessions)
    {
        m_signInCodes = signInCodes;
        m_setupCodes = setupCodes;
        m_sessions = sessions;
    }

    @Scheduled(initialDelayString = "PT1M", fixedDelayString = "PT6H")
    @Transactional
    public void deleteExpired()
    {
        Instant before = Instant.now().minus(Duration.ofDays(1));

        m_signInCodes.deleteExpired(before);
        m_setupCodes.deleteExpired(before);
        m_sessions.deleteExpired(before);
    }
}
