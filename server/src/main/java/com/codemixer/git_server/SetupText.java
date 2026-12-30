package com.codemixer.git_server;

import com.codemixer.CodeMixerSettings;
import com.codemixer.accounts.ComputerService;
import com.codemixer.db_model.Account;
import com.codemixer.games.GameInfo;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.nio.charset.StandardCharsets;

// Writes the text that a customer pastes into Claude Code or Codex.  The wording is in setup-text.txt.

@Component
public class SetupText
{
    private final URI m_publicUrl;
    private final String m_template;

    public SetupText(CodeMixerSettings settings) throws IOException
    {
        m_publicUrl = settings.publicUrl();
        m_template = new ClassPathResource("setup-text.txt").getContentAsString(StandardCharsets.UTF_8).replace("\r\n", "\n");
    }

    public String build(Account account, GameInfo game, String setupCode)
    {
        return m_template
                .replace("{{title}}", game.title())
                .replace("{{site}}", m_publicUrl.toString())
                .replace("{{code}}", setupCode)
                .replace("{{minutes}}", Long.toString(ComputerService.SETUP_CODE_LIFETIME.toMinutes()))
                .replace("{{repositories}}", m_publicUrl + "/git/" + account.getAddress())
                .replace("{{shared}}", RepositoryStore.SHARED_NAME)
                .replace("{{name}}", game.name())
                .replace("{{folder}}", game.category() + "/" + game.name());
    }

    // What "git credential approve" reads, to remember a token for this server.

    public String buildCredential(String token)
    {
        return "protocol=" + m_publicUrl.getScheme() + "\n"
                + "host=" + m_publicUrl.getRawAuthority() + "\n"
                + "username=codemixer\n"
                + "password=" + token + "\n";
    }
}
