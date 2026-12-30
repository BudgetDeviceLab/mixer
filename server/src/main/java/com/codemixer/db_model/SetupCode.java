package com.codemixer.db_model;

import jakarta.persistence.*;

import java.time.Instant;

// The one-time code in the setup text.  A computer swaps it for a token of its own.

@Entity
@Table(name = "setup_code")
public class SetupCode
{
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    @JoinColumn(foreignKey = @ForeignKey(name = "setup_code_account"))
    private Account account;

    @Column(nullable = false, unique = true, length = 64)
    private String codeHash;

    @Column(nullable = false)
    private Instant createdAt;

    @Column(nullable = false)
    private Instant expiresAt;

    private Instant usedAt;

    protected SetupCode()
    {
        // For Hibernate.
    }

    public SetupCode(Account account, String codeHash, Instant now, Instant expiresAt)
    {
        this.account = account;
        this.codeHash = codeHash;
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

    public void setExpiresAt(Instant expiresAt)
    {
        this.expiresAt = expiresAt;
    }

    public Instant getUsedAt()
    {
        return usedAt;
    }
}
