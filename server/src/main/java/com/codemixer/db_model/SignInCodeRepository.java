package com.codemixer.db_model;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Optional;

public interface SignInCodeRepository extends JpaRepository<SignInCode, Long>
{
    // Locked, so that guesses made at the same time are all counted.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<SignInCode> findFirstByEmailOrderByIdDesc(String email);

    long countByEmailAndCreatedAtAfter(String email, Instant since);

    long countByClientIpAndCreatedAtAfter(String clientIp, Instant since);

    @Modifying
    @Query("delete from SignInCode c where c.expiresAt < :before")
    void deleteExpired(Instant before);
}
