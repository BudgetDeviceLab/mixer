package com.codemixer.db_model;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface ComputerRepository extends JpaRepository<Computer, Long>
{
    Optional<Computer> findByTokenHash(String tokenHash);

    List<Computer> findByAccountIdOrderByIdDesc(Long accountId);

    @Modifying
    @Query("delete from Computer c where c.id = :id and c.account.id = :accountId")
    int deleteOwned(Long id, Long accountId);
}
