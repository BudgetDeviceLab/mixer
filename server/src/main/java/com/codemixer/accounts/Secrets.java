package com.codemixer.accounts;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;

// Makes codes and tokens, and the hashes of them that we keep.

public final class Secrets
{
    // No vowels, so we never spell anything, and nothing that looks like something else.
    private static final String                 LETTERS = "bcdfghjkmnpqrstvwxz";

    private static final SecureRandom           RANDOM = new SecureRandom();

    private Secrets()
    {
    }

    public static String randomLetters(int length)
    {
        StringBuilder letters = new StringBuilder(length);

        for (int i = 0; i < length; i++)
        {
            letters.append(LETTERS.charAt(RANDOM.nextInt(LETTERS.length())));
        }

        return letters.toString();
    }

    public static String randomSignInCode()
    {
        return String.format("%06d", RANDOM.nextInt(1_000_000));
    }

    public static String hash(String secret)
    {
        try
        {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");

            return HexFormat.of().formatHex(digest.digest(secret.getBytes(StandardCharsets.UTF_8)));
        }
        catch (NoSuchAlgorithmException ex)
        {
            throw new IllegalStateException(ex);
        }
    }
}
