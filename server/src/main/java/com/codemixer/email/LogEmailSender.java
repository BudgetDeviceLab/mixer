package com.codemixer.email;

import com.codemixer.CodeMixerSettings;
import com.codemixer.rest_api.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

// Stands in for an email service by printing codes to the server log.

@Component
public class LogEmailSender implements EmailSender
{
    private static final Logger                 LOG = LoggerFactory.getLogger(LogEmailSender.class);

    private final boolean m_isEnabled;

    public LogEmailSender(CodeMixerSettings settings)
    {
        m_isEnabled = settings.logSignInCodes();
    }

    @Override
    public void sendSignInCode(String email, String code)
    {
        if (!m_isEnabled)
        {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "Signing in isn't available yet.");
        }

        LOG.info("Sign-in code for {}: {}", email, code);
    }
}
