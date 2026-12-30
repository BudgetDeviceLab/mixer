package com.codemixer.rest_api;

import com.codemixer.CodeMixerSettings;
import com.codemixer.accounts.ComputerService;
import com.codemixer.accounts.SessionService;
import com.codemixer.db_model.Account;
import com.codemixer.db_model.AccountRepository;
import com.codemixer.games.GameCatalog;
import com.codemixer.games.GameInfo;
import com.codemixer.git_server.RepositoryStore;
import com.codemixer.git_server.SetupText;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

// Everything on the account page.  Each request needs a signed-in browser.

@RestController
@RequestMapping("/web/account")
public class AccountAPI
{
    public record SetupRequestDTO(String name)
    {
    }

    public record RemoveComputerRequestDTO(long id)
    {
    }

    public record TestUpgradeRequestDTO(boolean isPaid)
    {
    }

    private final SessionService m_sessionService;
    private final ComputerService m_computerService;
    private final AccountRepository m_accounts;
    private final GameCatalog m_gameCatalog;
    private final RepositoryStore m_repositoryStore;
    private final SetupText m_setupText;
    private final boolean m_isTestUpgradeAllowed;

    public AccountAPI(SessionService sessionService, ComputerService computerService, AccountRepository accounts,
            GameCatalog gameCatalog, RepositoryStore repositoryStore, SetupText setupText, CodeMixerSettings settings)
    {
        m_sessionService = sessionService;
        m_computerService = computerService;
        m_accounts = accounts;
        m_gameCatalog = gameCatalog;
        m_repositoryStore = repositoryStore;
        m_setupText = setupText;
        m_isTestUpgradeAllowed = settings.allowTestUpgrade();
    }

    @GetMapping
    public ResponseEntity<ResponseBaseDTO> accountRequest(HttpServletRequest request) throws IOException
    {
        Account account = requireAccount(request);
        List<AccountResponseDTO.GameDTO> games = new ArrayList<>();

        for (GameInfo game : m_gameCatalog.getGames())
        {
            games.add(new AccountResponseDTO.GameDTO(game.category(), game.name(), game.title(), game.description(),
                    isAvailable(account, game), m_repositoryStore.isSavedOnline(account, game.name())));
        }

        List<AccountResponseDTO.ComputerDTO> computers = m_computerService.getComputers(account).stream()
                .map(computer -> new AccountResponseDTO.ComputerDTO(computer.getId(), computer.getName(),
                        computer.getCreatedAt(), computer.getLastUsedAt()))
                .toList();

        return new AccountResponseDTO(account.getEmail(), account.getAddress(), account.getIsPaid(),
                m_isTestUpgradeAllowed, games, computers).buildResponseOK();
    }

    // Makes the text to paste into Claude Code or Codex.  Each one contains a new code.

    @PostMapping(path = "/setup_text", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ResponseBaseDTO> setupTextRequest(@RequestBody SetupRequestDTO setupRequest, HttpServletRequest request)
    {
        Account account = requireAccount(request);

        GameInfo game = m_gameCatalog.findGame(setupRequest.name())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "We don't have that game."));

        if (!isAvailable(account, game))
        {
            throw new ApiException(HttpStatus.FORBIDDEN, game.title() + " needs a paid account.");
        }

        String setupCode = m_computerService.createSetupCode(account);

        return new SetupTextResponseDTO(m_setupText.build(account, game, setupCode)).buildResponseOK();
    }

    @PostMapping(path = "/remove_computer", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ResponseBaseDTO> removeComputerRequest(@RequestBody RemoveComputerRequestDTO removeRequest, HttpServletRequest request)
    {
        if (!m_computerService.removeComputer(requireAccount(request), removeRequest.id()))
        {
            throw new ApiException(HttpStatus.NOT_FOUND, "That computer isn't on your account.");
        }

        return new ResponseBaseDTO().buildResponseOK();
    }

    // Placeholder for payment, to try both kinds of account.  Turned off unless a setting allows it.

    @PostMapping(path = "/test_upgrade", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ResponseBaseDTO> testUpgradeRequest(@RequestBody TestUpgradeRequestDTO upgradeRequest, HttpServletRequest request)
    {
        Account account = requireAccount(request);

        if (!m_isTestUpgradeAllowed)
        {
            throw new ApiException(HttpStatus.NOT_FOUND, "Upgrading isn't available yet.");
        }

        account.setIsPaid(upgradeRequest.isPaid());
        m_accounts.save(account);

        return new ResponseBaseDTO().buildResponseOK();
    }

    private static boolean isAvailable(Account account, GameInfo game)
    {
        return game.isFree() || account.getIsPaid();
    }

    private Account requireAccount(HttpServletRequest request)
    {
        return m_sessionService.findAccount(request)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Please sign in."));
    }
}
