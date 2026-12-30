package com.codemixer.db_model;

import jakarta.persistence.*;

import java.time.Instant;

// A 6-digit code sent to an email address.  The code itself is never stored.

@Entity
@Table(name = "sign_in_code", indexes = {
        @Index(name = "sign_in_code_email", columnList = "email, createdAt"),
        @Index(name = "sign_in_code_client_ip", columnList = "clientIp, createdAt")
})
public class SignInCode
{
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant expiresAt;

    @Column(nullable = false, length = 254)
    private String email;

    @Column(nullable = false, length = 64)
    private String codeHash;

    @Column(nullable = false, length = 45)
    private String clientIp;

    @Column(nullable = false)
    private int attemptCount;

    private Instant usedAt;

    protected SignInCode()
    {
        // For Hibernate.
    }

    public SignInCode(String email, String codeHash, String clientIp, Instant now, Instant expiresAt)
    {
        this.email = email;
        this.codeHash = codeHash;
        this.clientIp = clientIp;
        this.createdAt = now;
        this.expiresAt = expiresAt;
    }

    public Long getId()
    {
        return id;
    }

    public Instant getCreatedAt()
    {
        return createdAt;
    }

    public Instant getExpiresAt()
    {
        return expiresAt;
    }

    public void setExpiresAt(Instant expiresAt)
    {
        this.expiresAt = expiresAt;
    }

    public String getEmail()
    {
        return email;
    }

    public String getCodeHash()
    {
        return codeHash;
    }

    public int getAttemptCount()
    {
        return attemptCount;
    }

    public void setAttemptCount(int attemptCount)
    {
        this.attemptCount = attemptCount;
    }

    public Instant getUsedAt()
    {
        return usedAt;
    }

    public void setUsedAt(Instant usedAt)
    {
        this.usedAt = usedAt;
    }
}
