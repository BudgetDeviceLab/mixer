package com.codemixer.git_server;

import com.codemixer.accounts.ComputerService;
import com.codemixer.db_model.Account;
import com.codemixer.games.GameCatalog;
import jakarta.servlet.http.HttpServletRequest;
import org.eclipse.jgit.errors.RepositoryNotFoundException;
import org.eclipse.jgit.http.server.GitServlet;
import org.eclipse.jgit.http.server.resolver.AsIsFileService;
import org.eclipse.jgit.lib.Repository;
import org.eclipse.jgit.transport.ReceivePack;
import org.eclipse.jgit.transport.ServiceMayNotContinueException;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.boot.web.servlet.ServletRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.io.IOException;

// Serves git over HTTP.  GitAccessFilter has already approved every request that gets here.

@Configuration
public class GitServerConfig
{
    private static final String                 GIT_URLS = "/git/*";

    private static final long                   MAX_FILE_BYTES = 10_000_000L;
    private static final long                   MAX_PUSH_BYTES = 200_000_000L;

    @Bean
    public FilterRegistrationBean<GitAccessFilter> gitAccessFilter(ComputerService computerService,
            GameCatalog gameCatalog, RepositoryStore repositoryStore)
    {
        FilterRegistrationBean<GitAccessFilter> registration = new FilterRegistrationBean<>(
                new GitAccessFilter(computerService, gameCatalog, repositoryStore));

        registration.addUrlPatterns(GIT_URLS);

        return registration;
    }

    @Bean
    public ServletRegistrationBean<GitServlet> gitServlet(RepositoryStore repositoryStore)
    {
        GitServlet servlet = new GitServlet();

        servlet.setRepositoryResolver((request, path) -> openRepository(repositoryStore, request));
        servlet.setReceivePackFactory((request, repository) -> createReceivePack(repository));
        servlet.setAsIsFileService(AsIsFileService.DISABLED);

        return new ServletRegistrationBean<>(servlet, GIT_URLS);
    }

    private static Repository openRepository(RepositoryStore repositoryStore, HttpServletRequest request)
            throws RepositoryNotFoundException, ServiceMayNotContinueException
    {
        Account account = (Account) request.getAttribute(GitAccessFilter.ACCOUNT_ATTRIBUTE);
        String name = (String) request.getAttribute(GitAccessFilter.NAME_ATTRIBUTE);

        if (account == null)
        {
            throw new RepositoryNotFoundException("unknown");
        }

        try
        {
            return Boolean.TRUE.equals(request.getAttribute(GitAccessFilter.IS_PUSH_ATTRIBUTE))
                    ? repositoryStore.openForPushing(account, name)
                    : repositoryStore.openForReading(account, name);
        }
        catch (RepositoryNotFoundException ex)
        {
            throw ex;
        }
        catch (IOException ex)
        {
            throw new ServiceMayNotContinueException("Couldn't open the repository", ex);
        }
    }

    private static ReceivePack createReceivePack(Repository repository)
    {
        ReceivePack receivePack = new ReceivePack(repository);

        // Saved versions are never rewritten, so people can always go back.
        receivePack.setAllowNonFastForwards(false);
        receivePack.setAllowDeletes(true);
        receivePack.setMaxObjectSizeLimit(MAX_FILE_BYTES);
        receivePack.setMaxPackSizeLimit(MAX_PUSH_BYTES);
        receivePack.setPreReceiveHook(new PushRules());

        return receivePack;
    }
}
