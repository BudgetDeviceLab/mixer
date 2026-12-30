package com.codemixer.accounts;

import com.codemixer.CodeMixerSettings;
import com.codemixer.db_model.Account;
import com.codemixer.db_model.WebSession;
import com.codemixer.db_model.WebSessionRepository;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

// Keeps browsers signed in with a cookie that scripts can't read.

@Service
public class SessionService
{
    private static final Duration               SESSION_LIFETIME = Duration.ofDays(30);

    private final WebSessionRepository m_sessions;
    private final boolean m_isHttps;
    private final String m_cookieName;

    public SessionService(WebSessionRepository sessions, CodeMixerSettings settings)
    {
        m_sessions = sessions;
        m_isHttps = settings.isHttps();

        // With this prefix, browsers stop our other subdomains from setting the cookie.
        m_cookieName = m_isHttps ? "__Host-session" : "session";
    }

    @Transactional
    public ResponseCookie startSession(Account account)
    {
        String token = Secrets.randomLetters(40);
        Instant now = Instant.now();

        m_sessions.save(new WebSession(account, Secrets.hash(token), now, now.plus(SESSION_LIFETIME)));

        return buildCookie(token, SESSION_LIFETIME);
    }

    @Transactional(readOnly = true)
    public Optional<Account> findAccount(HttpServletRequest request)
    {
        return findToken(request)
                .flatMap(token -> m_sessions.findByTokenHashAndExpiresAtAfter(Secrets.hash(token), Instant.now()))
                .map(WebSession::getAccount);
    }

    // Returns a cookie that clears the old one.

    @Transactional
    public ResponseCookie endSession(HttpServletRequest request)
    {
        findToken(request).ifPresent(token -> m_sessions.deleteByTokenHash(Secrets.hash(token)));

        return buildCookie("", Duration.ZERO);
    }

    private Optional<String> findToken(HttpServletRequest request)
    {
        if (request.getCookies() != null)
        {
            for (Cookie cookie : request.getCookies())
            {
                if (cookie.getName().equals(m_cookieName))
                {
                    return Optional.of(cookie.getValue());
                }
            }
        }

        return Optional.empty();
    }

    private ResponseCookie buildCookie(String value, Duration lifetime)
    {
        return ResponseCookie.from(m_cookieName, value)
                .httpOnly(true)
                .secure(m_isHttps)
                .sameSite("Lax")
                .path("/")
                .maxAge(lifetime)
                .build();
    }
}
