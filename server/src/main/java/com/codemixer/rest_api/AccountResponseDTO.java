package com.codemixer.rest_api;

import java.time.Instant;
import java.util.List;

public class AccountResponseDTO extends ResponseBaseDTO
{
    public record GameDTO(String category, String name, String title, String description, boolean isAvailable, boolean isSavedOnline)
    {
    }

    public record ComputerDTO(long id, String name, Instant createdAt, Instant lastUsedAt)
    {
    }

    private final String email;
    private final String address;
    private final boolean isPaid;
    private final boolean isTestUpgradeAllowed;
    private final List<GameDTO> games;
    private final List<ComputerDTO> computers;

    public AccountResponseDTO(String email, String address, boolean isPaid, boolean isTestUpgradeAllowed,
            List<GameDTO> games, List<ComputerDTO> computers)
    {
        this.email = email;
        this.address = address;
        this.isPaid = isPaid;
        this.isTestUpgradeAllowed = isTestUpgradeAllowed;
        this.games = games;
        this.computers = computers;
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

    public boolean getIsTestUpgradeAllowed()
    {
        return isTestUpgradeAllowed;
    }

    public List<GameDTO> getGames()
    {
        return games;
    }

    public List<ComputerDTO> getComputers()
    {
        return computers;
    }
}
