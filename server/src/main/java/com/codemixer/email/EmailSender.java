package com.codemixer.email;

public interface EmailSender
{
    void sendSignInCode(String email, String code);
}
