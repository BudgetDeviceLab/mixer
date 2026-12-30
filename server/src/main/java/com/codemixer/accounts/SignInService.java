package com.codemixer.accounts;

import com.codemixer.db_model.Account;
import com.codemixer.db_model.AccountRepository;
import com.codemixer.db_model.SignInCode;
import com.codemixer.db_model.SignInCodeRepository;
import com.codemixer.email.EmailSender;
import com.codemixer.rest_api.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Pattern;

// Signs people in with a 6-digit code sent to their email.  There are no passwords.

@Service
public class SignInService
{
    public static final int                     MAX_ATTEMPTS = 5;
    public static final int                     MAX_CODES_PER_EMAIL = 5;

    private static final int                    MAX_CODES_PER_CLIENT = 20;
    private static final Duration               LIMIT_PERIOD = Duration.ofHours(1);
    private static final Duration               CODE_LIFETIME = Duration.ofMinutes(10);

    // Only catches slips.  Receiving the code is the real test.
    private static final Pattern                EMAIL = Pattern.compile("[^\\s@\\p{Cntrl}]+@[^\\s@\\p{Cntrl}]+\\.[^\\s@\\p{Cntrl}]+");
    private static final int                    MAX_EMAIL_LENGTH = 254;

    private final AccountRepository m_accounts;
    private final SignInCodeRepository m_codes;
    private final EmailSender m_emailSender;

    public SignInService(AccountRepository accounts, SignInCodeRepository codes, EmailSender emailSender)
    {
        m_accounts = accounts;
        m_codes = codes;
        m_emailSender = emailSender;
    }

    // The answer is the same whether or not there is an account, so nobody can find out who has one.

    @Transactional
    public void sendCode(String originalEmail, String clientIp)
    {
        String email = normalizeEmail(originalEmail);

        if (email.length() > MAX_EMAIL_LENGTH || !EMAIL.matcher(email).matches())
        {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please enter your email address.");
        }

        Instant now = Instant.now();
        Instant since = now.minus(LIMIT_PERIOD);

        if (m_codes.countByEmailAndCreatedAtAfter(email, since) >= MAX_CODES_PER_EMAIL
                || m_codes.countByClientIpAndCreatedAtAfter(clientIp, since) >= MAX_CODES_PER_CLIENT)
        {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "That's a lot of codes. Please try again in an hour.");
        }

        String code = Secrets.randomSignInCode();

        m_codes.save(new SignInCode(email, hashCode(email, code), clientIp, now, now.plus(CODE_LIFETIME)));
        m_emailSender.sendSignInCode(email, code);
    }

    // Only the newest code works.  Returns nothing if it is wrong, used up or too old.

    @Transactional
    public Optional<Account> checkCode(String originalEmail, String code)
    {
        String email = normalizeEmail(originalEmail);
        Instant now = Instant.now();
        SignInCode latest = m_codes.findFirstByEmailOrderByIdDesc(email).orElse(null);

        if (latest == null || latest.getUsedAt() != null || latest.getExpiresAt().isBefore(now)
                || latest.getAttemptCount() >= MAX_ATTEMPTS)
        {
            return Optional.empty();
        }

        latest.setAttemptCount(latest.getAttemptCount() + 1);

        // People type or paste codes with spaces in them.
        String cleanCode = code == null ? "" : code.replaceAll("\\s", "");

        if (!latest.getCodeHash().equals(hashCode(email, cleanCode)))
        {
            return Optional.empty();
        }

        latest.setUsedAt(now);

        // A database that ignores accents could find someone else's account, so make sure.
        Account account = m_accounts.findByEmail(email)
                .filter(found -> found.getEmail().equals(email))
                .orElseGet(() -> m_accounts.save(new Account(email, newAddress(), now)));

        account.setLastSignInAt(now);

        return Optional.of(account);
    }

    private static String normalizeEmail(String email)
    {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }

    private static String hashCode(String email, String code)
    {
        return Secrets.hash(email + ":" + code);
    }

    private static String newAddress()
    {
        return Secrets.randomLetters(5) + "-" + Secrets.randomLetters(5);
    }
}
