package com.codemixer.git_server;

import com.codemixer.CodeMixerSettings;
import com.codemixer.accounts.ComputerService;
import com.codemixer.accounts.SessionService;
import com.codemixer.db_model.Account;
import com.codemixer.db_model.AccountRepository;
import org.eclipse.jgit.api.Git;
import org.eclipse.jgit.api.MergeResult;
import org.eclipse.jgit.api.PushCommand;
import org.eclipse.jgit.api.errors.TransportException;
import org.eclipse.jgit.transport.RefSpec;
import org.eclipse.jgit.transport.RemoteRefUpdate;
import org.eclipse.jgit.transport.UsernamePasswordCredentialsProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.util.FileSystemUtils;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Base64;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

// Uses the real server over HTTP, with accounts that were set up the way a customer's would be.

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class GitServerTest
{
    private static final AtomicInteger          NEXT_ACCOUNT = new AtomicInteger();

    @LocalServerPort
    private int m_port;

    @Autowired
    private CodeMixerSettings m_settings;

    @Autowired
    private AccountRepository m_accounts;

    @Autowired
    private ComputerService m_computerService;

    @Autowired
    private SessionService m_sessionService;

    @TempDir
    private Path m_temp;

    private final HttpClient m_http = HttpClient.newHttpClient();

    private Account m_account;
    private String m_token;

    @BeforeEach
    void publishAndSignUp() throws Exception
    {
        deleteRepositories();
        publish("snowball", "rules.txt", "one\n");
        publish("codemixer", "README.md", "shared\n");

        m_account = newAccount(false);
        m_token = newToken(m_account);
    }

    @Test
    void freeAccountsCanDownloadButNotPush() throws Exception
    {
        try (Git game = download("snowball"))
        {
            assertEquals("one\n", read(game, "rules.txt"));

            commit(game, "rules.txt", "two\n");

            assertThrows(TransportException.class, () -> push(game, "main"));
            assertFalse(Files.exists(ownPath("snowball")));
        }

        assertMessage(403, "Saving online needs a paid account", "snowball", "git-receive-pack", m_token);
    }

    @Test
    void upgradingSavesEverythingDoneBefore() throws Exception
    {
        try (Git game = download("snowball"))
        {
            commit(game, "rules.txt", "two\n");
            commit(game, "rules.txt", "three\n");

            upgrade();

            assertEquals(RemoteRefUpdate.Status.OK, push(game, "main"));
        }

        try (Git again = download("snowball"))
        {
            assertEquals("three\n", read(again, "rules.txt"));
            assertNotNull(again.getRepository().resolve("origin/original"));
        }

        // Our own copy is as it was.
        try (Git original = Git.cloneRepository().setURI(originalPath("snowball").toUri().toString())
                .setDirectory(m_temp.resolve("original").toFile()).call())
        {
            assertEquals("one\n", read(original, "rules.txt"));
        }
    }

    @Test
    void ourUpdatesArriveOnTheirOwnBranch() throws Exception
    {
        upgrade();

        try (Git game = download("snowball"))
        {
            commit(game, "mine.txt", "mine\n");
            push(game, "main");

            publish("snowball", "rules.txt", "updated\n");
            game.fetch().setCredentialsProvider(credentials()).call();

            MergeResult result = game.merge().include(game.getRepository().resolve("origin/original")).call();

            assertTrue(result.getMergeStatus().isSuccessful());
            assertEquals("updated\n", read(game, "rules.txt"));
            assertEquals("mine\n", read(game, "mine.txt"));
        }
    }

    @Test
    void branchesCanBeAddedAndRemovedButMainCannot() throws Exception
    {
        upgrade();

        try (Git game = download("snowball"))
        {
            commit(game, "rules.txt", "two\n");
            push(game, "main");
            game.checkout().setCreateBranch(true).setName("idea/giant").call();
            commit(game, "rules.txt", "giant\n");

            assertEquals(RemoteRefUpdate.Status.OK, push(game, "idea/giant"));
            assertEquals(RemoteRefUpdate.Status.OK, push(game, ":refs/heads/idea/giant"));
            assertNotEquals(RemoteRefUpdate.Status.OK, push(game, ":refs/heads/main"));
            assertNotEquals(RemoteRefUpdate.Status.OK, push(game, "HEAD:refs/heads/original"));
        }
    }

    @Test
    void savedVersionsCannotBeRewritten() throws Exception
    {
        upgrade();

        try (Git game = download("snowball"))
        {
            commit(game, "rules.txt", "two\n");
            push(game, "main");
            Files.writeString(game.getRepository().getWorkTree().toPath().resolve("rules.txt"), "rewritten\n");
            game.commit().setAll(true).setAmend(true).setMessage("rewritten").setSign(false).call();

            assertNotEquals(RemoteRefUpdate.Status.OK, push(game, "+main"));
        }
    }

    @Test
    void settingsFilesAndHugeFilesAreRefused() throws Exception
    {
        upgrade();

        try (Git game = download("snowball"))
        {
            commit(game, ".env.example", "PORT=\n");
            assertEquals(RemoteRefUpdate.Status.OK, push(game, "main"));

            commit(game, ".env", "SECRET=1\n");
            assertNotEquals(RemoteRefUpdate.Status.OK, push(game, "main"));
        }

        try (Git game = Git.cloneRepository().setURI(url(m_account, "snowball")).setCredentialsProvider(credentials())
                .setDirectory(m_temp.resolve("huge").toFile()).call())
        {
            byte[] huge = new byte[10_000_001];
            new java.util.Random(1).nextBytes(huge);
            Files.write(game.getRepository().getWorkTree().toPath().resolve("huge.bin"), huge);
            game.add().addFilepattern(".").call();
            game.commit().setMessage("huge").setSign(false).call();

            assertThrows(Exception.class, () -> assertEquals(RemoteRefUpdate.Status.OK, pushOrThrow(game)));
        }
    }

    @Test
    void theSharedFolderIsReadOnlyForEveryone() throws Exception
    {
        upgrade();

        download("codemixer").close();
        assertMessage(403, "read-only", "codemixer", "git-receive-pack", m_token);
    }

    @Test
    void nobodyElseGetsIn() throws Exception
    {
        String stranger = newToken(newAccount(true));

        assertMessage(404, "no repository here", "snowball", "git-upload-pack", stranger);
        assertMessage(401, "isn't signed in", "snowball", "git-upload-pack", "wrong");
        assertMessage(401, "isn't signed in", "snowball", "git-upload-pack", null);
        assertMessage(404, "no repository here", "chess", "git-upload-pack", m_token);
    }

    @Test
    void removedComputersAreCutOff() throws Exception
    {
        long computerID = m_computerService.getComputers(m_account).getFirst().getId();

        assertFalse(m_computerService.removeComputer(newAccount(false), computerID));
        download("snowball").close();

        assertTrue(m_computerService.removeComputer(m_account, computerID));
        assertMessage(401, "isn't signed in", "snowball", "git-upload-pack", m_token);
    }

    @Test
    void setupTextSignsAComputerInOnce() throws Exception
    {
        String cookie = m_sessionService.startSession(m_account).toString().split(";")[0];
        String text = send(HttpRequest.newBuilder(uri("/web/account/setup_text")).header("Cookie", cookie)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"name\":\"snowball\"}"))).body();

        assertTrue(text.contains("/git/" + m_account.getAddress() + "/snowball.git"));
        assertFalse(text.contains("{{"), text);

        String code = text.replaceAll("(?s).*code=([a-z]+).*", "$1");
        HttpResponse<String> redeemed = redeem(code, "Kitchen laptop");

        assertEquals(200, redeemed.statusCode());
        assertTrue(redeemed.body().startsWith("protocol=http\nhost=localhost\nusername=codemixer\npassword="));
        assertEquals("Kitchen laptop", m_computerService.getComputers(m_account).getFirst().getName());

        m_token = redeemed.body().replaceAll("(?s).*password=([a-z]+)\n", "$1");
        download("snowball").close();

        assertEquals(403, redeem(code, "Someone else's").statusCode());
    }

    // Git makes some of its files read-only, and Windows won't delete those.
    private void deleteRepositories() throws Exception
    {
        Path root = m_settings.repositories();

        if (Files.exists(root))
        {
            try (Stream<Path> files = Files.walk(root))
            {
                files.forEach(file -> file.toFile().setWritable(true));
            }

            FileSystemUtils.deleteRecursively(root);
        }
    }

    private Account newAccount(boolean isPaid)
    {
        int number = NEXT_ACCOUNT.incrementAndGet();
        String letters = String.valueOf((char) ('a' + number)).repeat(5);
        Account account = new Account("git" + number + "@example.com", letters + "-" + letters, Instant.now());

        account.setIsPaid(isPaid);

        return m_accounts.save(account);
    }

    private String newToken(Account account)
    {
        return m_computerService.redeemSetupCode(m_computerService.createSetupCode(account), "Test").orElseThrow();
    }

    private void upgrade()
    {
        m_account.setIsPaid(true);
        m_account = m_accounts.save(m_account);
    }

    private void publish(String name, String file, String text) throws Exception
    {
        Path bare = originalPath(name);

        if (!Files.exists(bare))
        {
            Git.init().setBare(true).setInitialBranch("main").setDirectory(bare.toFile()).call().close();
        }

        try (Git work = Git.cloneRepository().setURI(bare.toUri().toString()).setBranch("main")
                .setDirectory(Files.createTempDirectory(m_temp, "publish").toFile()).call())
        {
            commit(work, file, text);
            work.push().setRefSpecs(new RefSpec("HEAD:refs/heads/main")).call();
        }
    }

    private Git download(String name) throws Exception
    {
        return Git.cloneRepository().setURI(url(m_account, name)).setCredentialsProvider(credentials())
                .setDirectory(Files.createTempDirectory(m_temp, name).toFile()).call();
    }

    private void commit(Git git, String file, String text) throws Exception
    {
        Files.writeString(git.getRepository().getWorkTree().toPath().resolve(file), text);
        git.add().addFilepattern(file).call();
        git.commit().setMessage("Change " + file).setAuthor("Test", "test@example.com").setSign(false).call();
    }

    private RemoteRefUpdate.Status push(Git git, String refSpec) throws Exception
    {
        PushCommand push = git.push().setCredentialsProvider(credentials()).setRefSpecs(new RefSpec(refSpec));

        return push.call().iterator().next().getRemoteUpdates().iterator().next().getStatus();
    }

    private RemoteRefUpdate.Status pushOrThrow(Git git) throws Exception
    {
        RemoteRefUpdate.Status status = push(git, "main");

        if (status != RemoteRefUpdate.Status.OK)
        {
            throw new IllegalStateException(status.toString());
        }

        return status;
    }

    private String read(Git git, String file) throws Exception
    {
        return Files.readString(git.getRepository().getWorkTree().toPath().resolve(file)).replace("\r\n", "\n");
    }

    private void assertMessage(int status, String message, String name, String service, String token) throws Exception
    {
        HttpRequest.Builder request = HttpRequest.newBuilder(
                URI.create(url(m_account, name) + "/info/refs?service=" + service)).GET();

        if (token != null)
        {
            request.header("Authorization", "Basic " + Base64.getEncoder().encodeToString(("codemixer:" + token).getBytes()));
        }

        HttpResponse<String> response = send(request);

        assertEquals(status, response.statusCode());
        assertTrue(response.body().contains(message), response.body());
    }

    private HttpResponse<String> redeem(String code, String computer) throws Exception
    {
        return send(HttpRequest.newBuilder(uri("/web/setup/redeem"))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString("code=" + code + "&computer="
                        + URLEncoder.encode(computer, StandardCharsets.UTF_8))));
    }

    private HttpResponse<String> send(HttpRequest.Builder request) throws Exception
    {
        return m_http.send(request.build(), HttpResponse.BodyHandlers.ofString());
    }

    private UsernamePasswordCredentialsProvider credentials()
    {
        return new UsernamePasswordCredentialsProvider("codemixer", m_token);
    }

    private String url(Account account, String name)
    {
        return uri("/git/" + account.getAddress() + "/" + name + ".git").toString();
    }

    private URI uri(String path)
    {
        return URI.create("http://localhost:" + m_port + path);
    }

    private Path originalPath(String name)
    {
        return m_settings.repositories().toAbsolutePath().resolve("originals").resolve(name + ".git");
    }

    private Path ownPath(String name)
    {
        return m_settings.repositories().toAbsolutePath().resolve("customers").resolve(m_account.getAddress()).resolve(name + ".git");
    }
}
