package com.codemixer.git_server;

import com.codemixer.CodeMixerSettings;
import com.codemixer.db_model.Account;
import org.eclipse.jgit.api.Git;
import org.eclipse.jgit.api.errors.GitAPIException;
import org.eclipse.jgit.lib.ObjectId;
import org.eclipse.jgit.lib.Repository;
import org.eclipse.jgit.storage.file.FileRepositoryBuilder;
import org.eclipse.jgit.transport.RefSpec;
import org.eclipse.jgit.transport.TagOpt;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Where the git repositories are kept:
 *
 *      originals/[name].git                our published copy, shared by everyone
 *      customers/[address]/[name].git      a customer's own copy
 *
 * A customer's own copy is made when they first push.  Until then the same address serves the
 * original.  Their work is on main, and our updates arrive on a branch called original.
 */

@Component
public class RepositoryStore
{
    // The folder everything else goes in, with the networking shared by all of the games.
    public static final String                  SHARED_NAME = "codemixer";

    public static final String                  MAIN_REF = "refs/heads/main";
    public static final String                  ORIGINAL_REF = "refs/heads/original";

    private final Path m_originals;
    private final Path m_customers;

    public RepositoryStore(CodeMixerSettings settings)
    {
        Path root = settings.repositories().toAbsolutePath().normalize();

        m_originals = root.resolve("originals");
        m_customers = root.resolve("customers");
    }

    // The caller closes the repository.  Fails if we haven't published this name.

    public Repository openForReading(Account account, String name) throws IOException
    {
        Path ownPath = getOwnPath(account, name);

        if (Files.exists(ownPath))
        {
            Repository own = open(ownPath);

            // Without a main branch, their first push never finished.
            if (own.resolve(MAIN_REF) != null)
            {
                return own;
            }

            own.close();
        }

        return open(getOriginalPath(name));
    }

    public Repository openForPushing(Account account, String name) throws IOException
    {
        Path ownPath = getOwnPath(account, name);

        synchronized (this)
        {
            if (!Files.exists(ownPath))
            {
                createOwn(ownPath, getOriginalPath(name));
            }
        }

        return open(ownPath);
    }

    // Brings our latest version to a customer's original branch.  Their own work isn't touched.

    public void updateOriginal(Account account, String name) throws IOException
    {
        Path ownPath = getOwnPath(account, name);

        synchronized (this)
        {
            if (Files.exists(ownPath))
            {
                fetchOriginal(ownPath, getOriginalPath(name));
            }
        }
    }

    public boolean isSavedOnline(Account account, String name) throws IOException
    {
        Path ownPath = getOwnPath(account, name);

        if (!Files.exists(ownPath))
        {
            return false;
        }

        try (Repository own = open(ownPath))
        {
            return own.resolve(MAIN_REF) != null;
        }
    }

    private void createOwn(Path ownPath, Path originalPath) throws IOException
    {
        try
        {
            Git.init().setBare(true).setInitialBranch("main").setDirectory(ownPath.toFile()).call().close();
        }
        catch (GitAPIException ex)
        {
            throw new IOException("Couldn't create " + ownPath, ex);
        }

        fetchOriginal(ownPath, originalPath);
    }

    private void fetchOriginal(Path ownPath, Path originalPath) throws IOException
    {
        try (Repository own = open(ownPath); Repository original = open(originalPath))
        {
            ObjectId latest = original.resolve(MAIN_REF);

            if (latest != null && !latest.equals(own.resolve(ORIGINAL_REF)))
            {
                new Git(own).fetch()
                        .setRemote(originalPath.toUri().toString())
                        .setRefSpecs(new RefSpec("+" + MAIN_REF + ":" + ORIGINAL_REF))
                        .setTagOpt(TagOpt.NO_TAGS)
                        .call();
            }
        }
        catch (GitAPIException ex)
        {
            throw new IOException("Couldn't update " + ownPath, ex);
        }
    }

    private static Repository open(Path path) throws IOException
    {
        return new FileRepositoryBuilder().setGitDir(path.toFile()).setMustExist(true).build();
    }

    private Path getOriginalPath(String name)
    {
        return m_originals.resolve(name + ".git");
    }

    private Path getOwnPath(Account account, String name)
    {
        return m_customers.resolve(account.getAddress()).resolve(name + ".git");
    }
}
