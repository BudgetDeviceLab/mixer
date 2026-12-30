package com.codemixer.db_model;

import jakarta.persistence.*;

import java.time.Instant;

// Someone who has signed in.  Created the first time their email address is confirmed.

@Entity
@Table(name = "account")
public class Account
{
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Instant createdAt;

    // Always lower case.
    @Column(nullable = false, unique = true, length = 254)
    private String email;

    // Their part of a repository address, such as "bcdfg-hjkmn".  Not a secret.
    @Column(nullable = false, unique = true, length = 20)
    private String address;

    @Column(nullable = false)
    private boolean isPaid;

    @Column(nullable = false)
    private Instant lastSignInAt;

    protected Account()
    {
        // For Hibernate.
    }

    public Account(String email, String address, Instant now)
    {
        this.email = email;
        this.address = address;
        this.createdAt = now;
        this.lastSignInAt = now;
    }

    public Long getId()
    {
        return id;
    }

    public Instant getCreatedAt()
    {
        return createdAt;
    }

    public String getEmail()
    {
        return email;
    }

    public String getAddress()
    {
        return address;
    }

    public boolean getIsPaid()
    {
        return isPaid;
    }

    public void setIsPaid(boolean isPaid)
    {
        this.isPaid = isPaid;
    }

    public Instant getLastSignInAt()
    {
        return lastSignInAt;
    }

    public void setLastSignInAt(Instant lastSignInAt)
    {
        this.lastSignInAt = lastSignInAt;
    }
}
