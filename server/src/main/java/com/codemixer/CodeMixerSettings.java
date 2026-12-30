package com.codemixer;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.net.URI;
import java.nio.file.Path;

/**
 * Our own settings, from application.properties and config.json.
 *
 * @param publicUrl             Where people reach this server, without a trailing slash.
 * @param logSignInCodes        Print sign-in codes to the log.  Only until we have an email service.
 * @param allowTestUpgrade      Show a button that switches an account to paid without any payment.
 * @param repositories          Directory that holds every git repository.
 */

@ConfigurationProperties("codemixer")
public record CodeMixerSettings(URI publicUrl, boolean logSignInCodes, boolean allowTestUpgrade, Path repositories)
{
    public boolean isHttps()
    {
        return "https".equals(publicUrl.getScheme());
    }
}
