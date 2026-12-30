package com.codemixer.accounts;

import com.codemixer.db_model.Account;
import com.codemixer.db_model.Computer;
import com.codemixer.db_model.ComputerRepository;
import com.codemixer.db_model.SetupCode;
import com.codemixer.db_model.SetupCodeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

// Gives each computer its own token for git, so that one can be cut off without the others.

@Service
public class ComputerService
{
    public static final Duration                SETUP_CODE_LIFETIME = Duration.ofMinutes(30);

    private static final int                    MAX_NAME_LENGTH = 60;

    // How often it is worth writing down that a computer is still in use.
    private static final Duration               LAST_USED_ACCURACY = Duration.ofMinutes(5);

    private final SetupCodeRepository m_setupCodes;
    private final ComputerRepository m_computers;

    public ComputerService(SetupCodeRepository setupCodes, ComputerRepository computers)
    {
        m_setupCodes = setupCodes;
        m_computers = computers;
    }

    @Transactional
    public String createSetupCode(Account account)
    {
        String code = Secrets.randomLetters(24);
        Instant now = Instant.now();

        m_setupCodes.save(new SetupCode(account, Secrets.hash(code), now, now.plus(SETUP_CODE_LIFETIME)));

        return code;
    }

    // Swaps a setup code for a new token.  Returns nothing if the code is unknown, used or too old.

    @Transactional
    public Optional<String> redeemSetupCode(String code, String computerName)
    {
        String codeHash = Secrets.hash(code);
        Instant now = Instant.now();

        if (m_setupCodes.use(codeHash, now) == 0)
        {
            return Optional.empty();
        }

        Account account = m_setupCodes.findByCodeHash(codeHash).orElseThrow().getAccount();
        String token = Secrets.randomLetters(40);

        m_computers.save(new Computer(account, cleanName(computerName), Secrets.hash(token), now));

        return Optional.of(token);
    }

    @Transactional
    public Optional<Account> findAccountByToken(String token)
    {
        Computer computer = m_computers.findByTokenHash(Secrets.hash(token)).orElse(null);

        if (computer == null)
        {
            return Optional.empty();
        }

        Instant now = Instant.now();

        if (computer.getLastUsedAt() == null || computer.getLastUsedAt().isBefore(now.minus(LAST_USED_ACCURACY)))
        {
            computer.setLastUsedAt(now);
        }

        return Optional.of(computer.getAccount());
    }

    @Transactional(readOnly = true)
    public List<Computer> getComputers(Account account)
    {
        return m_computers.findByAccountIdOrderByIdDesc(account.getId());
    }

    @Transactional
    public boolean removeComputer(Account account, long computerID)
    {
        return m_computers.deleteOwned(computerID, account.getId()) > 0;
    }

    private static String cleanName(String name)
    {
        String cleaned = name == null ? "" : name.replaceAll("\\p{Cntrl}", "").trim();

        if (cleaned.isEmpty())
        {
            return "Unnamed computer";
        }

        return cleaned.substring(0, Math.min(cleaned.length(), MAX_NAME_LENGTH));
    }
}
