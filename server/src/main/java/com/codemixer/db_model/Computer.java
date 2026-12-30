package com.codemixer.db_model;

import jakarta.persistence.*;

import java.time.Instant;

// A computer that may use its owner's repositories.  Deleting it here cuts it off.

@Entity
@Table(name = "computer")
public class Computer
{
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.EAGER)
    @JoinColumn(foreignKey = @ForeignKey(name = "computer_account"))
    private Account account;

    @Column(nullable = false, length = 60)
    private String name;

    @Column(nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(nullable = false)
    private Instant createdAt;

    private Instant lastUsedAt;

    protected Computer()
    {
        // For Hibernate.
    }

    public Computer(Account account, String name, String tokenHash, Instant now)
    {
        this.account = account;
        this.name = name;
        this.tokenHash = tokenHash;
        this.createdAt = now;
    }

    public Long getId()
    {
        return id;
    }

    public Account getAccount()
    {
        return account;
    }

    public String getName()
    {
        return name;
    }

    public Instant getCreatedAt()
    {
        return createdAt;
    }

    public Instant getLastUsedAt()
    {
        return lastUsedAt;
    }

    public void setLastUsedAt(Instant lastUsedAt)
    {
        this.lastUsedAt = lastUsedAt;
    }
}
