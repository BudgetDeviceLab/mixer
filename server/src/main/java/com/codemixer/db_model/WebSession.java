package com.codemixer.db_model;

import jakarta.persistence.*;

import java.time.Instant;

// A signed-in browser.  The browser holds the token, and we keep only its hash.

@Entity
@Table(name = "web_session")
public class WebSession
{
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    @JoinColumn(foreignKey = @ForeignKey(name = "web_session_account"))
    private Account account;

    @Column(nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant expiresAt;

    protected WebSession()
    {
        // For Hibernate.
    }

    public WebSession(Account account, String tokenHash, Instant now, Instant expiresAt)
    {
        this.account = account;
        this.tokenHash = tokenHash;
        this.createdAt = now;
        this.expiresAt = expiresAt;
    }

    public Long getId()
    {
        return id;
    }

    public Account getAccount()
    {
        return account;
    }

    public Instant getCreatedAt()
    {
        return createdAt;
    }

    public Instant getExpiresAt()
    {
        return expiresAt;
    }
}
