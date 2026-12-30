package com.codemixer.db_model;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Optional;

public interface SetupCodeRepository extends JpaRepository<SetupCode, Long>
{
    Optional<SetupCode> findByCodeHash(String codeHash);

    // Returns 1 for whoever gets there first, and 0 if the code is unknown, used or too old.
    @Modifying
    @Query("update SetupCode c set c.usedAt = :now where c.codeHash = :codeHash and c.usedAt is null and c.expiresAt > :now")
    int use(String codeHash, Instant now);

    @Modifying
    @Query("delete from SetupCode c where c.expiresAt < :before")
    void deleteExpired(Instant before);
}
