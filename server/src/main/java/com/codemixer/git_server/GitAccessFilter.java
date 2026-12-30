package com.codemixer.git_server;

import com.codemixer.accounts.ComputerService;
import com.codemixer.db_model.Account;
import com.codemixer.games.GameCatalog;
import com.codemixer.games.GameInfo;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Decides who may do what before git hears about it.  Addresses look like
 *
 *      /git/bcdfg-hjkmn/snowball.git
 *
 * and git signs in with a computer's token as the password.
 */

public class GitAccessFilter extends OncePerRequestFilter
{
    static final String                         ACCOUNT_ATTRIBUTE = GitAccessFilter.class.getName() + ".account";
    static final String                         NAME_ATTRIBUTE = GitAccessFilter.class.getName() + ".name";
    static final String                         IS_PUSH_ATTRIBUTE = GitAccessFilter.class.getName() + ".isPush";

    // The only requests that git makes.
    private static final Pattern                PATH = Pattern.compile(
            "/git/([a-z]+-[a-z]+)/([a-z0-9-]+)\\.git/(info/refs|git-upload-pack|git-receive-pack)");

    private static final String                 PUSH_SERVICE = "git-receive-pack";

    private final ComputerService m_computerService;
    private final GameCatalog m_gameCatalog;
    private final RepositoryStore m_repositoryStore;

    public GitAccessFilter(ComputerService computerService, GameCatalog gameCatalog, RepositoryStore repositoryStore)
    {
        m_computerService = computerService;
        m_gameCatalog = gameCatalog;
        m_repositoryStore = repositoryStore;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException
    {
        Matcher path = PATH.matcher(request.getRequestURI());

        if (!path.matches())
        {
            refuse(response, HttpServletResponse.SC_NOT_FOUND, "There is no repository here.");
            return;
        }

        Account account = findToken(request).flatMap(m_computerService::findAccountByToken).orElse(null);

        if (account == null)
        {
            // Git only offers its token after being asked for one.
            response.setHeader("WWW-Authenticate", "Basic realm=\"Code Mixer\"");
            refuse(response, HttpServletResponse.SC_UNAUTHORIZED,
                    "This computer isn't signed in. Get new setup text from your Code Mixer account page.");
            return;
        }

        String name = path.group(2);
        boolean isShared = name.equals(RepositoryStore.SHARED_NAME);
        Optional<GameInfo> game = m_gameCatalog.findGame(name);

        if (!path.group(1).equals(account.getAddress()) || (!isShared && game.isEmpty()))
        {
            refuse(response, HttpServletResponse.SC_NOT_FOUND, "There is no repository here.");
            return;
        }

        if (!isShared && !game.get().isFree() && !account.getIsPaid())
        {
            refuse(response, HttpServletResponse.SC_FORBIDDEN, game.get().title() + " needs a paid account.");
            return;
        }

        boolean isRefs = path.group(3).equals("info/refs");
        boolean isPush = PUSH_SERVICE.equals(isRefs ? request.getParameter("service") : path.group(3));

        if (isPush && isShared)
        {
            refuse(response, HttpServletResponse.SC_FORBIDDEN,
                    "The shared Code Mixer folder is read-only. Make your changes inside a game instead.");
            return;
        }

        if (isPush && !account.getIsPaid())
        {
            refuse(response, HttpServletResponse.SC_FORBIDDEN,
                    "Saving online needs a paid account. Your changes are safe on this computer, and will all be saved if you upgrade.");
            return;
        }

        // Every fetch begins by asking for the refs, so this is the moment to have the latest.
        if (isRefs && !isPush && !isShared)
        {
            m_repositoryStore.updateOriginal(account, name);
        }

        request.setAttribute(ACCOUNT_ATTRIBUTE, account);
        request.setAttribute(NAME_ATTRIBUTE, name);
        request.setAttribute(IS_PUSH_ATTRIBUTE, isPush);

        chain.doFilter(request, response);
    }

    private static Optional<String> findToken(HttpServletRequest request)
    {
        String header = request.getHeader("Authorization");

        if (header == null || !header.regionMatches(true, 0, "Basic ", 0, 6))
        {
            return Optional.empty();
        }

        try
        {
            String nameAndToken = new String(Base64.getDecoder().decode(header.substring(6).trim()), StandardCharsets.UTF_8);

            // The user name can be anything.
            return Optional.of(nameAndToken.substring(nameAndToken.indexOf(':') + 1));
        }
        catch (IllegalArgumentException ex)
        {
            return Optional.empty();
        }
    }

    // Git shows plain text to the person, or to their agent.

    private static void refuse(HttpServletResponse response, int status, String message) throws IOException
    {
        response.setStatus(status);
        response.setContentType("text/plain;charset=utf-8");
        response.getWriter().println(message);
    }
}
